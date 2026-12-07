{
// ============ Hazır içerikleri birleştir ============
SPEAKING.p1.push(...SPEAKING_EXTRA.p1); SPEAKING.p2.push(...SPEAKING_EXTRA.p2); SPEAKING.p3.push(...SPEAKING_EXTRA.p3);
WRITING.push(...WRITING_EXTRA);

// ============ Durum ============
const KEY = "ielts-kocu-v2";
const DEF = { xp: 0, days: {}, srs: {}, custom: [], log: [], level: null, target: 7, exam: "", voice: "", rate: 1, done: {}, pendingWrite: null, daily: null, seen: [], goal: 30, lockSize: "iphone", lockTheme: "night" };
let S = Object.assign({}, DEF);
// Hesap ve profil: her Claude hesabının ve her profilin verisi ayrı anahtarda
const ACC = { ready: false, uid: null, name: "", col: null };
let PROF = { list: [{ id: "p1", name: "" }], active: "p1" };
const lkey = () => `ik3-${ACC.uid || "anon"}-${PROF.active}`;
const profName = (p) => (p && p.name) || ACC.name || "Ben";
const curProf = () => PROF.list.find((p) => p.id === PROF.active) || PROF.list[0];
function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

const CAP = { sample: null, dict: null, tts: null, db: null, uid: null, ready: false };
let progDoc = null, writing = false, again = false, saveT = null, unsubProg = null, syncedAt = 0;
// Her cihaz/sekme için ayrı kimlik: kendi yazdığımız kayıt geri geldiğinde yok saymak için
const DEV = Math.random().toString(36).slice(2, 10);
function save() { if (!ACC.ready) return; S._t = Date.now(); lsSet(lkey(), S); clearTimeout(saveT); saveT = setTimeout(push, 1500); }
// Hangisi daha yeni? Önce kayıt zamanı, eski kayıtlarda XP
const newer = (a, b) => (!b ? true : !a ? false : (a._t || b._t) ? (a._t || 0) > (b._t || 0) : (a.xp || 0) >= (b.xp || 0));
async function push() {
  if (!progDoc) return;
  if (writing) { again = true; return; }
  writing = true;
  try { await progDoc.set({ json: JSON.stringify(S), at: S._t || Date.now(), dev: DEV }); syncedAt = Date.now(); } catch (e) { if (e && e.code === "invalid_argument") progDoc = null; }
  writing = false;
  pushReport();
  if (again) { again = false; push(); }
}
// Üretilen içerik önbelleği (ders, gramer): yerelde + hesabında
async function cacheGet(id) {
  const loc = lsGet("ik-c-" + id); if (loc) return loc;
  if (!progDoc) return null;
  try { const s = await progDoc.collection("cache").doc(id).get(); if (s.exists) { const v = JSON.parse(s.data().json); lsSet("ik-c-" + id, v); return v; } } catch (e) {}
  return null;
}
function cacheSet(id, v) {
  lsSet("ik-c-" + id, v);
  if (progDoc) progDoc.collection("cache").doc(id).set({ json: JSON.stringify(v) }).catch(() => {});
}

// ============ Yardımcılar ============
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const words = (t) => (String(t).toLowerCase().replace(/[’']/g, "'").match(/[a-z0-9']+/g) || []);
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.max(0, s % 60)).padStart(2, "0")}`;
const dkey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const today = () => dkey(new Date());
let cleanup = [];
const onLeave = (f) => cleanup.push(f);
function leave() { cleanup.forEach((f) => { try { f(); } catch (e) {} }); cleanup = []; stopSpeak(); stopRec(); }

function toast(msg, ms = 3200) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function ask(msg, yes = "Evet", no = "Vazgeç") {
  return new Promise((res) => {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div><p style="margin-top:0">${esc(msg)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-a="0">${esc(no)}</button><button class="btn p" data-a="1">${esc(yes)}</button></div></div>`;
    m.onclick = (e) => { const a = e.target.dataset.a; if (a != null) { m.remove(); res(a === "1"); } };
    document.body.appendChild(m);
  });
}

function addXP(n, skill, score) {
  S.xp += n; S.days[today()] = (S.days[today()] || 0) + n;
  if (skill) { S.log.push({ k: skill, s: score, d: today() }); if (S.log.length > 400) S.log = S.log.slice(-400); }
  save();
}
function streak() {
  let n = 0; const d = new Date();
  if (!S.days[today()]) d.setDate(d.getDate() - 1);
  while (S.days[dkey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
// Sıfırdan başlayan: seviye yok, A0 ya da A2 → temel kelimeler, Türkçe okunuşlar, Türkçe destek
const isBeg = () => !S.level || S.level === "A0" || S.level === "A2";
const BANK_TOPICS = new Set(Object.values(typeof CAT_NAME !== "undefined" ? CAT_NAME : {}).concat(["Günün kelimesi"]));
const deck = () => {
  const own = new Set(S.custom.map((x) => x.w.toLowerCase()));
  const custom = isBeg() ? S.custom.filter((x) => !BANK_TOPICS.has(x.topic)) : S.custom;
  return (isBeg() ? BASIC_WORDS : VOCAB).filter((v) => !own.has(v.w.toLowerCase())).concat(custom);
};
// Tekrar bekleyen: daha önce çalışılmış ve vakti gelmiş ya da kullanıcının destesine (günün kelimeleri, eklediği kelimeler) girmiş yeni kelimeler
const isDue = (v) => (S.srs[v.w] ? S.srs[v.w].due <= Date.now() : S.custom.some((x) => x.w === v.w));
const lvlInfo = () => LEVELS.find((l) => l.id === S.level);

// ============ Tanılama (ses ve mikrofon sorunlarını bulmak için) ============
const DIAG = { ev: [] };
function dlog(k, v) {
  DIAG.ev.push([new Date().toTimeString().slice(0, 8), k, v == null ? "" : String(v).slice(0, 160)]);
  if (DIAG.ev.length > 80) DIAG.ev.shift();
  clearTimeout(dlog.t); dlog.t = setTimeout(pushDiag, 1200);
  const box = document.getElementById("diagout"); if (box) box.textContent = DIAG.ev.map((e) => e.join("  ")).join("\n");
}
function pushDiag() {
  if (!ACC.col) return;
  ACC.col.doc("diag-" + DEV).set({ json: JSON.stringify({ ua: navigator.userAgent, framed: window.top !== window, desk: inDesktopApp(), caps: Object.keys(CAP).filter((k) => CAP[k]), voice: S.voice || "", lang: S.lang || "en", ev: DIAG.ev }), at: Date.now() }).catch(() => {});
}

// ============ Ses çıkışı ============
const VOICES = ["airy", "buttery", "glassy", "rounded"];
let SPK = 0; // her yeni seslendirmede artar; durdurulan/yerine geçilen okumalar yedeğe düşmez
const TTS_QUIET = ["viewer_stopped", "stopped", "replaced", "interrupted", "cancelled", "canceled", "aborted"];
function ttsFail(e, id, again) {
  const c = (e && e.code) || "";
  if (id !== SPK || TTS_QUIET.includes(c)) return;
  if (c === "not_granted") CAP.tts = null;
  if (c === "busy") { toast("Mikrofon açıkken ses çalınamaz; önce kaydı durdur."); return; }
  if (c === "rate_limited") toast("Claude sesi kısa bir süre meşgul, cihaz sesiyle okunuyor.");
  return again();
}
function speak(text, o = {}) {
  text = String(text || "").slice(0, 1990);
  const rate = o.rate || S.rate || 1;
  const lang = o.lang || "en";
  // Aynı cümle 2 saniye içinde tekrar istenirse yok say (çift okuma ve "rate_limited" hatasını önler)
  const key = lang + "|" + text, now = Date.now();
  if (speak.last && speak.last.k === key && now - speak.last.t < 2000) { dlog("tts.dup"); return Promise.resolve(); }
  speak.last = { k: key, t: now };
  const id = ++SPK;
  if (CAP.tts && S.voice !== "browser") {
    const opts = { language: lang === "ja" ? "ja-JP" : "en", rate: Math.min(1.5, Math.max(0.7, rate)) };
    if (o.voice || S.voice) opts.voice = o.voice || S.voice;
    dlog("tts.speak", lang + " " + text.slice(0, 40));
    return CAP.tts.speak(text, opts).then(() => dlog("tts.done"), (e) => { dlog("tts.err", (e && (e.code || e.message)) || e); return ttsFail(e, id, () => browserSpeak(text, rate, lang)); });
  }
  return browserSpeak(text, rate, lang);
}
// iPhone/iPad: Safari sesi ancak bir dokunuşla "açılmış"sa çalar; mikrofondan sonra da sesi alçak kulaklık hoparlörüne verebilir
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function audioOut() { try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {} }
function audioIn() { try { if (navigator.audioSession) navigator.audioSession.type = "play-and-record"; } catch (e) {} }
(function unlockSpeech() {
  if (!window.speechSynthesis) return;
  try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); } catch (e) {}
  const un = () => {
    audioOut();
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
    document.removeEventListener("touchend", un, true); document.removeEventListener("click", un, true);
  };
  document.addEventListener("touchend", un, true); document.addEventListener("click", un, true);
})();
// Telefon/tarayıcı sesi: kullanıcı seçtiyse o; yoksa en doğal kadın sesi (Gelişmiş/Premium sürümler önce)
const FEMALE = { en: ["Ava", "Zoe", "Serena", "Samantha", "Allison", "Susan", "Kate", "Stephanie", "Karen", "Moira", "Tessa", "Fiona", "Victoria", "Joelle", "Nicky", "Martha", "Catherine", "Libby", "Sonia", "Jenny", "Aria", "Zira", "Hazel", "Female"], ja: ["Kyoko", "O-ren", "Nanami", "Haruka", "Ayumi", "Female"] };
const MALE = /(Daniel|Arthur|Fred|Alex|Tom|Oliver|Aaron|Gordon|Rishi|Evan|Nathan|Reed|Rocko|Grandpa|Eddy|Ralph|Albert|Junior|Bruce|David|Mark|George|Ryan|Guy|Otoya|Hattori|Ichiro|Keita|Male)/i;
function voiceRank(v, lang) {
  const n = v.name, names = FEMALE[lang] || [], i = names.findIndex((f) => n.includes(f));
  let r = i >= 0 ? 100 - i : MALE.test(n) ? -100 : 0;
  if (/Premium/i.test(n)) r += 60; else if (/Enhanced|Natural|Neural|Online/i.test(n)) r += 40;
  if (/^Google/.test(n) && !MALE.test(n)) r += 30;
  if (lang === "en" && /en-(US|GB)/i.test(v.lang)) r += 5;
  if (v.localService === false && !/^Google|Online|Natural/.test(n)) r -= 5;
  return r;
}
function pickVoice(lang, all) {
  all = all || speechSynthesis.getVoices();
  const v = all.filter((x) => x.lang.toLowerCase().replace("_", "-").startsWith(lang));
  const saved = (S.bvoice || {})[lang], own = saved && v.find((x) => x.name === saved);
  if (own) return own;
  return v.slice().sort((a, b) => voiceRank(b, lang) - voiceRank(a, lang))[0] || null;
}
function browserSpeak(text, rate, lang = "en") {
  return new Promise((res) => {
    if (!window.speechSynthesis) { dlog("bs.none"); toast("Bu ekranda ses çalınamıyor."); return res(); }
    audioOut();
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    speechSynthesis.cancel();
    if (busy && isIOS()) return setTimeout(() => browserSpeak(text, rate, lang).then(res), 150);
    try { speechSynthesis.resume(); } catch (e) {}
    const u = new SpeechSynthesisUtterance(text);
    const all = speechSynthesis.getVoices(), v = all.filter((v) => v.lang.toLowerCase().startsWith(lang));
    if (all.length && !v.length) toast(isPhone() ? (lang === "ja" ? "Telefonunda Japonca ses yok: Ayarlar → Metin okuma (TTS) → Google motoru → dil verilerini yükle → Japonca." : "Telefonunda İngilizce ses yok: Ayarlar → Metin okuma (TTS) → dil verilerini yükle → English.") : lang === "ja" ? "Cihazında Japonca ses yok: Windows Ayarlar → Saat ve dil → Konuşma → Ses ekle → Japonca." : "Cihazında İngilizce ses yok: Windows Ayarlar → Saat ve dil → Konuşma → Ses ekle → English.");
    u.voice = pickVoice(lang, all); u.lang = u.voice ? u.voice.lang : lang === "ja" ? "ja-JP" : "en-US"; u.rate = rate;
    dlog("bs.speak", lang + " voices=" + all.length + " match=" + v.length + " voice=" + (u.voice ? u.voice.name : "-"));
    u.volume = 1;
    if (isIOS() && !browserSpeak.hinted) { browserSpeak.hinted = true; setTimeout(() => toast("Ses gelmiyorsa: iPhone'un yanındaki sessiz mod düğmesini kapat (turuncu çizgi görünmesin) ve sesi aç.", 7000), 600); }
    u.onstart = () => { browserSpeak.ok = true; dlog("bs.start"); }; u.onend = () => { dlog("bs.end"); res(); }; u.onerror = (e) => { dlog("bs.err", e && e.error); res(); }; speechSynthesis.speak(u);
  });
}
function speakLines(lines, rate, lang = "en") {
  rate = rate || S.rate || 1;
  const id = ++SPK;
  if (CAP.tts && S.voice !== "browser") return CAP.tts.speak(lines.map((l) => ({ text: l.text, voice: l.voice, rate: Math.min(1.5, Math.max(0.7, rate)), language: lang === "ja" ? "ja-JP" : "en" }))).catch((e) => ttsFail(e, id, () => browserSpeak(lines.map((l) => l.text).join(lang === "ja" ? "。" : " "), rate, lang)));
  return browserSpeak(lines.map((l) => l.text).join(lang === "ja" ? "。" : " "), rate, lang);
}
function stopSpeak() { SPK++; try { CAP.tts && CAP.tts.stop(); } catch (e) {} try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {} }

// ============ Mikrofon (dikte) ============
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let REC = null;
function wireDictation(d) {
  let np = 0;
  d.onPartial((e) => { if (!np++) dlog("dict.partial", (e && e.text || "").slice(0, 40)); REC && REC.part((e && e.text) || ""); });
  d.onFinal((e) => { np = 0; dlog("dict.final", (e && e.text || "").slice(0, 60)); REC && REC.fin((e && e.text) || ""); });
  d.onState((e) => {
    dlog("dict.state", (e && e.state) + (e && e.reason ? " · " + e.reason : ""));
    if (e && e.state === "idle" && e.reason === "upstream_error") toast("Claude'un ses tanıma servisi sesini çözemedi (upstream_error). Mikrofon Windows'ta sessiz olabilir: Ayarlar → Gizlilik → Mikrofon'u kontrol et.", 9000);
    if (e && e.state === "idle" && REC) REC.end();
  });
}
const micOK = () => !!(CAP.dict || (SR && window.top === window && !inDesktopApp()));
const ART_URL = "https://claude.ai/artifact/69BH4d2nFg3ZMKCqeVM3NP";
const isChromium = () => !!(navigator.userAgentData && navigator.userAgentData.brands && navigator.userAgentData.brands.some((b) => /Chromium|Chrome|Edge/i.test(b.brand))) || /Chrome\/|Edg\//.test(navigator.userAgent);
// Bu ekranda doğrudan ses tanıma yoksa nedenini ve çözümünü söyler
const APP_URL = "https://yzgmuhammet-spec.github.io/dok-konusma/app/";
const KONUS_URL = "https://yzgmuhammet-spec.github.io/dok-konusma/";
const isPhone = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function micWhy() {
  if (CAP.dict) return "";
  return `<b>Claude bu ekranda sayfaya mikrofon vermiyor.</b> Sorunu bulabilmem için <a href="#tercihler">Tercihler → Ses ve mikrofon testi</a>'ni bir kez yap.`;
}
function recButton(btn, opts) {
  const idle = btn.innerHTML;
  btn.onclick = () => {
    if (REC && REC.btn === btn) { stopRec(); return; }
    if (REC) stopRec();
    stopSpeak();
    const r = { btn, final: "", t0: Date.now(), done: false };
    r.part = (t) => opts.onUpdate && opts.onUpdate(r.final, t);
    r.fin = (t) => { r.final += t.trim() + " "; opts.onUpdate && opts.onUpdate(r.final, ""); };
    r.end = () => {
      if (r.done) return; r.done = true; if (REC === r) REC = null;
      btn.classList.remove("rec"); btn.innerHTML = idle;
      opts.onStop && opts.onStop(r.final.trim(), (Date.now() - r.t0) / 1000);
    };
    if (CAP.dict) {
      REC = r; dlog("dict.start");
      (CAP.dict.ext ? CAP.dict.start({ lang: opts.lang || "en-US", long: !!opts.long }) : CAP.dict.start()).then(() => dlog("dict.started")).catch((e) => { dlog("dict.err", (e && (e.code || e.message)) || e); toast(e && e.code === "not_granted" ? (CAP.dict.ext ? "Mikrofon izni verilmedi. Tarayıcının adres çubuğundaki kilit simgesinden bu siteye mikrofon izni ver." : "Mikrofon izni verilmedi. Claude ayarlarından mikrofona izin ver.") : "Mikrofon başlatılamadı, tekrar dene."); r.done = true; REC = null; btn.classList.remove("rec"); btn.innerHTML = idle; });
    } else if (SR && window.top === window && !inDesktopApp()) {
      REC = r; r.on = true;
      const boot = () => {
        const s = new SR(); r.sr = s; s.lang = opts.lang || "en-GB"; s.interimResults = true; s.continuous = !!opts.long;
        s.onresult = (e) => { let im = ""; for (let i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) r.fin(e.results[i][0].transcript); else im += e.results[i][0].transcript; } if (im) r.part(im); };
        s.onerror = (e) => { if (e.error === "no-speech" || e.error === "aborted") return; r.on = false; r.done = true; REC = null; btn.classList.remove("rec"); btn.innerHTML = idle; noMic(e.error === "audio-capture" ? "Mikrofon bulunamadı: Windows ses ayarlarından giriş aygıtını kontrol et." : ""); };
        s.onend = () => { if (r.on && opts.long) { try { boot(); } catch (e) { r.end(); } } else r.end(); };
        s.start();
      };
      try { boot(); } catch (e) { REC = null; toast("Mikrofon başlatılamadı."); return; }
    } else { dlog("mic.none", "dict=" + !!CAP.dict + " sr=" + !!SR + " framed=" + (window.top !== window)); noMic(); return; }
    btn.classList.add("rec"); btn.innerHTML = "■ Durdur";
    opts.onStart && opts.onStart();
  };
}
// Bu ekranda ses tanıma yoksa: yazma kutusu yok, nedenini ve çözümünü söyle
function noMic(msg) {
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div><h3>🎤 Mikrofon bu ekranda çalışmıyor</h3>
    ${msg ? `<p>${esc(msg)}</p>` : `<p style="margin-top:0">${micWhy() || "Claude'un ses tanıması yalnızca <b>Chrome veya Edge</b> sekmesinde ve <b>Claude masaüstü uygulamasının ana penceresinde</b> (güncel sürüm) çalışıyor."}</p>`}
    
    <div class="row" style="justify-content:flex-end;margin-top:10px"><a class="btn p" href="#tercihler">Ses ve mikrofon testi</a><button class="btn p" data-a="0">Tamam</button></div></div>`;
  document.body.appendChild(m);
  m.onclick = (e) => { if (e.target === m || e.target.dataset.a != null || e.target.closest("a")) m.remove(); };
}
function stopRec() {
  if (!REC) return; const r = REC;
  if (CAP.dict && CAP.dict.ext) { r.btn.innerHTML = "… yazıya dökülüyor"; CAP.dict.stop().then(() => setTimeout(r.end, 100)).catch(r.end); }
  else if (CAP.dict) CAP.dict.stop().then(() => setTimeout(r.end, 300)).catch(r.end);
  else { r.on = false; try { r.sr && r.sr.stop(); } catch (e) {} setTimeout(r.end, 1200); }
}
const liveTx = (el) => (f, im) => { el.innerHTML = esc(f) + `<i>${esc(im)}</i>`; };

// ============ Claude ============
const NOAI = `<div class="fb">Bu özellik yapay zekâ gerektirir. Claude içinde açtığında otomatik çalışır; Claude dışında <a href="#tercihler">Tercihler → Yapay zekâ</a> bölümünden ücretsiz Gemini ya da Groq anahtarını gir.</div>`;

function aiCard() {
  const c = aiCfg(), inClaude = !!(window.claude && window.claude.use);
  const using = CAP.sample ? (CAP.sample.ext ? `${AI_PROV[c.prov].name}${aiCall.model ? " (" + esc(aiCall.model) + ")" : ""}` : "Claude") : "yok";
  return `<div class="card"><h3>Yapay zekâ</h3><p style="margin-top:0">Şu an kullanılan: <b>${using}</b>.</p>
    ${inClaude ? `<p class="lbl">Claude içinde açtığın için sohbetler ve geri bildirimler Claude ile çalışır. Claude içindeki sayfa dış sitelere bağlanamadığı için Gemini/Groq burada kullanılamaz; onları uygulamanın <a href="${APP_URL}" target="_blank" rel="noopener">web sürümünde</a> kullanabilirsin.</p>` : `<p class="lbl">Claude dışında açtın. Ücretsiz bir Gemini ya da Groq anahtarı girersen sohbetler, düzeltmeler ve üretilen içerikler onunla çalışır. <b>Groq</b> seçersen mikrofonun söylediklerini de Groq yazıya döker (İngilizce ve Japonca, dil karışmaz). Anahtar yalnızca bu tarayıcıda saklanır.</p>`}
    <div class="row"><label>Sağlayıcı <select id="aip">${Object.entries(AI_PROV).map(([k, v]) => `<option value="${k}" ${c.prov === k ? "selected" : ""}>${v.name}</option>`).join("")}</select></label>
      <input type="password" id="aik" placeholder="${c.key ? "Kayıtlı anahtar: …" + esc(c.key.slice(-4)) : "API anahtarını yapıştır"}" autocomplete="off" style="flex:1;min-width:180px"></div>
    <div class="row" style="margin-top:8px"><input type="text" id="aim" placeholder="Model (boş bırak: otomatik seçilir)" value="${esc(c.model || "")}" style="flex:1;min-width:180px"></div>
    <div class="row" style="margin-top:8px"><button class="btn p" id="ais">Kaydet ve test et</button>${c.key ? `<button class="btn" id="aid">Anahtarı sil</button>` : ""}<span id="air" class="lbl"></span></div>
    <p class="lbl">Anahtar al: <a href="${AI_PROV.gemini.keyUrl}" target="_blank" rel="noopener">Gemini (Google AI Studio)</a> · <a href="${AI_PROV.groq.keyUrl}" target="_blank" rel="noopener">Groq Console</a>. İkisi de ücretsiz pakette dakika/gün sınırlıdır; sınır dolarsa biraz bekleyip tekrar dene.</p></div>`;
}
function wireAI(el) {
  const out = $("#air", el); if (!out) return;
  $("#ais", el).onclick = async () => {
    const c = aiCfg(), key = $("#aik", el).value.trim() || c.key, prov = $("#aip", el).value, model = $("#aim", el).value.trim();
    if (!key) { out.textContent = "Önce anahtarı yapıştır."; return; }
    lsSet(AIK, { prov, key, model }); aiCall.list = null;
    out.innerHTML = `<span class="spin"></span> Deneniyor…`;
    try {
      const t = await aiCall("Reply with exactly: OK", false);
      out.innerHTML = `<span class="ok">Çalışıyor ✓ (${esc(aiCall.model)})</span>`;
      if (!CAP.sample || CAP.sample.ext) CAP.sample = extSample();
      attachGroqDict();
      $("#aik", el).value = ""; toast("Yapay zekâ bağlandı: " + AI_PROV[prov].name);
    } catch (e) { out.innerHTML = `<span class="bad">Olmadı: ${esc((e && (e.message || e.code)) || "bağlantı engellendi")}</span>`; }
  };
  if ($("#aid", el)) $("#aid", el).onclick = () => { try { localStorage.removeItem(AIK); } catch (e) {} aiCall.list = null; if (CAP.sample && CAP.sample.ext) CAP.sample = null; attachGroqDict(); toast("Anahtar silindi."); route(); };
}

// ============ Claude dışında yapay zekâ: Gemini / Groq (kullanıcının kendi anahtarıyla) ============
// Anahtar yalnızca bu tarayıcıda (localStorage) durur; koda, hesaba ya da başka bir yere yazılmaz.
// Not: Claude içindeki sayfa dış sitelere bağlanamaz; bu yol GitHub Pages sürümü içindir.
const AIK = "dok-ai";
const aiCfg = () => lsGet(AIK) || {};
const AI_PROV = {
  gemini: { name: "Google Gemini", keyUrl: "https://aistudio.google.com/apikey" },
  groq: { name: "Groq", keyUrl: "https://console.groq.com/keys" },
};
// Anahtarla erişilebilen modellerden aday listesi (en iyi önce, hafif modeller yedek olarak sonda)
async function aiModels(c) {
  let list = [];
  if (c.prov === "gemini") {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": c.key } });
    if (!r.ok) throw aiErr(r.status);
    const ms = ((await r.json()).models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent") && /gemini/.test(m.name) && /flash/.test(m.name) && !/image|tts|audio|live|thinking|exp|embed/.test(m.name));
    const ver = (n) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
    const rank = (n) => (/preview/.test(n) ? 2 : 0) + (/lite/.test(n) ? 1 : 0);
    ms.sort((a, b) => rank(a.name) - rank(b.name) || ver(b.name) - ver(a.name));
    list = ms.map((m) => m.name.replace(/^models\//, ""));
  } else {
    const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: "Bearer " + c.key } });
    if (!r.ok) throw aiErr(r.status);
    const ids = ((await r.json()).data || []).map((m) => m.id).filter((id) => !/whisper|tts|guard|playai|orpheus|prompt|compound/i.test(id));
    const pref = ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "moonshotai/kimi-k2-instruct", "qwen/qwen3-32b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];
    list = pref.filter((x) => ids.includes(x)).concat(ids.filter((x) => !pref.includes(x)));
  }
  if (c.model) list = [c.model].concat(list.filter((x) => x !== c.model));
  if (!list.length) throw { code: "no_model", message: "Uygun model bulunamadı" };
  return list.slice(0, 6);
}
const aiErr = (st) => ({ status: st, code: st === 429 ? "rate_limited" : st === 401 || st === 403 ? "bad_key" : st === 400 ? "bad_request" : st === 404 ? "no_model" : "upstream_error",
  message: st === 429 ? "Ücretsiz kota doldu; biraz bekleyip tekrar dene" : st === 401 || st === 403 ? "Anahtar geçersiz ya da yetkisiz" : st === 400 ? "Anahtar ya da istek geçersiz (400)" : st === 503 || st === 500 || st === 502 || st === 504 ? "Servis şu an çok yoğun (" + st + "); birazdan tekrar dene" : "Sunucu hatası " + st });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function aiOnce(c, model, m, json) {
  let r, text;
  if (c.prov === "gemini") {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": c.key },
      body: JSON.stringify({ contents: m.map((x) => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] })), generationConfig: json ? { responseMimeType: "application/json" } : {} }) });
    if (!r.ok) throw aiErr(r.status);
    const d = await r.json(); text = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || "").join("");
  } else {
    r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + c.key },
      body: JSON.stringify({ model, messages: json ? [{ role: "system", content: "Reply with a single valid JSON object only." }].concat(m) : m, ...(json ? { response_format: { type: "json_object" } } : {}) }) });
    if (!r.ok) throw aiErr(r.status);
    const d = await r.json(); text = (((d.choices || [])[0] || {}).message || {}).content || "";
  }
  if (!text) throw { code: "empty", status: 503, message: "Boş yanıt" };
  return text;
}
// Yoğunluk (5xx) ya da kota (429) olursa: aynı modeli kısa beklemeyle bir kez daha dene, sonra sıradaki modele geç
async function aiCall(msgs, json) {
  const c = aiCfg(); if (!c.key) throw { code: "no_ai" };
  const sig = c.prov + c.key.slice(-6) + (c.model || "");
  if (!aiCall.list || aiCall.for !== sig) { aiCall.list = await aiModels(c); aiCall.for = sig; aiCall.model = aiCall.list[0]; }
  const m = typeof msgs === "string" ? [{ role: "user", content: msgs }] : msgs.map((x) => ({ role: x.role === "assistant" ? "assistant" : "user", content: typeof x.content === "string" ? x.content : JSON.stringify(x.content) }));
  const order = [aiCall.model].concat(aiCall.list.filter((x) => x !== aiCall.model));
  let last;
  for (const model of order) {
    for (let k = 0; k < 2; k++) {
      try { const t = await aiOnce(c, model, m, json); aiCall.model = model; return t; }
      catch (e) {
        last = e;
        if (e.code === "bad_key") throw e;
        if (e.status === 404 || e.status === 400 || e.status === 429) break;
        if (!(e.status >= 500) && !(e instanceof TypeError)) throw e;
        await wait(1200 * (k + 1));
      }
    }
  }
  throw last || { code: "upstream_error", message: "Yanıt alınamadı" };
}
// ============ Claude dışında mikrofon: kayıt + Groq Whisper ============
// Konuşmayı kaydeder, sessizlik olunca (ya da Durdur'a basınca) Groq'a gönderip yazıya döker.
function groqDict() {
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) return null;
  const cb = { p: [], f: [], s: [] }, emit = (k, v) => cb[k].forEach((f) => { try { f(v); } catch (e) {} });
  let st = null;
  const d = {
    ext: true,
    onPartial: (f) => cb.p.push(f), onFinal: (f) => cb.f.push(f), onState: (f) => cb.s.push(f),
    async start(o = {}) {
      if (st) await d.stop();
      emit("s", { state: "starting" });
      let stream;
      audioIn();
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { audioOut(); emit("s", { state: "idle", reason: "denied" }); throw { code: "not_granted", message: "Mikrofon izni verilmedi" }; }
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined), chunks = [];
      st = { rec, stream, chunks, lang: /^ja/.test(o.lang || "") ? "ja" : "en", long: !!o.long, t0: Date.now(), heard: false, quiet: 0, done: null };
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      // sessizlik algılama: konuştuktan sonra kısa mod 1.6 sn, uzun mod 3 sn sessizlikte kendiliğinden durur
      try {
        const ac = new (window.AudioContext || window.webkitAudioContext)(), src = ac.createMediaStreamSource(stream), an = ac.createAnalyser();
        an.fftSize = 1024; src.connect(an); st.ac = ac;
        const buf = new Uint8Array(an.fftSize), my = st;
        const tick = () => {
          if (st !== my) { clearInterval(iv); return; }
          an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) sum += (v - 128) * (v - 128);
          const rms = Math.sqrt(sum / buf.length), now = Date.now();
          if (rms > 6) { my.heard = true; my.quiet = now; }
          const limit = my.long ? 3000 : 1600;
          if ((my.heard && now - my.quiet > limit) || now - my.t0 > (my.long ? 120000 : 20000)) { clearInterval(iv); d.stop(); }
        };
        st.quiet = Date.now(); const iv = setInterval(tick, 100); try { ac.resume(); } catch (e) {}
      } catch (e) {}
      rec.start(250);
      emit("s", { state: "listening" });
    },
    stop() {
      const my = st; if (!my) return Promise.resolve();
      if (my.done) return my.done;
      my.done = new Promise((res) => {
        my.rec.onstop = async () => {
          my.stream.getTracks().forEach((t) => t.stop()); try { my.ac && my.ac.close(); } catch (e) {} audioOut();
          st = null;
          emit("s", { state: "finishing" });
          const blob = new Blob(my.chunks, { type: my.rec.mimeType || "audio/webm" });
          if (blob.size < 2000) { emit("s", { state: "idle", reason: "stopped" }); return res(); }
          emit("p", { text: "… yazıya dökülüyor" });
          try { const t = await groqTranscribe(blob, my.lang); emit("p", { text: "" }); if (t) emit("f", { text: t }); emit("s", { state: "idle", reason: "stopped" }); }
          catch (e) { emit("p", { text: "" }); toast("Ses yazıya dökülemedi: " + ((e && e.message) || "bağlantı hatası")); emit("s", { state: "idle", reason: "error" }); }
          res();
        };
        try { my.rec.stop(); } catch (e) { my.rec.onstop(); }
      });
      return my.done;
    },
  };
  return d;
}
async function groqTranscribe(blob, lang) {
  const c = aiCfg();
  const ext = /mp4/.test(blob.type) ? "m4a" : /ogg/.test(blob.type) ? "ogg" : "webm";
  for (const model of ["whisper-large-v3-turbo", "whisper-large-v3"]) {
    const fd = new FormData();
    fd.append("file", blob, "ses." + ext); fd.append("model", model); fd.append("language", lang); fd.append("response_format", "json"); fd.append("temperature", "0");
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + c.key }, body: fd });
    if (r.status === 404 || r.status === 400 && model !== "whisper-large-v3") continue;
    if (!r.ok) throw aiErr(r.status);
    const d = await r.json(); return String(d.text || "").trim();
  }
  throw { message: "Ses tanıma modeli bulunamadı" };
}
// Claude'un mikrofonu yoksa ve Groq anahtarı varsa Groq dikteyi bağla
function attachGroqDict() {
  const c = aiCfg();
  if (CAP.dict && !CAP.dict.ext) return;
  if (c.prov === "groq" && c.key) { if (!CAP.dict) { const d = groqDict(); if (d) { CAP.dict = d; wireDictation(d); } } }
  else if (CAP.dict && CAP.dict.ext) CAP.dict = null;
}
function parseJSONLoose(t) {
  t = String(t).replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(t); } catch (e) {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw { code: "bad_json", message: "Yanıt okunamadı" };
}
function extSample() {
  if (!aiCfg().key) return null;
  const f = async (msgs, o = {}) => { const text = await aiCall(msgs, false); if (o.onText) try { o.onText({ text }); } catch (e) {} return { text }; };
  f.json = async (msgs) => parseJSONLoose(await aiCall(msgs, true));
  f.ext = true;
  return f;
}
async function askJSON(prompt, tier = "default") {
  if (!CAP.sample) throw { code: "no_ai" };
  return CAP.sample.json(prompt + "\n\nReturn ONLY valid JSON, no markdown fences.", { modelTier: tier });
}
const TUTOR = "Sen deneyimli, sıcak ama dürüst bir IELTS eğitmenisin; öğrenci Türk. Açıklamaları Türkçe yaz, İngilizce örnekleri İngilizce ver. Markdown başlığı (#) veya kalın (**) kullanma; düz metin, kısa paragraflar ve '-' ile listeler kullan.";
async function aiStream(box, prompt, title = "Eğitmen geri bildirimi") {
  if (!CAP.sample) { box.innerHTML = NOAI; return null; }
  box.innerHTML = `<div class="fb ai"><h4>${esc(title)}</h4><div class="pre"><span class="spin"></span> Düşünüyor…</div></div>`;
  const out = $(".pre", box);
  try {
    const r = await CAP.sample([{ role: "user", content: TUTOR + "\n\n" + prompt }], { onText: ({ text }) => { out.textContent = text; }, cache: false });
    out.textContent = r.text; return r.text;
  } catch (e) { out.textContent = e && e.code === "rate_limited" ? "Çok sık istek gönderildi; biraz bekleyip tekrar dene." : "Şu an yanıt alınamadı: " + (e && (e.message || e.code)); return null; }
}
const loading = (msg) => `<div class="card"><span class="spin"></span> ${esc(msg)}</div>`;
const failBox = (e) => `<div class="fb">${e && e.code === "no_ai" ? "Bu içerik Claude tarafından üretilir; uygulamayı claude.ai üzerinde aç." : "İçerik üretilemedi (" + esc((e && (e.message || e.code)) || "hata") + "). Tekrar dene."}</div>`;

// ============ Metin analizi ============
function analyse(text) {
  const ws = words(text);
  const lower = " " + String(text).toLowerCase().replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ") + " ";
  const sents = String(text).split(/[.!?]+/).filter((s) => s.trim().length > 2);
  const linkers = LINKERS.filter((l) => lower.includes(" " + l + " "));
  const fillers = FILLERS.map((f) => [f, (lower.match(new RegExp(" " + f + " ", "g")) || []).length]).filter((x) => x[1]);
  const vocab = deck().map((v) => v.w).filter((w) => lower.includes(" " + w.toLowerCase().slice(0, Math.max(5, w.length - 2))));
  const stop = new Set("the a an and or but of to in on at for is are was were be been it this that i you he she they we my your their our with as by from have has had not do does did can will would should could so very also more most there which who what when".split(" "));
  const freq = {}; ws.forEach((w) => { if (!stop.has(w) && w.length > 3) freq[w] = (freq[w] || 0) + 1; });
  return {
    count: ws.length, sents: sents.length, avg: sents.length ? Math.round(ws.length / sents.length) : 0,
    div: ws.length ? Math.round((new Set(ws).size / ws.length) * 100) : 0, linkers, fillers, vocab: [...new Set(vocab)],
    rep: Object.entries(freq).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 6),
    contr: (String(text).match(/\b\w+'(t|s|re|ve|ll|d|m)\b/gi) || []).length,
    paras: String(text).split(/\n\s*\n/).filter((p) => p.trim()).length,
  };
}
function align(target, spoken) {
  const a = words(target), b = words(spoken);
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Set(); let i = 0, j = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { hit.add(i); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
  return {
    score: a.length ? Math.round((hit.size / a.length) * 100) : 0,
    html: a.map((w, k) => `<span class="${hit.has(k) ? "w-ok" : "w-bad"}" data-w="${esc(w)}">${esc(w)}</span>`).join(" "),
    missed: a.filter((_, k) => !hit.has(k)),
  };
}
function timer(el, secs, onDone, up = false) {
  let t = up ? 0 : secs; el.textContent = fmt(t); el.classList.remove("bad");
  const id = setInterval(() => { t += up ? 1 : -1; el.textContent = fmt(Math.max(t, 0)); if (!up && t <= 30) el.classList.add("bad"); if (!up && t <= 0) { clearInterval(id); onDone && onDone(); } }, 1000);
  onLeave(() => clearInterval(id));
  return { stop: () => clearInterval(id), get t() { return t; } };
}
function tabs(el, items, on, cb) {
  el.innerHTML = items.map(([k, n]) => `<button data-k="${esc(k)}" class="${k === on ? "on" : ""}">${esc(n)}</button>`).join("");
  $$("button", el).forEach((b) => (b.onclick = () => { $$("button", el).forEach((x) => x.classList.toggle("on", x === b)); leave(); cb(b.dataset.k); }));
}
const head = (t, lead, right = "") => `<div class="head"><h2>${t}</h2>${right}</div><p class="lead">${lead}</p>`;
const links = (w) => `<a href="https://youglish.com/pronounce/${encodeURIComponent(w)}/english/uk" target="_blank" rel="noopener">YouGlish'te dinle</a> · <a href="https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(w)}" target="_blank" rel="noopener">Cambridge Dictionary</a>`;

// Okurken kelimeye çift tıkla → anlam + telaffuz
function lookup(container) {
  container.addEventListener("dblclick", async (e) => {
    const w = String(window.getSelection()).trim().toLowerCase().replace(/[^a-z'-]/g, "");
    if (!w || w.length < 2) return;
    $$(".pop").forEach((p) => p.remove());
    const p = document.createElement("div"); p.className = "pop";
    p.style.left = Math.min(e.pageX, window.innerWidth - 340) + "px"; p.style.top = e.pageY + 14 + "px";
    p.innerHTML = `<div class="row sp"><b style="font-size:18px">${esc(w)}</b><button class="btn sm" data-x>✕</button></div><div class="pi muted"><span class="spin"></span></div><div class="row" style="margin-top:8px"><button class="btn sm" data-s>Dinle</button><button class="btn sm" data-add disabled>Desteye ekle</button></div>`;
    document.body.appendChild(p);
    p.querySelector("[data-x]").onclick = () => p.remove();
    p.querySelector("[data-s]").onclick = () => speak(w, { rate: 0.8 });
    speak(w, { rate: 0.85 });
    try {
      const r = await askJSON(`Give a short dictionary entry for the English word "${w}" for a Turkish IELTS learner. JSON: {"w":"base form","ipa":"British IPA","tr":"Turkish meaning (short)","ex":"one natural example sentence"}`, "quick");
      p.querySelector(".pi").innerHTML = `<span class="muted">${esc(r.ipa)}</span><br>${esc(r.tr)}<br><i>${esc(r.ex)}</i>`;
      const add = p.querySelector("[data-add]"); add.disabled = false;
      add.onclick = () => { addWord({ w: r.w || w, ipa: r.ipa, tr: r.tr, ex: r.ex, topic: "Okumadan" }); p.remove(); };
    } catch (err) { p.querySelector(".pi").innerHTML = links(w); }
  });
  onLeave(() => $$(".pop").forEach((p) => p.remove()));
}
function addWord(v) {
  if (deck().some((x) => x.w.toLowerCase() === String(v.w).toLowerCase())) { toast(`"${v.w}" zaten destende.`); return false; }
  S.custom.push({ w: String(v.w), ipa: String(v.ipa || ""), tr: String(v.tr || ""), ex: String(v.ex || ""), topic: String(v.topic || "Eklenen") });
  save(); toast(`"${v.w}" kelime destene eklendi.`); return true;
}

// ============ Görünümler ============
const V = {};
function route() {
  leave();
  let name = location.hash.slice(1);
  if (!V[name]) name = "panel";
  if (isJA() && name === "panel") name = "jbugun";
  if (isJA() && name === "pratik") name = "jpratik";
  if (ACC.ready && !S.onb && name !== "seviye" && name !== "hosgeldin") { if (S.level || S.xp > 0) { S.onb = true; save(); } else name = "hosgeldin"; }
  $$("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.v === name));
  const bk = (isJA() ? BN_JA : BN_EN).map((x) => x[0]);
  const bn = bk.includes(name) ? name : name === "antrenman" || name === "hosgeldin" ? bk[0] : isJA() ? "jpratik" : "pratik";
  $$("#bnav a").forEach((a) => a.classList.toggle("on", a.dataset.v === bn));
  const el = $("#view"); el.innerHTML = "";
  try { V[name](el); } catch (e) { console.error(e); el.innerHTML = `<div class="fb">Bir hata oluştu: ${esc(e.message)}</div>`; }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", () => ACC.ready && route());
const go = (n) => { if (location.hash.slice(1) === n) route(); else location.hash = n; };

// ---------- Günün kelimeleri ----------
let nextCards = null, dailyBusy = null;
function bankAll() {
  const out = [];
  for (const k in BANK) BANK[k].list.forEach(([w, tr, ex]) => out.push({ w, tr, ex, cat: k }));
  VOCAB.forEach((v) => out.push({ w: v.w, tr: v.tr, ex: v.ex, cat: "acad" }));
  return out;
}
const seenSet = () => new Set(S.seen.map((x) => String(x).toLowerCase()).concat(deck().map((v) => v.w.toLowerCase())));
function pickBank(n, cats) {
  const seen = seenSet(), pool = bankAll().filter((v) => !seen.has(v.w.toLowerCase())), out = [];
  cats.forEach((c) => { const p = shuffle(pool.filter((v) => v.cat === c && !out.includes(v))); if (p[0] && out.length < n) out.push(p[0]); });
  for (const v of shuffle(pool)) { if (out.length >= n) break; if (!out.includes(v)) out.push(v); }
  return out;
}
function ensureDaily() {
  if (S.daily && S.daily.date === today() && S.daily.v === 2 && S.daily.lvl === (S.level || "") && !!S.daily.b === isBeg()) return Promise.resolve(S.daily);
  if (isBeg()) {
    const fresh = BASIC_WORDS.filter((v) => !S.srs[v.w]).slice(0, 10);
    S.daily = { v: 2, b: true, lvl: S.level || "", date: today(), words: fresh.map((v) => ({ ...v, cat: "basic" })) };
    fresh.forEach((v) => { if (!S.custom.some((x) => x.w.toLowerCase() === v.w.toLowerCase())) S.custom.push({ w: v.w, ipa: "", ok: v.ok, tr: v.tr, ex: v.ex, exTr: v.exTr, topic: v.topic }); });
    save(); return Promise.resolve(S.daily);
  }
  S.daily = { v: 2, lvl: S.level || "", date: today(), words: dailyWordsFor(new Date(), S.level).map((v) => ({ w: v.w, ipa: "", tr: v.tr, ex: v.ex, cat: v.cat })) };
  S.daily.words.forEach((v) => {
    if (!S.custom.some((x) => x.w.toLowerCase() === v.w.toLowerCase())) S.custom.push({ w: v.w, ipa: "", tr: v.tr, ex: v.ex, topic: CAT_NAME[v.cat] || "Günün kelimesi" });
  });
  save();
  return Promise.resolve(S.daily);
}
const dailyReady = () => true;
const trDate = () => new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
const todayCount = (k) => S.log.filter((x) => x.d === today() && x.k === k).length;

// ---------- Koç: hata defteri, zayıf alanlar, yol haritası ----------
let nextChatAI = false, nextLesson = null, nextGrammar = null, PLAN = null, lastRep = 0;
function addMistake(t, q, right, why) {
  S.mist = S.mist || [];
  if (S.mist.some((m) => m.q === String(q))) return;
  S.mist.unshift({ t, q: String(q), r: String(right), w: String(why || ""), d: today() });
  if (S.mist.length > 200) S.mist.length = 200;
  save();
}
const SKN = { telaffuz: "Telaffuz", speaking: "Speaking", writing: "Writing", reading: "Reading", listening: "Listening", kelime: "Kelime", gramer: "Gramer" };
const skillAvg = (k) => { const l = S.log.filter((x) => x.k === k).slice(-6); return l.length ? Math.round(l.reduce((a, b) => a + b.s, 0) / l.length) : null; };
function weakestSkill() {
  const xs = Object.keys(SKN).map((k) => [k, skillAvg(k)]).filter((x) => x[1] != null).sort((a, b) => a[1] - b[1]);
  return xs.length && xs[0][1] < 75 ? xs[0][0] : null;
}
// Gramer konularının seviyesi (GRAMMAR sırasıyla)
const G_LEVEL = ["A2", "A2", "B1", "B1", "B1", "B1", "A2", "A2", "B1", "B1", "B2", "A2", "A2", "B1", "B2", "C1", "B1", "B2"];
const LV_RANK = { A0: 0, A2: 0, B1: 1, B2: 2, C1: 3, C2: 4 };
function weakGrammar() {
  const c = Object.assign({}, S.weakG || {});
  Object.entries(S.gErr || {}).forEach(([k, n]) => (c[k] = (c[k] || 0) + n));
  const r = LV_RANK[S.level] != null ? LV_RANK[S.level] : 1;
  // önce kendi seviyendeki ve altındaki konular, sonra bir üst seviye; daha ileri konular en sona
  const tier = (k) => { const g = LV_RANK[G_LEVEL[k]] || 0; return g <= r ? 0 : g === r + 1 ? 1 : 2; };
  return Object.entries(c).filter(([k]) => +k >= 0).sort((a, b) => tier(+a[0]) - tier(+b[0]) || b[1] - a[1]).slice(0, 3).map(([k]) => +k);
}
function nextUnit() {
  const st = START_UNIT[S.level] || 0;
  let i = COURSE.findIndex((_, k) => k >= st && S.done[k] == null);
  if (i < 0) i = COURSE.findIndex((_, k) => S.done[k] == null);
  return i;
}
const retestDue = () => !!S.level && (!S.levelDate || (Date.now() - new Date(S.levelDate + "T00:00:00")) / 864e5 >= 14);
function summary() {
  return {
    name: profName(curProf()), level: S.level || null, target: S.target, exam: S.exam || null, xp: S.xp, streak: streak(), last: today(), goal: S.goal,
    skills: Object.fromEntries(Object.keys(SKN).map((k) => [k, skillAvg(k)])), units: Object.keys(S.done).length, nextUnit: nextUnit() + 1,
    learned: Object.values(S.srs).filter((x) => x.lvl >= 3).length, weakGrammar: weakGrammar().map((k) => GRAMMAR[k]),
    lang: S.lang || "en", ja: S.ja ? { kana: known(S.ja.kana || {}), words: known(S.ja.srs || {}), kanji: known(S.ja.kanji || {}), grammar: Object.keys(S.ja.gram || {}).length, stories: Object.keys(S.ja.story || {}).length } : null, mocks: (S.mocks || []).slice(-3), mistakes: (S.mist || []).slice(0, 15).map((m) => ({ t: m.t, q: m.q.slice(0, 160), r: m.r.slice(0, 80) })), levelHist: (S.levelHist || []).slice(-6),
  };
}
async function pushReport(force) {
  if (!CAP.db || !ACC.uid || S.share === undefined) return;
  if (!force && Date.now() - lastRep < 60000) return;
  lastRep = Date.now();
  const ref = CAP.db.doc("reports/" + ACC.uid);
  let cur = {};
  try { const sn = await ref.get(); if (sn.exists) cur = sn.data(); } catch (e) {}
  const profs = Object.assign({}, cur.profiles || {});
  if (S.share) profs[PROF.active] = summary(); else if (profs[PROF.active]) delete profs[PROF.active]; else return;
  try { await ref.set({ profiles: profs, at: Date.now() }); } catch (e) {}
}
async function loadPlan() {
  PLAN = null;
  if (!CAP.db || !ACC.uid) return;
  try { const sn = await CAP.db.doc("plans/" + ACC.uid).get(); if (sn.exists) PLAN = sn.data()[PROF.active] || null; } catch (e) {}
}

// ---------- Bugün (ana sayfa) ----------
V.panel = (el) => {
  if (!CAP.sample && !(window.claude && window.claude.use)) setTimeout(() => { if (!el.querySelector("#aiwarn")) el.insertAdjacentHTML("afterbegin", `<div class="fb" id="aiwarn" style="margin-bottom:12px"><b>Yapay zekâ bağlı değil.</b> Claude dışında açtın; sohbet, mikrofon ve düzeltmeler için <a href="#tercihler">Tercihler → Yapay zekâ</a> bölümüne ücretsiz Groq anahtarını gir.</div>`); }, 0);
  const L = lvlInfo();
  ensureDaily();
  const due = deck().filter(isDue).length;
  const learned = Object.values(S.srs).filter((x) => x.lvl >= 3).length;
  const days = S.exam ? Math.ceil((new Date(S.exam + "T00:00:00") - new Date(today() + "T00:00:00")) / 864e5) : null;
  const goalXP = S.goal * 3, xpToday = S.days[today()] || 0;
  const SK = [["telaffuz", "Telaffuz"], ["speaking", "Speaking"], ["writing", "Writing"], ["reading", "Reading"], ["listening", "Listening"], ["kelime", "Kelime"], ["gramer", "Gramer"]];
  const steps = todaySteps(), doneN = steps.filter((s) => todayCount(s.k) >= s.n).length, nxt = steps.find((s) => todayCount(s.k) < s.n);
  const activeDays = Object.keys(S.days).length;
  const task = !L ? `<div class="card sheet"><div class="step">Sıradaki görevin</div><h3>Seviyeni ölçelim</h3><p style="margin-top:0">20 soruluk kısa test (5 dk). Dersler, kelimeler ve öneriler seviyene göre seçilecek.</p><a class="btn p" href="#seviye" style="min-height:52px;font-size:17px">Seviye testine başla</a></div>`
    : `<div class="card sheet"><div class="step">Sıradaki görevin</div><div class="lbl">${doneN}/${steps.length} adım · ${xpToday}/${goalXP} XP · ${streak()} gün seri</div>
        <div class="ring" style="margin:8px 0 12px"><div style="width:${(doneN / steps.length) * 100}%"></div></div>
        ${nxt ? `<h3 style="margin-bottom:4px">${esc(nxt.t)}</h3><p class="lbl" style="margin-top:0">${esc(nxt.d)} · ${Math.min(todayCount(nxt.k), nxt.n)}/${nxt.n}</p><div class="row"><button class="btn p" data-go="${nxt.go}" style="min-height:52px;font-size:17px">Başla</button><a class="btn" href="#antrenman">Bugünün planı</a></div>`
          : `<h3>Bugünkü antrenman tamam</h3><p style="margin-top:0">Serini korudun. İstersen kursta bir sonraki üniteye geç ya da Claude ile bir mülakat yap.</p><div class="row"><a class="btn p" href="#kurs">Kursa devam</a><a class="btn" href="#antrenman">Bugünün planı</a></div>`}</div>`;
  el.innerHTML = `
    ${head("Bugün", langPill() + ` · <a class="pill" href="#tercihler">Profil: ${esc(profName(curProf()))}</a> · ` + esc(trDate()) + (days != null && days >= 0 ? ` · sınava <b>${days}</b> gün` : ""))}
    ${!progDoc ? `<div class="warn"><b>İlerlemen yalnızca bu cihazda kaydediliyor.</b> ${ACC.uid ? "Hesap kaydına şu an ulaşılamıyor; internet bağlantını kontrol edip sayfayı yenile." : "Claude hesabına giriş yapılmamış görünüyor. Telefonda ve bilgisayarda aynı Claude hesabıyla giriş yaparsan ilerlemen her iki cihazda eş zamanlı olur."}</div>` : ""}
    ${CAP.install === "available" && !S.noInstall ? `<div class="card"><div class="row sp" style="flex-wrap:nowrap"><div><b>D.Ö.K'u bilgisayarına uygulama olarak kur</b><div class="lbl">Kendi penceresi, simgesi ve Windows bildirimleriyle.</div></div><div class="row" style="flex-wrap:nowrap"><button class="btn p sm" id="ins">Kur</button><button class="btn sm" id="noins" aria-label="Kapat">✕</button></div></div></div>` : ""}
    ${task}
    ${PLAN && PLAN.text ? `<div class="fb ai" style="margin-bottom:16px"><h4>Koçunun notu${PLAN.at ? " · " + esc(PLAN.at) : ""}</h4><div class="pre">${esc(PLAN.text)}</div></div>` : ""}
    <div class="card sheet"><div class="row sp"><h3 style="margin:0">Günün 10 kelimesi</h3><button class="btn sm" id="all">Hepsini dinle</button></div>
      <div id="dwl" style="margin-top:8px"><p class="muted"><span class="spin"></span> Hazırlanıyor…</p></div>
      <div class="row" style="margin-top:12px"><button class="btn p" id="study">Kartlarla çalış</button><a class="btn" href="#kilit">Kilit ekranına koy</a></div></div>
    ${L ? coachCard() : ""}
    ${L && ACC.uid && S.share === undefined && activeDays >= 3 ? `<div class="card"><h3>İlerlemeni öğretmeninle paylaşmak ister misin?</h3><p>Paylaşırsan seviyen, beceri puanların, zorlandığın gramer konuları ve son hataların özet olarak ${ACC.owner ? "senin öğretmen paneline ve Claude koçuna" : "uygulamanın sahibine (öğretmenine) ve onun Claude koçuna"} gider; böylece sana özel haftalık not yazılabilir. Diğer kullanıcılar göremez. İstediğin zaman Tercihler'den kapatabilirsin.</p><div class="row"><button class="btn p" data-share="1">Paylaş</button><button class="btn" data-share="0">Paylaşma</button></div></div>` : ""}
    <div class="card gauge">
      <div style="text-align:center;min-width:130px"><div class="lbl">Seviyen</div><div class="big" style="font-size:56px;color:var(--red)">${L ? L.id : "—"}</div><div class="lbl">${L ? "≈ band " + L.band : "test yapılmadı"}</div></div>
      <div class="grid">
        <div><div class="big">${S.target}</div><div class="lbl">hedef band</div></div>
        <div><div class="big">${learned}</div><div class="lbl">öğrenilen kelime</div></div>
        <div><div class="big">${due}</div><div class="lbl">tekrar bekleyen</div></div>
        <div><div class="big">${S.xp}</div><div class="lbl">toplam XP</div></div>
      </div></div>
    <div class="card"><h3>Beceri ortalaman <span class="lbl">(son 6 deneme)</span></h3>
      ${SK.map(([k, n]) => { const a = skillAvg(k); return `<div class="row" style="margin:10px 0;flex-wrap:nowrap"><a href="#${k}" style="width:92px;flex:none">${n}</a><div class="meter"><div style="width:${a || 0}%"></div></div><div style="width:48px;text-align:right">${a == null ? "—" : a + "%"}</div></div>`; }).join("")}
      <div class="row" style="margin-top:12px"><a class="btn" href="#ilerleme">İlerleme grafiği</a><a class="btn" href="#deneme">Tam deneme sınavı</a></div></div>`;
  $$("[data-go]", el).forEach((b) => (b.onclick = () => goStep(b.dataset.go)));
  wireInstall(el); wireLang(el); if ($("#noins")) $("#noins").onclick = () => { S.noInstall = true; save(); route(); };
  $$("[data-share]", el).forEach((b) => (b.onclick = () => { S.share = b.dataset.share === "1"; save(); pushReport(true); toast(S.share ? "Paylaşım açıldı." : "Paylaşılmayacak."); route(); }));
  $$("[data-nu]", el).forEach((b) => (b.onclick = () => { nextLesson = +b.dataset.nu; go("kurs"); }));
  $$("[data-bu]", el).forEach((b) => (b.onclick = () => { nextBasicL = +b.dataset.bu; go("kurs"); }));
  $$("[data-ng]", el).forEach((b) => (b.onclick = () => { nextGrammar = +b.dataset.ng; go("gramer"); }));
  const draw = (d) => {
    $("#dwl").innerHTML = d.words.map((v, i) => `<div class="dw"><div><span class="cat">${esc(CAT_NAME[v.cat] || "")}</span><b>${esc(v.w)}</b> <span class="lbl">${esc(v.ipa)}</span><div>${esc(v.tr)}</div></div><button class="btn sm" data-i="${i}" aria-label="Dinle">▶</button></div>`).join("");
    $$("[data-i]", el).forEach((b) => (b.onclick = () => { const v = d.words[b.dataset.i]; speak(v.w + ". " + v.ex); }));
    $("#all").onclick = () => speakLines(d.words.map((v) => ({ text: v.w + ". " + v.ex })), S.rate);
    $("#study").onclick = () => { nextCards = d.words.map((v) => deck().find((x) => x.w.toLowerCase() === v.w.toLowerCase())).filter(Boolean); go("kelime"); };
  };
  if (dailyReady()) ensureDaily().then((d) => $("#dwl") && draw(d));
};

function coachCard() {
  const nu = nextUnit(), wg = weakGrammar(), ws = weakestSkill(), mc = (S.mist || []).length;
  const row = (n, title, sub, btn) => `<div class="chk"><span class="num" style="width:32px;height:32px">${n}</span><div><b>${title}</b><div class="lbl">${sub}</div></div>${btn}</div>`;
  let n = 0;
  return `<div class="card sheet"><h3>Senin yolun (${esc(S.level)})</h3>
    ${retestDue() ? `<div class="fb" style="margin:0 0 10px"><b>Seviye testi zamanı.</b> Son ölçümün üzerinden 2 hafta geçti; ilerlemeni gör. <a class="btn sm p" href="#seviye" style="margin-left:6px">Teste başla</a></div>` : ""}
    ${isBeg() && nextBasic() >= 0 ? row(++n, `Temel İngilizce · Ünite ${nextBasic() + 1}: ${esc(BASICS[nextBasic()].t)}`, `${esc(BASICS[nextBasic()].g)} · sıfırdan, Türkçe açıklamalı`, `<button class="btn sm p" data-bu="${nextBasic()}">Aç</button>`) : nu >= 0 ? row(++n, `Sıradaki ünite: ${nu + 1}. ${esc(COURSE[nu].t)}`, `${esc(COURSE[nu].g)} · seviyene göre seçildi`, `<button class="btn sm p" data-nu="${nu}">Aç</button>`) : row(++n, "Kursun tamamı bitti", "Ünitelere tekrar dönebilirsin", `<a class="btn sm" href="#kurs">Kurs</a>`)}
    ${wg.length ? row(++n, "Önerilen gramer", wg.map((k) => esc(GRAMMAR[k])).join(" · "), `<button class="btn sm" data-ng="${wg[0]}">Başla</button>`) : ""}
    ${ws ? row(++n, `Zayıf alanın: ${SKN[ws]}`, `Son denemelerde ortalaman %${skillAvg(ws)} — antrenmana ek adım olarak kondu`, `<a class="btn sm" href="#${ws}">Çalış</a>`) : ""}
    ${(() => { const lm = (S.mocks || []).slice(-1)[0], ago = lm ? (Date.now() - new Date(lm.d + "T00:00:00")) / 864e5 : 99; return ago >= 14 ? row(++n, lm ? "Deneme sınavı zamanı" : "İlk deneme sınavın", lm ? `Son denemen ${Math.round(ago)} gün önce · genel ${lm.O}` : "4 bölüm, ~75 dk; gerçek bandını gör", `<a class="btn sm" href="#deneme">Başla</a>`) : ""; })()}
    ${mc ? row(++n, `Hata defteri: ${mc} soru`, "Yanlış yaptığın sorular otomatik kaydedildi", `<a class="btn sm" href="#hatalar">Tekrar et</a>`) : ""}
  </div>`;
}

// ---------- Hata defteri ----------
V.hatalar = (el) => {
  const draw = (f) => {
    const ms = (S.mist || []).filter((m) => !f || m.t === f);
    const types = [...new Set((S.mist || []).map((m) => m.t))];
    el.innerHTML = `${head("Hata defteri", "Kursta, gramerde, testlerde ve kelime sınavında yanlış yaptığın her soru buraya otomatik kaydedilir. Doğrusunu oku, sesli tekrar et, öğrendiysen “Öğrendim”e bas.")}
      <div class="tabs">${["", ...types].map((t) => `<button data-f="${esc(t)}" class="${(f || "") === t ? "on" : ""}">${t ? esc(t) : "Hepsi"} (${(S.mist || []).filter((m) => !t || m.t === t).length})</button>`).join("")}</div>
      <div class="card">${ms.length ? ms.map((m, i) => `<div class="q"><span class="cat">${esc(m.t)}</span> <span class="lbl">${esc(m.d)}</span><div style="margin:4px 0">${esc(m.q)}</div><div class="ok"><b>Doğru: ${esc(m.r)}</b></div>${m.w ? `<div class="lbl">${esc(m.w)}</div>` : ""}<div class="row" style="margin-top:6px"><button class="btn sm" data-say="${i}">▶</button><button class="btn sm p" data-ok="${i}">Öğrendim</button></div></div>`).join("") : `<p class="muted">Hata defterin boş. Harika!</p>`}</div>`;
    $$("[data-f]", el).forEach((b) => (b.onclick = () => draw(b.dataset.f)));
    $$("[data-say]", el).forEach((b) => (b.onclick = () => { const m = ms[b.dataset.say]; speak(m.q.replace(/_{2,}/g, m.r)); }));
    $$("[data-ok]", el).forEach((b) => (b.onclick = () => { const m = ms[b.dataset.ok]; S.mist = S.mist.filter((x) => x !== m); addXP(2, "hata", 100); draw(f); }));
  };
  draw("");
};

// ---------- Öğretmen paneli (yalnızca uygulama sahibi) ----------
V.ogretmen = async (el) => {
  if (!ACC.owner) { el.innerHTML = `${head("Öğretmen paneli", "Bu bölüm yalnızca uygulamanın sahibine açıktır.")}`; return; }
  el.innerHTML = `${head("Öğretmen paneli", "İlerlemesini paylaşmayı kabul eden kullanıcıların özetleri. Her biri için not yazabilirsin; not, o kişinin Bugün sayfasında “Koçunun notu” olarak görünür. Claude koçu da haftada bir buraya not yazar.")}<div id="ol">${loading("Raporlar yükleniyor…")}</div>`;
  let docs = [], plans = {};
  try { const q = await CAP.db.collection("reports").get(); docs = q.docs.map((d) => ({ id: d.id, ...d.data() })); } catch (e) {}
  let names = {};
  try { if (ACC.user && docs.length) names = await ACC.user.profiles(docs.map((d) => d.id)); } catch (e) {}
  for (const d of docs) { try { const sn = await CAP.db.doc("plans/" + d.id).get(); plans[d.id] = sn.exists ? sn.data() : {}; } catch (e) { plans[d.id] = {}; } }
  const box = $("#ol");
  if (!docs.length) { box.innerHTML = `<div class="card"><p>Henüz paylaşılan rapor yok. Uygulamayı Paylaş menüsünden kişilerle paylaştığında ve onlar “Paylaş”ı seçtiğinde burada görünecekler.</p></div>`; return; }
  const items = [];
  docs.forEach((d) => Object.entries(d.profiles || {}).forEach(([pid, r]) => items.push({ uid: d.id, pid, r })));
  items.sort((a, b) => String(b.r.last).localeCompare(String(a.r.last)));
  box.innerHTML = items.map((it, i) => { const r = it.r, acc = (names[it.uid] && names[it.uid].name) || "Kullanıcı"; const note = (plans[it.uid][it.pid] || {}).text || "";
    return `<div class="card"><div class="row sp"><h3 style="margin:0">${esc(r.name)} <span class="lbl">(${esc(acc)})</span></h3><span class="pill r">${esc(r.level || "?")} → hedef ${esc(r.target)}</span></div>
      <p class="lbl">Son aktif: ${esc(r.last)} · seri ${esc(r.streak)} gün · ${esc(r.xp)} XP · ${esc(r.units)} ünite bitti · ${esc(r.learned)} kelime öğrendi${r.exam ? " · sınav " + esc(r.exam) : ""}</p>
      <div class="chips">${Object.entries(r.skills || {}).map(([k, v]) => `<span class="chip ${v != null && v >= 75 ? "on" : ""}">${esc(SKN[k] || k)}: ${v == null ? "—" : esc(v) + "%"}</span>`).join("")}</div>
      ${(r.weakGrammar || []).length ? `<p><b>Zorlandığı gramer:</b> ${r.weakGrammar.map(esc).join(", ")}</p>` : ""}
      ${(r.mistakes || []).length ? `<details><summary>Son hataları (${r.mistakes.length})</summary>${r.mistakes.map((m) => `<div class="q"><span class="cat">${esc(m.t)}</span> ${esc(m.q)} <span class="ok">→ ${esc(m.r)}</span></div>`).join("")}</details>` : ""}
      <textarea data-n="${i}" style="min-height:110px;font:15px/1.5 Inter,sans-serif;margin-top:10px" placeholder="Bu kişiye notun…">${esc(note)}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn b" data-ai="${i}">Claude ile not öner</button><button class="btn p" data-sv="${i}">Notu kaydet</button></div></div>`; }).join("");
  $$("[data-ai]", box).forEach((b) => (b.onclick = async () => {
    const it = items[b.dataset.ai], ta = $(`[data-n="${b.dataset.ai}"]`, box);
    if (!CAP.sample) { toast("Claude bağlantısı yok."); return; }
    b.innerHTML = `<span class="spin"></span>`;
    try { const r = await CAP.sample([{ role: "user", content: `Sen bir IELTS koçusun. Aşağıdaki öğrenci raporuna bakarak öğrenciye Türkçe, sıcak ve somut bir haftalık not yaz (en fazla 8 satır): 1 cümle övgü, en önemli 2 zayıf alan, bu hafta yapması gereken 3 somut görev (uygulamadaki ünite/gramer/beceri adlarıyla), 1 motivasyon cümlesi. Markdown kullanma.\n\nRapor: ${JSON.stringify(it.r)}` }], { cache: false }); ta.value = r.text.trim(); }
    catch (e) { toast("Öneri alınamadı."); }
    b.textContent = "Claude ile not öner";
  }));
  $$("[data-sv]", box).forEach((b) => (b.onclick = async () => {
    const it = items[b.dataset.sv], txt = $(`[data-n="${b.dataset.sv}"]`, box).value.trim();
    const ref = CAP.db.doc("plans/" + it.uid);
    let cur = {}; try { const sn = await ref.get(); if (sn.exists) cur = sn.data(); } catch (e) {}
    cur = Object.assign({}, cur); cur[it.pid] = { text: txt, at: today() };
    try { await ref.set(cur); toast("Not kaydedildi; öğrencinin Bugün sayfasında görünecek."); } catch (e) { toast("Kaydedilemedi."); }
  }));
};

// ---------- Kilit ekranı ----------
V.kilit = (el) => {
  const isAnd = /android/i.test(navigator.userAgent);
  el.innerHTML = `${head("Kilit ekranı", "Günün 10 kelimesi duvar kâğıdı olarak değil, telefonunun kilit ekranında widget ve bildirim olarak görünür. Kelimeler seviyene göre seçilir ve bu uygulamadakilerle her gün birebir aynıdır.")}
    <div class="two"><div class="card sheet"><h3>Bugünün kelimeleri</h3><div id="kw"></div></div>
    <div><div class="card"><div class="tabs" id="kt"></div><div id="kb"></div></div></div></div>`;
  ensureDaily().then((d) => { $("#kw").innerHTML = d.words.map((v, i) => `<div class="dw"><div><b>${i + 1}. ${esc(v.w)}</b><div class="lbl">${esc(v.tr)}</div></div><button class="btn sm" data-i="${i}" aria-label="Dinle">▶</button></div>`).join(""); $$("#kw [data-i]").forEach((b) => (b.onclick = () => speak(d.words[b.dataset.i].w))); });
  let script = null;
  fetch("ios-widget.js").then((r) => (r.ok ? r.text() : null)).then((t) => { script = t && t.replace('"__LEVEL__"', JSON.stringify(S.level || "")); }).catch(() => {});
  const IOS = `<h3>iPhone: kilit ekranı widget'ı + bildirimler</h3>
    <ol>
      <li>App Store'dan ücretsiz <b>Scriptable</b> uygulamasını indir.</li>
      <li>Aşağıdaki <b>“Betiği kopyala”</b> düğmesine bas.</li>
      <li>Scriptable'ı aç → sağ üstteki <b>+</b> → metni yapıştır → üstteki adı <b>IELTS Kelime</b> yap → <b>Bitti</b>.</li>
      <li>Betiğe bir kez dokunup çalıştır; <b>bildirim iznini ver</b>. Bugünün kelimeleri açılır, bildirimler kurulur (09, 12, 15, 18, 21).</li>
      <li><b>Kilit ekranı:</b> Kilit ekranına basılı tut → <b>Özelleştir</b> → <b>Kilit Ekranı</b> → saatin altındaki alana dokun → <b>Scriptable</b> → dikdörtgen widget'ı ekle → widget'a dokun → <b>Script: IELTS Kelime</b>.</li>
      <li>İstersen ana ekrana da büyük widget ekle: 10 kelimenin hepsini gösterir.</li>
      <li>Betik senin seviyene (${esc(S.level || "tüm seviyeler")}) göre hazırlanır; seviyen değişince betiği yeniden kopyalayıp eskisinin yerine yapıştır.</li>
    </ol>
    <p class="lbl">Kilit ekranı widget'ı her 30 dakikada sıradaki kelimeyi gösterir (iOS yenileme zamanını kendisi ayarlar). Bildirimler 7 gün önceden kurulur; widget her sabah kendini yeniler.</p>
    <div class="row"><button class="btn p" id="cp">Betiği kopyala</button><button class="btn" id="dlj">Dosya olarak kaydet</button></div>
    <details style="margin-top:12px"><summary>Kopyalama çalışmazsa: betiği göster</summary><textarea id="sc" readonly style="min-height:160px;font:12px ui-monospace,monospace;margin-top:8px"></textarea></details>`;
  const AND = `<h3>Android: D.Ö.K uygulaması</h3>
    <p>Android'de kilit ekranında duran sabit bir <b>“Günün 10 kelimesi”</b> bildirimi, gün içinde 5 hatırlatma ve bir ana ekran widget'ı gösteren küçük bir uygulama hazırladım (<b>IELTS-Kocu-Android.apk</b>). Dosya sana sohbet üzerinden gönderildi.</p>
    <ol>
      <li>APK dosyasını telefonuna indir ve aç.</li>
      <li>“Bilinmeyen uygulamaları yükle” izni istenirse, bu seferlik dosyayı açtığın uygulamaya (Chrome / Dosyalar) izin ver.</li>
      <li><b>D.Ö.K</b>'u aç ve <b>bildirim iznini ver</b>. Kilit ekranına hemen “Günün 10 kelimesi” gelir.</li>
      <li>Kilit ekranında içerik görünmüyorsa: <b>Ayarlar → Bildirimler → Kilit ekranında bildirimler → Tüm içeriği göster</b>.</li>
      <li>Ana ekran widget'ı: ana ekrana basılı tut → <b>Widget'lar</b> → <b>D.Ö.K Kelime</b>.</li>
    </ol>
    <p class="lbl">Uygulama internete bağlanmaz, hiçbir veri göndermez; kelime listesi içinde gömülüdür ve her gece 00:05'te kendiliğinden yenilenir.</p>`;
  const show = (k) => {
    $("#kb").innerHTML = k === "ios" ? IOS : AND;
    if (k !== "ios") return;
    const fill = () => { if (script && $("#sc")) $("#sc").value = script; };
    fill(); setTimeout(fill, 1500);
    $("#cp").onclick = () => {
      if (!script) { toast("Betik yükleniyor, bir saniye sonra tekrar dene."); return; }
      navigator.clipboard.writeText(script).then(() => toast("Kopyalandı! Şimdi Scriptable'a yapıştır.")).catch(() => { toast("Kopyalanamadı; aşağıdaki kutudan seçip kopyala."); $("details", el).open = true; fill(); });
    };
    $("#dlj").onclick = async () => {
      if (!script) return;
      if (!CAP.dl) { toast("Dosya kaydı bu görünümde yok; “Betiği kopyala”yı kullan."); return; }
      try { await CAP.dl.save({ filename: "IELTS Kelime.js", data: new Blob([script], { type: "text/javascript" }) }); toast("Kaydedildi. Dosyalar'dan Scriptable klasörüne taşıyabilirsin."); } catch (e) { toast("Kaydedilemedi; kopyalamayı dene."); }
    };
  };
  tabs($("#kt"), [["ios", "iPhone"], ["and", "Android"]], isAnd ? "and" : "ios", show);
  show(isAnd ? "and" : "ios");
};

// ---------- Günlük antrenman ----------
function todaySteps() {
  const steps = STEPS.filter((s) => s.g <= S.goal);
  const ws = weakestSkill();
  if (ws && S.goal >= 30) steps.unshift({ k: ws, n: 1, t: `Zayıf alanın: ${SKN[ws]}`, d: "Koç ekledi · ortalaman %" + skillAvg(ws), go: ws });
  if ((S.mist || []).length >= 3) steps.push({ k: "hata", n: 5, t: "Hata defterinden 5 soru", d: "Yanlış yaptıklarını tekrar et", go: "hatalar" });
  return steps;
}
async function goStep(g) {
  if (g === "daily") { const d = await ensureDaily(); nextCards = d.words.map((v) => deck().find((x) => x.w.toLowerCase() === v.w.toLowerCase())).filter(Boolean); go("kelime"); }
  else if (g === "kurs") { if (isBeg() && nextBasic() >= 0) nextBasicL = nextBasic(); else nextLesson = nextUnit() >= 0 ? nextUnit() : null; go("kurs"); }
  else go(g);
}
const STEPS = [
  { k: "daily", n: 10, t: "Günün 10 yeni kelimesi", d: "Kartlarla, sesli söyleyerek", go: "daily", g: 15 },
  { k: "kelime", n: 10, t: "Tekrar bekleyen kelimeler", d: "Aralıklı tekrar", go: "kelime", g: 15 },
  { k: "telaffuz", n: 3, t: "Telaffuz: 3 cümle", d: "Dinle ve tekrar et", go: "telaffuz", g: 15 },
  { k: "gramer", n: 1, t: "Gramer veya kurs ünitesi", d: "Bir konu bitir", go: "kurs", g: 30 },
  { k: "speaking", n: 1, t: "Speaking: 1 soru", d: "Cevapla, puanını al", go: "speaking", g: 30 },
  { k: "reading", n: 1, t: "Reading: 1 metin", d: "Süre tutarak çöz", go: "reading", g: 45 },
  { k: "sohbet", n: 5, t: "Sohbet: 5 mesaj", d: "Claude ile konuş", go: "sohbet", g: 45 },
  { k: "listening", n: 1, t: "Listening: 1 kayıt", d: "Boşlukları doldur", go: "listening", g: 60 },
  { k: "writing", n: 1, t: "Writing: 1 metin", d: "Task 1 veya Task 2", go: "writing", g: 60 },
];
V.antrenman = (el) => {
  const steps = todaySteps();
  const done = steps.filter((s) => todayCount(s.k) >= s.n).length;
  el.innerHTML = `${head("Günlük antrenman", "Sırayla ilerle; her adım otomatik işaretlenir. Hepsini bitirince günün tamam.")}
    <div class="card"><div class="row sp"><label>Günlük süre <select id="gl">${[15, 30, 45, 60].map((m) => `<option value="${m}" ${S.goal === m ? "selected" : ""}>${m} dakika</option>`).join("")}</select></label><b>${done}/${steps.length} adım</b></div>
      <div class="ring" style="margin-top:12px"><div style="width:${(done / steps.length) * 100}%"></div></div></div>
    <div class="card sheet">${steps.map((s, i) => { const c = Math.min(todayCount(s.k), s.n), ok = c >= s.n; return `<div class="chk"><span class="num ${ok ? "done" : ""}" style="width:32px;height:32px">${ok ? "✓" : i + 1}</span><div><b>${esc(s.t)}</b><div class="lbl">${esc(s.d)} · ${c}/${s.n}</div></div><button class="btn sm ${ok ? "" : "p"}" data-go="${s.go}">${ok ? "Tekrar" : "Başla"}</button></div>`; }).join("")}</div>
    ${done === steps.length ? `<div class="fb"><h4>Bugünkü antrenman tamam!</h4>Serini korudun. İstersen bir üst süreye geç ya da kursta yeni bir ünite aç.</div>` : ""}`;
  $("#gl").onchange = (e) => { S.goal = +e.target.value; save(); route(); };
  $$("[data-go]", el).forEach((b) => (b.onclick = () => goStep(b.dataset.go)));
};

// ---------- Pratik (telefon menüsü) ----------
V.pratik = (el) => {
  const T = [["sesli", "Claude ile konuş", "Claude soru sorar, sen cevaplarsın"], ["antrenman", "Günlük antrenman", "Bugünün planı adım adım"], ["deneme", "Tam deneme sınavı", "4 bölüm, süreli, band raporu"], ["ilerleme", "İlerlemen", "Grafikler ve geçmiş"], ["kurs", "Kurs", COURSE.length + " ünitelik IELTS programı"], ["hatalar", "Hata defteri", ((S.mist || []).length) + " kayıtlı soru"], ["speaking", "Speaking", "Part 1-2-3 ve deneme sınavı"], ["writing", "Writing", "Task 1 & 2, band puanı"], ["reading", "Reading", "Sınırsız akademik metin"], ["listening", "Listening", "Çok sesli kayıtlar"], ["telaffuz", "Telaffuz", "Ses ses çalış"], ["gramer", "Gramer", "Türkçe anlatım + alıştırma"], ["sohbet", "Sohbet", "Claude ile konuş"], ["seviye", "Seviye testi", "Seviyeni yeniden ölç"], ["kaynaklar", "Kaynaklar", "BBC, IELTS, Cambridge"], ["tercihler", "Tercihler", "Hedef, ses, sınav tarihi"]];
  if (ACC.owner) T.push(["ogretmen", "Öğretmen paneli", "Paylaşılan ilerleme raporları"]);
  el.innerHTML = `${head("Pratik", "Bütün bölümler.")}<div class="tiles">${T.map(([h, n, d]) => `<a class="tile" href="#${h}"><b>${n}</b><span>${d}</span></a>`).join("")}</div>`;
};

// ---------- Karşılama (ilk açılış) ----------
V.hosgeldin = (el) => {
  const p = curProf();
  el.innerHTML = `${head("Hoş geldin!", "D.Ö.K'u sana göre ayarlayalım. 4 kısa soru, ardından 5 dakikalık seviye testi.")}
    <div class="card sheet">
      <div class="step">Hangi dili öğrenmek istiyorsun?</div><div class="chips" id="w-l"><button class="btn ${!isJA() ? "p" : ""}" data-l="en">🇬🇧 İngilizce (IELTS)</button><button class="btn ${isJA() ? "p" : ""}" data-l="ja">🇯🇵 Japonca</button></div>
      <div id="w-jl" ${isJA() ? "" : "hidden"} style="margin-top:12px"><div class="step">Japoncan ne durumda?</div><div class="chips" id="w-jlv"><button class="btn sm p" data-j="zero">Hiç bilmiyorum</button><button class="btn sm" data-j="kana">Kana okuyabiliyorum</button><button class="btn sm" data-j="n5">Biraz biliyorum (N5)</button></div></div>
      <div id="w-el" ${isJA() ? "hidden" : ""} style="margin-top:12px"><div class="step">İngilizcen ne durumda?</div><div class="chips" id="w-elv"><button class="btn sm ${isBeg() ? "p" : ""}" data-e="A0">Hiç bilmiyorum</button><button class="btn sm ${isBeg() ? "" : "p"}" data-e="test">Biraz biliyorum (teste gir)</button></div></div>
      <div class="step" style="margin-top:16px">1 · Adın</div><input type="text" id="w-n" maxlength="30" value="${esc(p.name || ACC.name || "")}" placeholder="Adın" style="width:100%">
      <div class="step" style="margin-top:16px">2 · Hedef band</div><div class="chips" id="w-t">${[5, 5.5, 6, 6.5, 7, 7.5, 8].map((b) => `<button class="btn sm ${S.target == b ? "p" : ""}" data-t="${b}">${b}</button>`).join("")}</div>
      <div class="step" style="margin-top:16px">3 · Sınav tarihin <span class="lbl">(biliyorsan)</span></div><input type="date" id="w-e" value="${esc(S.exam || "")}">
      <div class="step" style="margin-top:16px">4 · Günde ne kadar çalışabilirsin?</div><div class="chips" id="w-g">${[15, 30, 45, 60].map((m) => `<button class="btn sm ${S.goal === m ? "p" : ""}" data-g="${m}">${m} dk</button>`).join("")}</div>
      <div class="row" style="margin-top:20px"><button class="btn p" id="w-go" style="min-height:52px;font-size:17px">Kaydet ve başla</button><button class="btn" id="w-skip">Testi sonra yap</button></div>
    </div>`;
  const pick = (box, attr, set) => $$(`[${attr}]`, box).forEach((b) => (b.onclick = () => { $$(`[${attr}]`, box).forEach((x) => x.classList.toggle("p", x === b)); set(b.getAttribute(attr)); }));
  pick($("#w-t"), "data-t", (v) => (S.target = +v));
  let eLv = isBeg() ? "A0" : "test";
  pick($("#w-l"), "data-l", (v) => { S.lang = v; $("#w-jl").hidden = v !== "ja"; $("#w-el").hidden = v === "ja"; renderNav(); });
  pick($("#w-elv"), "data-e", (v) => (eLv = v));
  pick($("#w-jlv"), "data-j", (v) => (JA().lvl = v));
  pick($("#w-g"), "data-g", (v) => (S.goal = +v));
  const done = async (next) => {
    const n = $("#w-n").value.trim(); if (n) { p.name = n; await saveProfiles(); }
    S.exam = $("#w-e").value || ""; S.onb = true; save(); go(next);
  };
  $("#w-go").onclick = () => { if (!isJA() && eLv === "A0") { S.level = "A0"; S.levelDate = today(); S.daily = null; nextBasicL = 0; } done(isJA() ? (JA().lvl === "zero" || !JA().lvl ? "kana" : "jbugun") : eLv === "A0" ? "kurs" : "seviye"); };
  $("#w-skip").onclick = () => done("panel");
};

// ---------- Seviye testi ----------
V.seviye = (el) => {
  let i = 0; const ans = [], picks = [];
  const PLACEMENT = (S.ptests || 0) % 2 ? PLACEMENT2 : PLACEMENT1;
  const show = () => {
    if (i >= PLACEMENT.length) return finish();
    const q = PLACEMENT[i];
    el.innerHTML = `${head("Seviye testi", "Bilmediğin soruyu tahmin etme, “Bilmiyorum” de; sonuç daha doğru çıkar.")}
      <div class="card sheet"><div class="row sp"><span class="step">Soru ${i + 1} / ${PLACEMENT.length}</span><div class="meter" style="max-width:200px"><div style="width:${(i / PLACEMENT.length) * 100}%"></div></div></div>
      <div class="sent">${esc(q.q)}</div><div class="grid">${q.o.map((o, k) => `<button class="btn" data-k="${k}">${esc(o)}</button>`).join("")}<button class="btn" data-k="-1" style="color:var(--muted)">Bilmiyorum</button></div></div>`;
    $$("[data-k]", el).forEach((b) => (b.onclick = () => { ans.push(+b.dataset.k === q.a); picks.push(+b.dataset.k); i++; show(); }));
  };
  const finish = () => {
    const pts = PLACEMENT.reduce((s, q, k) => s + (ans[k] ? q.l : 0), 0);
    const max = PLACEMENT.reduce((s, q) => s + q.l, 0), pct = pts / max;
    const L = pct < 0.15 ? LEVELS.find((l) => l.id === "A0") : LEVELS[pct < 0.3 ? 0 : pct < 0.5 ? 1 : pct < 0.7 ? 2 : pct < 0.88 ? 3 : 4];
    const prev = S.level;
    S.level = L.id; S.levelDate = today(); S.ptests = (S.ptests || 0) + 1;
    S.levelHist = (S.levelHist || []).concat([{ d: today(), l: L.id }]).slice(-12);
    S.weakG = {}; PLACEMENT.forEach((q, k) => { if (!ans[k] && q.g >= 0) S.weakG[q.g] = (S.weakG[q.g] || 0) + 1; });
    S.daily = null; addXP(20);
    PLACEMENT.forEach((q, k) => { if (!ans[k]) addMistake("Seviye testi", q.q, q.o[q.a], q.g >= 0 ? "Konu: " + GRAMMAR[q.g] : "Kelime bilgisi"); });
    el.innerHTML = `${head("Sonucun", "Bu bir tahmindir; gerçek band speaking ve writing'e de bağlıdır.")}
      <div class="card gauge"><div class="big" style="font-size:72px;color:var(--red)">${L.id}</div><div><h3>${L.tr} · tahmini band ${L.band}</h3>
      <p>${ans.filter(Boolean).length}/${PLACEMENT.length} doğru.${prev && prev !== L.id ? ` Önceki seviyen: <b>${esc(prev)}</b>.` : ""} Yol haritan buna göre güncellendi: başlangıç ünitesi, günün kelimeleri ve önerilen gramer konuları seviyene göre seçiliyor.${weakGrammar().length ? ` Zorlandığın konular: <b>${weakGrammar().map((k) => esc(GRAMMAR[k])).join(", ")}</b>.` : ""} 2 hafta sonra farklı sorularla yeniden ölçeceğiz.</p>
      <div class="row"><a class="btn p" href="#kurs">Kursa başla</a><button class="btn" id="rv">Cevaplarımı gör</button><a class="btn" href="#panel">Panele dön</a></div></div></div>
      <div id="rvl"></div>`;
    $("#rv").onclick = () => {
      $("#rv").hidden = true;
      $("#rvl").innerHTML = `<div class="card"><h3>Cevapların</h3><p class="lbl">Yanlışların hata defterine eklendi.</p>${PLACEMENT.map((q, k) => `<div class="q"><b>${k + 1}.</b> ${esc(q.q)}<div>${ans[k] ? `<span class="ok">✓ ${esc(q.o[q.a])}</span>` : `<span class="bad">${picks[k] < 0 ? "Bilmiyorum" : "✗ " + esc(q.o[picks[k]])}</span> → <span class="ok"><b>${esc(q.o[q.a])}</b></span>`}</div>${!ans[k] ? `<div class="lbl">${q.g >= 0 ? "Konu: " + esc(GRAMMAR[q.g]) : "Kelime bilgisi"}</div>` : ""}</div>`).join("")}</div>`;
      $("#rvl").scrollIntoView({ behavior: "smooth" });
    };
  };
  show();
};

// ---------- Kurs ----------
let nextBasicL = null;
const nextBasic = () => BASICS.findIndex((_, k) => !(S.bdone || {})[k]);
function basicList() {
  const bd = S.bdone || {}, bn = Object.keys(bd).length, nb = nextBasic();
  return `<div class="card"><div class="row sp" style="flex-wrap:nowrap"><h3 style="margin:0">Temel İngilizce · sıfırdan</h3><b>${bn}/${BASICS.length}</b></div>
    <p class="lbl">Hiç İngilizce bilmiyorsan buradan başla. Her kelimenin Türkçe okunuşu, her cümlenin Türkçesi var. Biten ünitelere istediğin zaman geri dönüp tekrar çalışabilirsin.</p>
    <div class="meter" style="margin-bottom:6px"><div style="width:${(bn / BASICS.length) * 100}%"></div></div>
    ${BASICS.map((u, i) => { const d = bd[i] != null, cur = i === nb; return `<div class="unit"><div class="num ${d ? "done" : cur ? "cur" : ""}">${d ? "✓" : i + 1}</div><div><b>${esc(u.t)}</b>${d ? ` <span class="pill">%${bd[i]}</span>` : ""}<div class="lbl">${esc(u.g)} · ${u.words.length} kelime</div></div><button class="btn ${cur ? "p" : ""}" data-bu="${i}">${d ? "Tekrar et" : cur ? "Başla" : "Aç"}</button></div>`; }).join("")}</div>`;
}
V.kurs = (el) => {
  const n = Object.keys(S.done).length, beg = isBeg();
  el.innerHTML = `${head("Kurs", beg ? `Önce Temel İngilizce: ${BASICS.length} uzun ünite, sıfırdan ve Türkçe açıklamalı. Bitirince IELTS kursuna geçersin.` : `IELTS'te en sık çıkan ${COURSE.length} konu. Her ünite: kelimeler, gramer, alıştırma, sınav stratejisi, okuma, konuşma ve yazma. Bütün dersler hazır; tıkladığın anda açılır.`)}
    ${beg ? basicList() + `<h3 style="margin:22px 0 8px">IELTS kursu <span class="lbl">(Temel İngilizce'den sonra)</span></h3>` : ""}
    <div class="card"><div class="row" style="flex-wrap:nowrap;margin-bottom:6px"><b>${n}/${COURSE.length} ünite</b><div class="meter"><div style="width:${(n / COURSE.length) * 100}%"></div></div></div>
    ${S.level ? `<p class="lbl">Seviyen ${esc(S.level)}: önerilen başlangıç Ünite ${(START_UNIT[S.level] || 0) + 1}. Önceki üniteler isteğe bağlı tekrar.</p>` : `<p class="lbl"><a href="#seviye">Seviye testini yap</a>, sana uygun başlangıç ünitesini önerelim.</p>`}
    ${COURSE.map((u, i) => { const d = S.done[i] != null, cur = !d && nextUnit() === i, opt = S.level && i < (START_UNIT[S.level] || 0); return `<div class="unit"><div class="num ${d ? "done" : cur ? "cur" : ""}">${d ? "✓" : i + 1}</div><div><b>${esc(u.t)}</b> <span class="pill">${UNIT_LEVEL[i] || ""}</span>${opt ? ` <span class="lbl">isteğe bağlı</span>` : ""}<div class="lbl">${esc(u.g)} · ${esc(u.s)}</div></div><button class="btn ${cur ? "p" : ""}" data-u="${i}">${d ? "Tekrar et" : cur ? "Başla" : "Aç"}</button></div>`; }).join("")}</div>`;
  if (!beg) el.insertAdjacentHTML("beforeend", `<details style="margin-top:14px"><summary class="lbl" style="cursor:pointer">Temel İngilizce (sıfırdan, ${BASICS.length} ünite)</summary>${basicList()}</details>`);
  $$("[data-u]", el).forEach((b) => (b.onclick = () => lesson(el, +b.dataset.u)));
  $$("[data-bu]", el).forEach((b) => (b.onclick = () => basicLesson(el, +b.dataset.bu)));
  if (nextBasicL != null) { const k = nextBasicL; nextBasicL = null; basicLesson(el, k); return; }
  if (nextLesson != null) { const k = nextLesson; nextLesson = null; lesson(el, k); }
};

// Çoktan seçmeli soru listesi (Temel İngilizce ve Japonca dersleri)
function mcqBlock(box, items, onAns) {
  box.innerHTML = items.map((x, k) => `<div class="q" data-mq="${k}"><b>${k + 1}.</b> ${x.play ? `<button class="btn sm" data-pl>▶ Dinle</button> ` : ""}<span class="${x.jp ? "jp" : ""}">${esc(x.q)}</span><div class="row" style="margin-top:6px">${x.o.map((o, j) => `<button class="btn sm ${x.jp ? "jp" : ""}" data-o="${j}">${esc(o)}</button>`).join("")}</div><div class="fbk"></div></div>`).join("");
  $$("[data-mq]", box).forEach((d) => {
    const x = items[d.dataset.mq];
    const pl = $("[data-pl]", d); if (pl) pl.onclick = x.play;
    $$("[data-o]", d).forEach((b) => (b.onclick = () => {
      const ok = +b.dataset.o === x.a;
      $$("[data-o]", d).forEach((y) => { y.disabled = true; if (+y.dataset.o === x.a) y.style.borderColor = "var(--ok)"; });
      if (!ok) b.style.borderColor = "var(--bad)";
      $(".fbk", d).innerHTML = `<p class="${ok ? "ok" : "bad"}" style="margin:6px 0 0">${ok ? "Doğru." : "Yanlış. Doğrusu: " + esc(x.o[x.a])}${x.why ? ` <span class="muted">${esc(x.why)}</span>` : ""}</p>`;
      onAns(ok, x);
    }));
  });
}
const optsFrom = (right, pool, n = 4) => { const o = shuffle([right].concat(shuffle(pool.filter((p) => p !== right)).slice(0, n - 1))); return { o, a: o.indexOf(right) }; };
// Söylenen cümle hedefe ne kadar benziyor (0–100)
const sayScore = (t, target) => { const tw = words(target), gw = words(t); if (!tw.length) return 0; return Math.round((tw.filter((w) => gw.some((g) => g === w || (w.length > 4 && g.slice(0, -1) === w.slice(0, -1)))).length / tw.length) * 100); };
// Sayfayı adım adım gösteren gezgin
function stepper(z, names, key, onShow) {
  const secs = $$(":scope > .card", z); let st = Math.min(key.get() || 0, secs.length - 1);
  const bar = document.createElement("div"); bar.className = "row sp"; bar.style.marginTop = "4px";
  bar.innerHTML = `<button class="btn" data-sp>← Geri</button><button class="btn p" data-sn>Devam →</button>`; z.after(bar);
  const head = z.previousElementSibling;
  const show = (n, scroll) => {
    st = Math.max(0, Math.min(secs.length - 1, n)); key.set(st);
    secs.forEach((c, k) => (c.hidden = k !== st));
    if (head) { $("[data-st]", head).textContent = `Adım ${st + 1}/${secs.length}`; $("[data-sn2]", head).textContent = names[st] || ""; $("[data-bar]", head).style.width = ((st + 1) / secs.length) * 100 + "%"; }
    $("[data-sp]", bar).disabled = st === 0; $("[data-sn]", bar).hidden = st === secs.length - 1;
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
    if (onShow) onShow(st);
  };
  $("[data-sp]", bar).onclick = () => { stopSpeak(); show(st - 1, true); };
  $("[data-sn]", bar).onclick = () => { stopSpeak(); show(st + 1, true); };
  show(st);
  return show;
}
const stepHead = () => `<div class="card" style="padding:12px 16px"><div class="row sp" style="flex-wrap:nowrap"><b data-st></b><span class="lbl" data-sn2></span></div><div class="meter" style="margin-top:8px"><div data-bar></div></div></div>`;

function basicLesson(el, i) {
  const u = BASICS[i]; S.bdone = S.bdone || {}; S.bstep = S.bstep || {};
  let qOK = 0, qN = 0;
  const testW = shuffle(u.words).slice(0, 10), listenW = shuffle(u.words).slice(0, 8);
  el.innerHTML = `<div class="row sp"><a href="#kurs">← Üniteler</a><select id="bsel" style="max-width:62%">${BASICS.map((x, k) => `<option value="${k}" ${k === i ? "selected" : ""}>${S.bdone[k] != null ? "✓ " : ""}${k + 1}. ${esc(x.t)}</option>`).join("")}</select></div>
    ${head(`Temel İngilizce · Ünite ${i + 1}: ${esc(u.t)}`, esc(u.g) + (S.bdone[i] != null ? ` · <b>tamamlandı (%${S.bdone[i]})</b> — tekrar çalışabilirsin` : ""))}
    ${stepHead()}<div id="lz"></div>`;
  const z = $("#lz");
  const wordRow = (v, k) => `<div class="q"><div class="row sp" style="flex-wrap:nowrap"><div><b style="font-size:19px">${esc(v[0])}</b> <span class="lbl">okunuşu:</span> <b>${esc(v[1])}</b><div style="font-size:16px">${esc(v[2])}</div></div><button class="btn sm" data-w="${k}">▶</button></div><div class="muted" style="margin-top:4px"><i>${esc(v[3])}</i> — ${esc(v[4])} <button class="btn sm" data-we="${k}">▶</button></div></div>`;
  z.innerHTML = `
    <div class="card sheet"><div class="step">Giriş</div><p style="margin-top:0">${esc(u.intro)}</p>
      <p class="lbl">Bu ünitede: ${u.words.length} kelime · ${u.phrases.length} kalıp cümle · gramer · ${u.ex.length} alıştırma · dinleme · diyalog · ${testW.length} soruluk mini test. Yaklaşık 25–35 dakika.</p>
      <div class="fb"><h4>Nasıl çalışmalı?</h4>Her kelimede ▶'ye bas, dinle, sesli tekrar et. Okunuş satırı Türkçe harflerle yazıldı; aynen okursan doğruya çok yakın olur. Takıldığın yerde geri dönebilirsin.</div></div>
    <div class="card"><div class="row sp"><div class="step">Kelimeler (1/2)</div><button class="btn sm" id="addall">Hepsini kartlarıma ekle</button></div>${u.words.slice(0, Math.ceil(u.words.length / 2)).map((v, k) => wordRow(v, k)).join("")}</div>
    <div class="card"><div class="step">Kelimeler (2/2)</div>${u.words.slice(Math.ceil(u.words.length / 2)).map((v, k) => wordRow(v, k + Math.ceil(u.words.length / 2))).join("")}</div>
    <div class="card"><div class="step">Dinle ve anlamını seç</div><p class="lbl">▶'ye bas, duyduğun kelimenin Türkçesini seç.</p><div id="lq"></div></div>
    <div class="card"><div class="step">Kalıp cümleler · dinle ve söyle</div><p class="lbl">Her cümleyi dinle, sonra 🎤'ye basıp sen söyle. Claude ne duyduğunu yazar.</p>${u.phrases.map((p, k) => `<div class="q"><b style="font-size:18px">${esc(p[0])}</b> <button class="btn sm" data-p="${k}">▶</button> <button class="btn sm" data-ps="${k}">🐢</button><div class="lbl">okunuşu: <b>${esc(p[1])}</b></div><div>${esc(p[2])}</div><div class="row" style="margin-top:6px"><button class="btn sm p" data-pr="${k}">🎤 Söyle</button><span data-prs="${k}"></span></div></div>`).join("")}</div>
    <div class="card"><div class="step">Gramer: ${esc(u.g)}</div><p class="pre">${esc(u.gram.x)}</p>${u.gram.e.map((x, k) => `<p style="margin:8px 0"><b>${esc(x[0])}</b> <button class="btn sm" data-ge="${k}">▶</button><br><span class="muted">${esc(x[1])}</span></p>`).join("")}</div>
    <div class="card"><div class="step">Alıştırma</div><div id="exq"></div></div>
    <div class="card"><div class="row sp"><div class="step">Diyalog</div><button class="btn sm" id="dall">▶ Hepsini dinle</button></div><p class="lbl">Önce dinle, sonra kendi satırlarını sesli söyle. Türkçesini gizleyip anlamaya çalış.</p><label class="row lbl"><input type="checkbox" id="dtr" checked> Türkçesini göster</label>
      ${u.dlg.map((d, k) => `<div class="q"><b>${esc(d[0])}:</b> ${esc(d[1])} <button class="btn sm" data-d="${k}">▶</button> <button class="btn sm" data-dr="${k}">🎤</button> <span data-drs="${k}"></span><div class="muted dtr">${esc(d[2])}</div></div>`).join("")}</div>
    <div class="card"><div class="step">Mini test: Türkçe → İngilizce</div><div id="tq"></div></div>
    <div class="card" id="bend"><div class="step">Bitiş</div><p id="breq"></p><div class="row"><button class="btn p" id="bfin">Üniteyi tamamla</button></div>
      <div class="row" style="margin-top:12px">${i > 0 ? `<button class="btn" id="bprv">← Önceki ünite</button>` : ""}${i + 1 < BASICS.length ? `<button class="btn" id="bnxt">Sonraki ünite →</button>` : ""}<a class="btn" href="#kurs">Ünite listesi</a></div></div>`;
  const total = listenW.length + u.ex.length + testW.length, need = Math.ceil(total * 0.6);
  const upd = () => { const done = qN; $("#bfin").disabled = done < need; $("#breq").textContent = done < need ? `Tamamlamak için soruların en az ${need} tanesini çöz (şu an ${done}/${total}). Geri dönüp eksikleri yapabilirsin.` : `${done}/${total} soru · ${qOK} doğru (%${Math.round((qOK / Math.max(1, done)) * 100)}). Üniteyi tamamlayabilirsin.`; };
  const ans = (ok, x) => { qN++; if (ok) qOK++; else if (x.mist) addMistake("Temel İngilizce", x.mist[0], x.mist[1], x.mist[2] || ""); upd(); };
  const trPool = u.words.map((v) => v[2]), enPool = u.words.map((v) => v[0]);
  mcqBlock($("#lq"), listenW.map((v) => ({ q: "Bu kelime ne demek?", play: () => speak(v[0]), ...optsFrom(v[2], trPool), mist: [v[0], v[2], "okunuşu: " + v[1]] })), ans);
  mcqBlock($("#exq"), u.ex.map(([q, o, a, why]) => ({ q, o: o.split("|"), a, why, mist: [q, o.split("|")[a], why] })), ans);
  mcqBlock($("#tq"), testW.map((v) => ({ q: `“${v[2]}” İngilizcede hangisi?`, ...optsFrom(v[0], enPool), why: "okunuşu: " + v[1], mist: [v[2], v[0], "okunuşu: " + v[1]] })), ans);
  upd();
  $$("[data-w]", z).forEach((b) => (b.onclick = () => speak(u.words[b.dataset.w][0])));
  $$("[data-we]", z).forEach((b) => (b.onclick = () => speak(u.words[b.dataset.we][3])));
  $$("[data-p]", z).forEach((b) => (b.onclick = () => speak(u.phrases[b.dataset.p][0])));
  $$("[data-ps]", z).forEach((b) => (b.onclick = () => speak(u.phrases[b.dataset.ps][0], { rate: 0.7 })));
  $$("[data-ge]", z).forEach((b) => (b.onclick = () => speak(u.gram.e[b.dataset.ge][0])));
  $$("[data-d]", z).forEach((b) => (b.onclick = () => speak(u.dlg[b.dataset.d][1])));
  $("#dall").onclick = () => speakLines ? speakLines(u.dlg.map((d) => d[1])) : speak(u.dlg.map((d) => d[1]).join(" "));
  $("#dtr").onchange = (e) => $$(".dtr", z).forEach((d) => (d.hidden = !e.target.checked));
  const micRow = (btn, target, out) => recButton(btn, { onStop: (t) => { const sc = sayScore(t, target); out.innerHTML = sc >= 75 ? `<span class="ok">✓ Çok iyi (%${sc})</span>` : `<span class="bad">Duyulan: “${esc(t || "…")}” · %${sc} — tekrar dinle, yavaş söyle.</span>`; addXP(sc >= 75 ? 3 : 1, "telaffuz", sc); } });
  $$("[data-pr]", z).forEach((b) => micRow(b, u.phrases[b.dataset.pr][0], $(`[data-prs="${b.dataset.pr}"]`, z)));
  $$("[data-dr]", z).forEach((b) => micRow(b, u.dlg[b.dataset.dr][1], $(`[data-drs="${b.dataset.dr}"]`, z)));
  const addWords = () => { let c = 0; u.words.forEach((v) => { if (!S.custom.some((x) => x.w.toLowerCase() === v[0].toLowerCase())) { S.custom.push({ w: v[0], ipa: "", ok: v[1], tr: v[2], ex: v[3], exTr: v[4], topic: "Temel " + (i + 1) + ": " + u.t.split(/[:!?]/)[0] }); c++; } }); save(); return c; };
  $("#addall").onclick = () => { const c = addWords(); toast(c ? `${c} kelime kartlarına eklendi.` : "Hepsi zaten kartlarında."); };
  $("#bsel").onchange = (e) => { leave(); basicLesson(el, +e.target.value); window.scrollTo(0, 0); };
  if ($("#bprv")) $("#bprv").onclick = () => { leave(); basicLesson(el, i - 1); window.scrollTo(0, 0); };
  if ($("#bnxt")) $("#bnxt").onclick = () => { leave(); basicLesson(el, i + 1); window.scrollTo(0, 0); };
  $("#bfin").onclick = () => {
    if (qN < need) return;
    const sc = Math.round((qOK / qN) * 100); S.bdone[i] = sc; S.bstep[i] = 0; addWords(); addXP(40, "gramer", sc);
    $("#breq").innerHTML = `<b class="ok">Ünite ${i + 1} tamamlandı · %${sc}</b><br>Kelimeler kartlarına eklendi. Bu üniteye istediğin zaman listeden ya da yukarıdaki seçiciden dönüp tekrar çalışabilirsin.`;
    $("#bfin").textContent = "Tamamlandı ✓"; $("#bfin").disabled = true; toast(`Ünite ${i + 1} tamamlandı · %${sc}`);
  };
  stepper(z, ["Giriş", "Kelimeler 1", "Kelimeler 2", "Dinleme", "Kalıp cümleler", "Gramer", "Alıştırma", "Diyalog", "Mini test", "Bitiş"], { get: () => S.bstep[i], set: (n) => { S.bstep[i] = n; save(); } });
}
function lesson(el, i) {
  const u = COURSE[i], L = LESSONS[i];
  el.innerHTML = `<p><a href="#kurs">← Kurs</a></p>${head(`Ünite ${i + 1}: ${esc(u.t)}`, `${esc(u.g)} · ${esc(u.s)}`)}
    <div class="card" style="padding:12px 16px"><div class="row sp" style="flex-wrap:nowrap"><b id="lst"></b><span class="lbl" id="lsn"></span></div><div class="meter" style="margin-top:8px"><div id="lbar"></div></div></div>
    <div id="lz"></div>
    <div class="row sp" style="margin-top:4px"><button class="btn" id="lprev">← Geri</button><button class="btn p" id="lnext">Devam →</button></div>`;
  const z = $("#lz");
  z.innerHTML = `
    <div class="card sheet"><div class="step">1 · Giriş</div><p style="margin:0">${esc(L.intro_tr)}</p></div>
    <div class="card"><div class="row sp"><div class="step">2 · Kelimeler</div><button class="btn sm" id="addall">Hepsini desteye ekle</button></div>
      <div class="scroll"><table class="data stack"><thead><tr><th>Kelime</th><th>Anlam</th><th>Örnek</th><th></th></tr></thead><tbody>${(L.vocab || []).map((v, k) => `<tr><td><b>${esc(v.w)}</b><br><span class="lbl">${esc(v.ipa)}</span></td><td>${esc(v.tr)}</td><td><i>${esc(v.ex)}</i></td><td><button class="btn sm" data-sv="${k}">Dinle</button></td></tr>`).join("")}</tbody></table></div></div>
    <div class="card"><div class="step">3 · Gramer: ${esc(u.g)}</div><p class="pre">${esc(L.grammar.explain_tr)}</p>
      ${(L.grammar.examples || []).map((x) => `<p style="margin:6px 0"><b>${esc(x.en)}</b> <button class="btn sm" data-say="${esc(x.en)}">Dinle</button><br><span class="muted">${esc(x.tr)}</span></p>`).join("")}
      <div class="fb"><h4>Türklerin sık yaptığı hatalar</h4><ul>${(L.grammar.mistakes_tr || []).map((m) => `<li>${esc(m)}</li>`).join("")}</ul></div></div>
    <div class="card"><div class="step">4 · Alıştırma</div>${(L.exercises || []).map((x, k) => `<div class="q" data-q="${k}"><b>${k + 1}.</b> ${esc(x.q)}<div class="row" style="margin-top:6px">${x.o.map((o, j) => `<button class="btn sm" data-o="${j}">${esc(o)}</button>`).join("")}</div><div class="fbk"></div></div>`).join("")}<div id="exs" class="lbl"></div></div>
    <div class="card"><div class="step">5 · Sınav stratejisi: ${esc(u.s)}</div><ol>${(L.skill.tips_tr || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ol><div class="fb ai"><h4>Örnek</h4><div class="pre">${esc(L.skill.model)}</div><button class="btn sm" data-say="${esc(L.skill.model)}" style="margin-top:8px">Dinle</button></div></div>
    <div class="card"><div class="step">6 · Okuma</div><p class="lbl">Bilmediğin kelimeye çift tıkla.</p><div class="passage" id="lr" style="max-height:none">${esc(L.reading.text)}</div>
      ${(L.reading.qs || []).map((q, k) => `<div class="q" data-r="${k}">${esc(q.q)}<div class="row" style="margin-top:6px">${["TRUE", "FALSE", "NOT GIVEN"].map((o) => `<button class="btn sm" data-t="${o}">${o}</button>`).join("")}</div><div class="fbk"></div></div>`).join("")}</div>
    <div class="card"><div class="step">7 · Konuşma</div>${L.speaking.map((q, k) => `<p><b>${["Part 1", "Part 2", "Part 3"][k]}:</b> ${esc(q)} <button class="btn sm" data-say="${esc(q)}">Dinle</button></p>`).join("")}
      <p class="lbl">Part 3 sorusunu cevapla; Claude, ünitenin kelime ve gramerini kullanıp kullanmadığını kontrol etsin.</p>
      <div class="row"><button class="btn p" id="lrec">Cevapla</button></div><div class="tx" id="ltx" style="margin-top:10px"></div><div id="lfb"></div></div>
    <div class="card"><div class="step">8 · Yazma</div><p>${esc(L.writing)}</p><button class="btn" id="lw">Writing bölümünde yaz</button></div>
    <div class="card" id="lend"><div class="step">Bitiş</div><p id="lreq" class="lbl"></p><div class="row"><button class="btn p" id="fin" disabled>Üniteyi tamamla</button>${i > 0 ? `<button class="btn" id="pvu">← Önceki ünite</button>` : ""}${i + 1 < COURSE.length ? `<button class="btn" id="nxu">Sonraki ünite →</button>` : ""}</div></div>`;
  let exOK = 0, exN = 0, rdOK = 0, rdN = 0;
  const total = (L.exercises || []).length + (L.reading.qs || []).length, need = Math.ceil(total / 2);
  const updFin = () => { const done = exN + rdN; $("#fin").disabled = done < need; $("#lreq").textContent = done < need ? `Üniteyi tamamlamak için alıştırma ve okuma sorularından en az ${need} tanesini çöz (şu an ${done}/${total}).` : `${done}/${total} soru çözüldü · ${exOK + rdOK} doğru. Hazırsan üniteyi tamamla.`; };
  $$("[data-sv]", z).forEach((b) => (b.onclick = () => { const v = L.vocab[b.dataset.sv]; speak(v.w + ". " + v.ex); }));
  $$("[data-say]", z).forEach((b) => (b.onclick = () => speak(b.dataset.say)));
  $("#addall").onclick = () => { let c = 0; L.vocab.forEach((v) => { if (!deck().some((x) => x.w.toLowerCase() === v.w.toLowerCase())) { S.custom.push({ ...v, topic: u.t }); c++; } }); save(); toast(c ? `${c} kelime destene eklendi.` : "Hepsi zaten destende."); };
  $$("[data-q]", z).forEach((d) => $$("[data-o]", d).forEach((b) => (b.onclick = () => {
    const x = L.exercises[d.dataset.q], ok = +b.dataset.o === +x.a; exN++; if (ok) exOK++; else addMistake("Kurs", x.q, x.o[x.a], x.why_tr);
    $$("[data-o]", d).forEach((y) => { y.disabled = true; if (+y.dataset.o === +x.a) y.style.borderColor = "var(--ok)"; });
    if (!ok) b.style.borderColor = "var(--bad)";
    $(".fbk", d).innerHTML = `<p class="${ok ? "ok" : "bad"}" style="margin:6px 0 0">${ok ? "Doğru." : "Yanlış."} <span class="muted">${esc(x.why_tr)}</span></p>`;
    $("#exs").textContent = `${exOK}/${exN} doğru`; updFin();
  })));
  $$("[data-r]", z).forEach((d) => $$("[data-t]", d).forEach((b) => (b.onclick = () => {
    const q = L.reading.qs[d.dataset.r], ok = b.dataset.t === q.a; rdN++; if (ok) rdOK++; else addMistake("Kurs okuma", q.q, q.a, q.why_tr);
    $$("[data-t]", d).forEach((y) => (y.disabled = true));
    $(".fbk", d).innerHTML = `<p class="${ok ? "ok" : "bad"}" style="margin:6px 0 0">${ok ? "Doğru" : "Cevap: " + esc(q.a)}. <span class="muted">${esc(q.why_tr || "")}</span></p>`;
    updFin();
  })));
  lookup($("#lr"));
  updFin();
  const secs = $$(":scope > .card", z), NAMES = ["Giriş", "Kelimeler", "Gramer", "Alıştırma", "Sınav stratejisi", "Okuma", "Konuşma", "Yazma", "Bitiş"];
  S.lstep = S.lstep || {};
  let st = Math.min(S.lstep[i] || 0, secs.length - 1);
  const showStep = (n, scroll) => {
    st = Math.max(0, Math.min(secs.length - 1, n)); S.lstep[i] = st; save();
    secs.forEach((c, k) => (c.hidden = k !== st));
    $("#lst").textContent = `Adım ${st + 1}/${secs.length}`; $("#lsn").textContent = NAMES[st] || "";
    $("#lbar").style.width = ((st + 1) / secs.length) * 100 + "%";
    $("#lprev").disabled = st === 0; $("#lnext").hidden = st === secs.length - 1;
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
  };
  $("#lprev").onclick = () => showStep(st - 1, true);
  $("#lnext").onclick = () => showStep(st + 1, true);
  showStep(st);
  recButton($("#lrec"), { long: true, onUpdate: liveTx($("#ltx")), onStop: (t) => {
    if (!t) return;
    aiStream($("#lfb"), `Ünite konusu: ${u.t}. Gramer odağı: ${u.g}. Ünite kelimeleri: ${L.vocab.map((v) => v.w).join(", ")}.
Soru (Part 3): "${L.speaking[2]}"
Öğrencinin konuşması (konuşma tanıma ile yazıya döküldü): """${t}"""
Kısa geri bildirim ver: 1) tahmini band, 2) gramer hataları (yanlış → doğru), 3) hangi ünite kelimelerini kullandı / nerede kullanabilirdi, 4) 3 cümlelik geliştirilmiş versiyon.`);
    addXP(10, "speaking", 70);
  } });
  $("#lw").onclick = () => { S.pendingWrite = { task: 2, min: 250, time: 40, p: L.writing }; save(); go("writing"); };
  if ($("#nxu")) $("#nxu").onclick = () => { leave(); lesson(el, i + 1); window.scrollTo(0, 0); };
  if ($("#pvu")) $("#pvu").onclick = () => { leave(); lesson(el, i - 1); window.scrollTo(0, 0); };
  $("#fin").onclick = () => {
    if (exN + rdN < need) return;
    const sc = Math.round(((exOK + rdOK) / (exN + rdN)) * 100);
    S.done[i] = sc; L.vocab.forEach((v) => { if (!deck().some((x) => x.w.toLowerCase() === v.w.toLowerCase())) S.custom.push({ ...v, topic: u.t }); });
    S.lstep[i] = 0; addXP(50, "gramer", sc); toast(`Ünite ${i + 1} tamamlandı · %${sc} · kelimeler destene eklendi`); go("kurs");
  };
}

// ---------- Kelime ----------
const BOX = [0, 1, 3, 7, 16, 35];
V.kelime = (el) => {
  el.innerHTML = `${head("Kelime", "Aralıklı tekrar: bildiğin kelime daha seyrek, zorlandığın kelime daha sık karşına çıkar. Her kelimeyi sesli söyle.")}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el);
  const M = { kart: cards, kat: cats, test: quiz, liste: list, ekle: adder };
  tabs($("#t", el), [["kart", "Kartlar"], ["kat", "Kategoriler"], ["test", "Test"], ["liste", "Destem"], ["ekle", "Ekle / üret"]], "kart", (k) => M[k]());
  cards();

  function cards() {
    const due = nextCards || shuffle(deck().filter(isDue)).slice(0, 15); nextCards = null;
    if (!due.length) {
      if (isBeg()) { box.innerHTML = `<div class="card sheet"><h3>Bugünlük tekrarlar bitti</h3><p>Yeni kelimeler için günün 10 kelimesini aç ya da Temel İngilizce'de sıradaki üniteye geç.</p><div class="row"><button class="btn p" id="dd">Günün 10 kelimesi</button><a class="btn" href="#kurs">Temel İngilizce</a></div></div>`; $("#dd").onclick = async () => { const d = await ensureDaily(); nextCards = d.words.map((v) => deck().find((x) => x.w === v.w)).filter(Boolean); cards(); }; return; }
      box.innerHTML = `<div class="card sheet"><h3>Bugünlük tekrarlar bitti</h3><p>Yeni kelime için <b>Kelime ekle / üret</b> sekmesine geç ya da kursta yeni bir ünite aç.</p></div>`; return;
    }
    let i = 0;
    const show = () => {
      if (i >= due.length) { box.innerHTML = `<div class="card sheet"><h3>Oturum bitti</h3><p>${due.length} kelime tekrar edildi.</p><button class="btn p" id="ag">Devam et</button></div>`; $("#ag").onclick = cards; return; }
      const v = due[i], lv = S.srs[v.w] ? S.srs[v.w].lvl : 0;
      box.innerHTML = `<div class="card sheet">
        <div class="row sp"><span class="pill">${esc(v.topic || "")}</span><span class="lbl">${i + 1} / ${due.length} · seviye ${lv}/5</span></div>
        <div class="word">${esc(v.w)}</div><div class="ipa">${esc(v.ipa || "")}</div>${v.ok ? `<div style="font-size:17px;margin-top:4px">Okunuşu: <b>${esc(v.ok)}</b></div>` : ""}
        <div class="row" style="margin-top:12px"><button class="btn" id="h">Dinle</button><button class="btn" id="hs">Yavaş</button><button class="btn p" id="say">Söyle</button><span id="sr"></span></div>
        <div id="back" hidden style="margin-top:14px"><div style="font-size:21px">${esc(v.tr)}</div><p style="margin-bottom:2px"><i>${esc(v.ex)}</i> <button class="btn sm" id="he">Dinle</button></p>${v.exTr ? `<p class="muted" style="margin-top:0">${esc(v.exTr)}</p>` : ""}${isBeg() ? "" : `<p class="lbl">${links(v.w)}</p>`}</div>
        <div class="row" style="margin-top:12px"><button class="btn" id="rv">Anlamını göster</button></div>
        <div class="row" id="gr" hidden style="margin-top:12px"><button class="btn" data-g="0">Bilmiyordum</button><button class="btn" data-g="1">Zorlandım</button><button class="btn p" data-g="2">Biliyordum</button></div></div>`;
      $("#h").onclick = () => speak(v.w); $("#hs").onclick = () => speak(v.w, { rate: 0.7 }); $("#he").onclick = () => speak(v.ex);
      recButton($("#say"), { onStop: (t) => {
        const target = words(v.w), got = words(t);
        const ok = target.every((w) => got.some((g) => g === w || (w.length > 5 && g.slice(0, -2) === w.slice(0, -2))));
        $("#sr").innerHTML = ok ? `<span class="ok">Anlaşıldı ✓</span>` : `<span class="bad">Duyulan: “${esc(t || "…")}” — tekrar dinle, dene.</span>`;
        if (ok) addXP(2);
      } });
      $("#rv").onclick = () => { $("#back").hidden = false; $("#gr").hidden = false; $("#rv").hidden = true; };
      if (isBeg() && !S.srs[v.w]) { $("#rv").click(); speak(v.w); }
      $$("[data-g]", box).forEach((b) => (b.onclick = () => {
        const q = +b.dataset.g, cur = S.srs[v.w] || { lvl: 0 };
        const lvl = q === 2 ? Math.min(cur.lvl + 1, 5) : q === 1 ? Math.max(cur.lvl, 1) : 0;
        S.srs[v.w] = { lvl, due: Date.now() + (q === 0 ? 5 * 6e4 : (BOX[lvl] || 0.01) * 864e5) };
        const isD = S.daily && S.daily.date === today() && S.daily.words.some((x) => x.w.toLowerCase() === v.w.toLowerCase());
        addXP(q === 2 ? 5 : 2, isD ? "daily" : "kelime", [20, 60, 100][q]); i++; show();
      }));
    };
    show();
  }
  function cats() {
    box.innerHTML = `<div class="tiles">${GEN_CATS.map(([k]) => `<a class="tile" href="#" data-c="${k}"><b>${esc(CAT_NAME[k])}</b><span>${BANK[k] ? BANK[k].list.length + " hazır · " : ""}${(lsGet("ik-gen-" + k) || []).length ? (lsGet("ik-gen-" + k) || []).length + " üretilmiş · " : ""}Claude ile sınırsız</span></a>`).join("")}</div>`;
    $$("[data-c]", box).forEach((a) => (a.onclick = (e) => { e.preventDefault(); catView(a.dataset.c); }));
  }
  function catView(k) {
    const gen = lsGet("ik-gen-" + k) || [];
    const list = (BANK[k] ? BANK[k].list.map(([w, tr, ex]) => ({ w, tr, ex })) : []).concat(gen);
    const inDeck = (w) => deck().some((x) => x.w.toLowerCase() === w.toLowerCase());
    const desc = BANK[k] ? BANK[k].desc : "Claude bu kategoride seviyene göre yeni ifadeler üretir.";
    box.innerHTML = `<div class="card"><p style="margin-top:0"><a href="#" id="bk">← Kategoriler</a></p><h3>${esc(CAT_NAME[k])}</h3><p class="lbl">${esc(desc)}</p>
      <div class="row"><button class="btn p" id="st">10 yenisini kartla çalış</button><button class="btn b" id="mr">Claude'dan 20 yeni getir</button></div>
      <input type="text" id="cf" placeholder="Bu kategoride ara…" style="width:100%;margin-top:12px"><div id="cl" style="margin-top:6px"></div></div>`;
    $("#bk").onclick = (e) => { e.preventDefault(); cats(); };
    const draw = (q = "") => {
      const f = list.filter((v) => (v.w + " " + v.tr).toLowerCase().includes(q.toLowerCase()));
      $("#cl").innerHTML = f.length ? f.map((v) => `<div class="dw"><div><b>${esc(v.w)}</b><div>${esc(v.tr)}</div><div class="lbl"><i>${esc(v.ex)}</i></div></div><div class="row" style="flex-wrap:nowrap"><button class="btn sm" data-s="${esc(v.w)}" aria-label="Dinle">▶</button><button class="btn sm" data-a="${esc(v.w)}" ${inDeck(v.w) ? "disabled" : ""}>${inDeck(v.w) ? "✓" : "+"}</button></div></div>`).join("") : `<p class="muted">Henüz ifade yok — “Claude'dan 20 yeni getir”e bas.</p>`;
      $$("[data-s]", box).forEach((b) => (b.onclick = () => { const v = list.find((x) => x.w === b.dataset.s); speak(v.w + (k === "proverb" ? "" : ". " + v.ex)); }));
      $$("[data-a]", box).forEach((b) => (b.onclick = () => { const v = list.find((x) => x.w === b.dataset.a); if (addWord({ ...v, topic: CAT_NAME[k] })) { b.textContent = "✓"; b.disabled = true; } }));
    };
    $("#cf").oninput = (e) => draw(e.target.value); draw();
    $("#st").onclick = () => {
      const fresh = shuffle(list.filter((v) => !inDeck(v.w))).slice(0, 10);
      if (!fresh.length) { toast("Bu kategorideki her şey destende. Claude'dan yenilerini getir."); return; }
      fresh.forEach((v) => S.custom.push({ w: v.w, tr: v.tr, ex: v.ex, ipa: "", topic: CAT_NAME[k] })); save();
      nextCards = fresh.map((v) => deck().find((x) => x.w === v.w)).filter(Boolean);
      $$("#t button", el).forEach((b) => b.classList.toggle("on", b.dataset.k === "kart")); cards();
    };
    $("#mr").onclick = async () => {
      const b = $("#mr"); b.innerHTML = `<span class="spin"></span> Üretiliyor…`; b.disabled = true;
      const g = GEN_CATS.find((x) => x[0] === k)[1];
      try {
        const r = await askJSON(`Give 20 ${g} for a Turkish learner (CEFR ${S.level || "B1"}; include some above their level). ${k === "proverb" ? 'For "tr" give the closest Turkish proverb equivalent; for "ex" explain the meaning in Turkish.' : 'For "tr" give a short Turkish meaning; for "ex" a natural English example sentence.'}${k === "slang" ? " Mark UK or US in tr when regional. No offensive words." : ""} Do not repeat any of: ${list.map((v) => v.w).slice(-300).join("; ")}.
JSON {"items":[{"w":"","tr":"","ex":""}]}`);
        const have = new Set(list.map((v) => v.w.toLowerCase()));
        const add = (r.items || []).filter((v) => v && v.w && !have.has(String(v.w).toLowerCase())).map((v) => ({ w: String(v.w), tr: String(v.tr || ""), ex: String(v.ex || "") }));
        gen.push(...add); lsSet("ik-gen-" + k, gen); list.push(...add); toast(add.length + " yeni ifade eklendi.");
        draw($("#cf").value);
      } catch (e) { toast("Üretilemedi; tekrar dene."); }
      b.textContent = "Claude'dan 20 yeni getir"; b.disabled = false;
    };
  }
  function quiz() {
    const qs = shuffle(deck()).slice(0, 10); let n = 0, c = 0;
    const askq = () => {
      if (n >= qs.length) { addXP(c * 3, "kelime", c * 10); box.innerHTML = `<div class="card sheet"><div class="big">${c}/10</div><p>${c >= 8 ? "Çok iyi." : c >= 5 ? "Fena değil; kartlarla tekrar et." : "Bu kelimeleri kartlarla çalış."}</p><button class="btn p" id="re">Yeni test</button></div>`; $("#re").onclick = quiz; return; }
      const v = qs[n], type = n % 3, opts = shuffle([v, ...shuffle(deck().filter((x) => x !== v)).slice(0, 3)]);
      const stem = v.w.toLowerCase().slice(0, Math.max(4, v.w.length - 3)).replace(/[^a-z]/g, "");
      const blank = v.ex.replace(new RegExp(stem + "[a-z]*", "i"), "______");
      const prompt = type === 0 ? `<b>${esc(v.w)}</b>` : type === 1 ? esc(blank) : `Dinle ve anlamını seç <button class="btn sm" id="pl">Tekrar çal</button>`;
      box.innerHTML = `<div class="card sheet"><div class="lbl">Soru ${n + 1}/10 · ${["Anlamı hangisi?", "Boşluğa hangi kelime?", "Dinleme"][type]}</div><div class="sent">${prompt}</div>
        <div class="grid">${opts.map((o, k) => `<button class="btn" data-k="${k}">${esc(type === 1 ? o.w : o.tr)}</button>`).join("")}</div><div id="qr" style="margin-top:12px"></div></div>`;
      if (type !== 1) speak(v.w);
      if (type === 2) $("#pl").onclick = () => speak(v.w);
      $$("[data-k]", box).forEach((b) => (b.onclick = () => {
        const ok = opts[b.dataset.k] === v; if (ok) c++;
        $$("[data-k]", box).forEach((x) => { x.disabled = true; if (opts[x.dataset.k] === v) x.style.borderColor = "var(--ok)"; });
        if (!ok) { addMistake("Kelime", v.w, v.tr, v.ex); b.style.borderColor = "var(--bad)"; const s = S.srs[v.w] || { lvl: 0 }; S.srs[v.w] = { lvl: 0, due: Date.now() }; save(); }
        $("#qr").innerHTML = `<p><span class="${ok ? "ok" : "bad"}">${ok ? "Doğru." : "Yanlış."}</span> <b>${esc(v.w)}</b> — ${esc(v.tr)}. <i>${esc(v.ex)}</i></p><button class="btn p" id="nx">Sonraki</button>`;
        $("#nx").onclick = () => { n++; askq(); };
      }));
    };
    askq();
  }
  function list() {
    const lv = (w) => (S.srs[w] ? S.srs[w].lvl : 0);
    box.innerHTML = `<div class="card"><input type="text" id="f" placeholder="Ara…" style="width:100%;margin-bottom:10px"><div class="scroll"><table class="data stack"><thead><tr><th>Kelime</th><th>Anlam</th><th>Konu</th><th>Seviye</th><th></th></tr></thead><tbody id="tb"></tbody></table></div></div>`;
    const draw = (q = "") => { $("#tb").innerHTML = deck().filter((v) => (v.w + v.tr).toLowerCase().includes(q.toLowerCase())).map((v) => `<tr><td><b>${esc(v.w)}</b></td><td>${esc(v.tr)}</td><td>${esc(v.topic || "")}</td><td>${"●".repeat(lv(v.w))}${"○".repeat(5 - lv(v.w))}</td><td><button class="btn sm" data-s="${esc(v.w)}">Dinle</button></td></tr>`).join(""); $$("[data-s]", box).forEach((b) => (b.onclick = () => speak(b.dataset.s))); };
    $("#f").oninput = (e) => draw(e.target.value); draw();
  }
  function adder() {
    box.innerHTML = `<div class="card"><h3>Kendi kelimeni ekle</h3><p class="lbl">Kelimeyi yaz; anlamını, IPA'sını ve örnek cümlesini Claude doldursun.</p>
      <div class="row"><input type="text" id="nw" placeholder="ör. resilient" style="flex:1"><button class="btn p" id="nwb">Ekle</button></div><div id="nwr"></div></div>
      <div class="card"><h3>Konudan kelime seti üret</h3><p class="lbl">Seviyene (${esc(S.level || "B1")}) uygun 10 yeni IELTS kelimesi.</p>
      <div class="row"><select id="tp">${COURSE.map((c) => `<option>${esc(c.t)}</option>`).join("")}<option>Task 1: describing graphs</option><option>Academic collocations</option><option>Phrasal verbs for Speaking</option><option>Idioms for Speaking (natural)</option></select><button class="btn p" id="gen">Üret</button></div><div id="gr2"></div></div>`;
    $("#nwb").onclick = async () => {
      const w = $("#nw").value.trim(); if (!w) return;
      $("#nwr").innerHTML = `<p><span class="spin"></span></p>`;
      try { const r = await askJSON(`Dictionary entry for "${w}" for a Turkish IELTS learner. JSON {"w":"","ipa":"British IPA","tr":"Turkish meaning","ex":"natural academic example"}`, "quick"); addWord({ ...r, topic: "Eklenen" }); $("#nwr").innerHTML = `<p><b>${esc(r.w)}</b> ${esc(r.ipa)} — ${esc(r.tr)}<br><i>${esc(r.ex)}</i></p>`; $("#nw").value = ""; }
      catch (e) { $("#nwr").innerHTML = failBox(e); }
    };
    $("#gen").onclick = async () => {
      const tp = $("#tp").value; $("#gr2").innerHTML = `<p><span class="spin"></span> Üretiliyor…</p>`;
      try {
        const r = await askJSON(`10 useful IELTS words or collocations on "${tp}" for a Turkish learner at CEFR ${S.level || "B1"} (slightly above level). Avoid these: ${deck().map((v) => v.w).join(", ")}. JSON {"words":[{"w":"","ipa":"","tr":"","ex":""}]}`);
        $("#gr2").innerHTML = `<div class="scroll"><table class="data stack"><thead><tr><th>Kelime</th><th>Anlam</th><th>Örnek</th></tr></thead><tbody>${r.words.map((v) => `<tr><td><b>${esc(v.w)}</b><br><span class="lbl">${esc(v.ipa)}</span></td><td>${esc(v.tr)}</td><td><i>${esc(v.ex)}</i></td></tr>`).join("")}</tbody></table></div><button class="btn p" id="ad">10 kelimeyi desteye ekle</button>`;
        $("#ad").onclick = () => { r.words.forEach((v) => { if (!deck().some((x) => x.w.toLowerCase() === v.w.toLowerCase())) S.custom.push({ ...v, topic: tp }); }); save(); toast("Kelimeler eklendi. Kartlar sekmesinde seni bekliyorlar."); };
      } catch (e) { $("#gr2").innerHTML = failBox(e); }
    };
  }
};

// ---------- Telaffuz ----------
V.telaffuz = (el) => {
  el.innerHTML = `${head("Telaffuz", "Dinle, tekrar et, puanını gör. Kırmızı kelimeler anlaşılmadı; tıklayıp tek başına dinleyebilirsin.")}${micOK() ? "" : `<div class="warn">${micWhy() || "Bu ekranda Claude'un ses tanıması açık değil. Konuşmak için Chrome/Edge'de ya da güncel Claude uygulamasında aç."}</div>`}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el);
  tabs($("#t", el), [["c", "Cümleler"], ["m", "Minimal çiftler"], ["s", "Ses odaklı"], ["f", "Kendi cümlen"]], "c", (k) => ({ c: () => drill(PRON, 0), m: pairs, s: focus, f: free })[k]());
  drill(PRON, Math.floor(Math.random() * PRON.length));

  function drill(list, i) {
    const p = list[i];
    box.innerHTML = `<div class="card sheet"><div class="lbl">Cümle ${i + 1} / ${list.length}</div><div class="sent" id="tg">${esc(p.s)}</div>
      ${p.tip ? `<div class="fb"><b>İpucu:</b> ${esc(p.tip)}</div>` : ""}
      <div class="row" style="margin-top:14px"><button class="btn" id="h1">Dinle</button><button class="btn" id="h2">Yavaş dinle</button><button class="btn p" id="rc">Şimdi sen söyle</button></div>
      <div class="tx" id="tx" style="margin-top:14px"><i>Söylediklerin burada görünecek…</i></div><div id="rs"></div><div id="ai"></div>
      <div class="row" style="margin-top:14px"><button class="btn" id="pv">← Önceki</button><button class="btn" id="nx">Sonraki →</button></div></div>`;
    $("#h1").onclick = () => speak(p.s); $("#h2").onclick = () => speak(p.s, { rate: 0.7 });
    $("#pv").onclick = () => { leave(); drill(list, (i - 1 + list.length) % list.length); };
    $("#nx").onclick = () => { leave(); drill(list, (i + 1) % list.length); };
    recButton($("#rc"), { onUpdate: liveTx($("#tx")), onStop: (t) => {
      if (!t) { $("#rs").innerHTML = `<div class="fb">Ses algılanamadı. Mikrofona yakın, net ve normal hızda konuş.</div>`; return; }
      const a = align(p.s, t); $("#tg").innerHTML = a.html;
      $$("#tg span").forEach((s) => (s.onclick = () => speak(s.dataset.w, { rate: 0.7 })));
      $("#rs").innerHTML = `<div class="fb"><h4>Puan: ${a.score}/100</h4>${a.missed.length ? `Anlaşılmayan: <b>${a.missed.map(esc).join(", ")}</b>. Tıklayıp dinle ve tekrar dene.` : "Tüm kelimeler anlaşıldı. Şimdi aynı cümleyi daha doğal bir tonlamayla söyle."}
        ${a.missed.length ? `<div style="margin-top:8px"><button class="btn sm b" id="why">Claude'a sor: nasıl düzeltirim?</button></div>` : ""}</div>`;
      if (a.missed.length) $("#why").onclick = () => aiStream($("#ai"), `Hedef cümle: "${p.s}". Konuşma tanıma şunu duydu: "${t}". Anlaşılmayan kelimeler: ${a.missed.join(", ")}.
Türk bir öğrencinin bu kelimeleri neden yanlış söylemiş olabileceğini açıkla. Her kelime için: İngiliz IPA, vurgulu hece, ağız/dil pozisyonu (Türkçe), Türkçedeki benzer bir sesle karşılaştırma ve kısa bir alıştırma önerisi ver.`, "Telaffuz koçu");
      addXP(a.score >= 80 ? 8 : 4, "telaffuz", a.score);
    } });
  }
  function pairs() {
    box.innerHTML = `<div class="card"><p class="lbl">Türk öğrencilerin en çok karıştırdığı ses çiftleri. İkisini de dinle, sonra rastgele söyleneni tahmin et ya da kendin söyle.</p>
      ${MINIMAL.map(([a, b], k) => `<div class="row sp q"><div class="row"><button class="btn" data-w="${a}">${a}</button><button class="btn" data-w="${b}">${b}</button></div><div class="row"><button class="btn sm" data-g="${k}">Hangisi?</button><button class="btn sm p" data-r="${k}">Söyle</button><span data-o="${k}"></span></div></div>`).join("")}</div>`;
    $$("[data-w]", box).forEach((b) => (b.onclick = () => speak(b.dataset.w, { rate: 0.8 })));
    $$("[data-g]", box).forEach((b) => (b.onclick = () => {
      const pr = MINIMAL[b.dataset.g], w = rand(pr), o = $(`[data-o="${b.dataset.g}"]`, box);
      speak(w, { rate: 0.85 });
      o.innerHTML = pr.map((x) => `<button class="btn sm" data-pick="${x}">${x}</button>`).join(" ");
      $$("[data-pick]", o).forEach((p) => (p.onclick = () => { o.innerHTML = p.dataset.pick === w ? `<span class="ok">Doğru: ${w}</span>` : `<span class="bad">Söylenen: ${w}</span>`; addXP(1); }));
    }));
    $$("[data-r]", box).forEach((b) => {
      const pr = MINIMAL[b.dataset.r], o = $(`[data-o="${b.dataset.r}"]`, box), target = rand(pr);
      b.textContent = `“${target}” de`;
      recButton(b, { onStop: (t) => { const g = words(t); o.innerHTML = g.includes(target) ? `<span class="ok">✓ ${target}</span>` : `<span class="bad">Duyulan: ${esc(t || "…")}</span>`; } });
    });
  }
  function focus() {
    box.innerHTML = `<div class="card"><p class="lbl">Türklerin en çok zorlandığı 9 ses konusu. Birini seç: açıklama + 5 alıştırma cümlesi.</p><div class="chips">${SOUND_FOCUS.map((s, k) => `<button class="btn sm" data-f="${k}">${esc(s)}</button>`).join("")}</div><div id="fz"></div></div>`;
    $$("[data-f]", box).forEach((b) => (b.onclick = () => {
      const r = SOUND_SETS[b.dataset.f];
      $("#fz").innerHTML = `<div class="fb ai pre">${esc(r.explain_tr)}</div><button class="btn p" id="st" style="margin-top:12px">Alıştırmaya başla</button>`;
      $("#st").onclick = () => drill(r.s, 0);
    }));
  }
  function free() {
    box.innerHTML = `<div class="card"><p class="lbl">Çalışmak istediğin herhangi bir cümleyi yaz (ör. Speaking cevabından bir cümle).</p><div class="row"><input type="text" id="fs" style="flex:1" placeholder="I have been living in Istanbul for ten years."><button class="btn p" id="fg">Çalış</button></div></div>`;
    $("#fg").onclick = () => { const s = $("#fs").value.trim(); if (s) drill([{ s, tip: "" }], 0); };
  }
};

// ---------- Gramer ----------
V.gramer = (el) => {
  el.innerHTML = `${head("Gramer", "IELTS'te band 6'dan 7'ye geçiren yapılar. 18 konu hazır: Türkçe anlatım, tablo, örnekler, Türklerin sık yaptığı hatalar ve alıştırma.")}<div class="card"><div class="chips">${GRAMMAR.map((g, k) => `<button class="btn sm" data-g="${k}">${esc(g)}</button>`).join("")}</div></div><div id="gz"></div>`;
  $$("[data-g]", el).forEach((b) => (b.onclick = () => topic(+b.dataset.g)));
  const wg = weakGrammar();
  wg.forEach((k) => { const b = $(`[data-g="${k}"]`, el); if (b) { b.classList.add("p"); b.title = "Koç önerisi"; } });
  if (wg.length) $(".card", el).insertAdjacentHTML("afterbegin", `<p class="lbl" style="margin-top:0">Kırmızı konular koçun önerisi: seviye testinde veya alıştırmalarda zorlandığın yerler.</p>`);
  function topic(k) {
    const g = GRAMMAR[k], L = GRAMMAR_L[k], z = $("#gz");
    let ok = 0, n = 0;
    z.innerHTML = `<div class="card sheet"><h3>${esc(g)}</h3><p class="pre">${esc(L.explain_tr)}</p>
      ${L.table && L.table.length ? `<div class="scroll"><table class="data stack"><thead><tr>${L.table[0].map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${L.table.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
      ${(L.examples || []).map((x) => `<p style="margin:6px 0"><b>${esc(x.en)}</b> <button class="btn sm" data-say="${esc(x.en)}">Dinle</button><br><span class="muted">${esc(x.tr)}</span></p>`).join("")}
      <div class="fb"><h4>Sık yapılan hatalar</h4><ul>${(L.mistakes_tr || []).map((m) => `<li>${esc(m)}</li>`).join("")}</ul></div>
      <div class="fb ai"><h4>IELTS ipucu</h4>${esc(L.ielts_tip_tr)}</div></div>
      <div class="card"><h3>Alıştırma</h3>${L.exercises.map((x, k) => `<div class="q" data-q="${k}"><b>${k + 1}.</b> ${esc(x.q)}<div class="row" style="margin-top:6px">${x.o.map((o, j) => `<button class="btn sm" data-o="${j}">${esc(o)}</button>`).join("")}</div><div class="fbk"></div></div>`).join("")}
      <div class="row" style="margin-top:10px"><b id="sc"></b></div></div>`;
    $$("[data-say]", z).forEach((b) => (b.onclick = () => speak(b.dataset.say)));
    $$("[data-q]", z).forEach((d) => $$("[data-o]", d).forEach((b) => (b.onclick = () => {
      const x = L.exercises[d.dataset.q], r = +b.dataset.o === +x.a; n++; if (r) ok++; else { addMistake("Gramer", x.q, x.o[x.a], x.why_tr); S.gErr = S.gErr || {}; S.gErr[k] = (S.gErr[k] || 0) + 1; }
      $$("[data-o]", d).forEach((y) => { y.disabled = true; if (+y.dataset.o === +x.a) y.style.borderColor = "var(--ok)"; });
      if (!r) b.style.borderColor = "var(--bad)";
      $(".fbk", d).innerHTML = `<p class="${r ? "ok" : "bad"}" style="margin:6px 0 0">${r ? "Doğru." : "Yanlış."} <span class="muted">${esc(x.why_tr)}</span></p>`;
      $("#sc").textContent = `${ok}/${n}`;
      if (n === L.exercises.length) addXP(15, "gramer", Math.round((ok / n) * 100));
    })));
    z.scrollIntoView({ behavior: "smooth" });
  }
  if (nextGrammar != null) { const k = nextGrammar; nextGrammar = null; topic(k); }
};

// ---------- Speaking ----------
V.speaking = (el) => {
  el.innerHTML = `${head("Speaking", "Sınav görevlisi soruyu sesli sorar, sen cevaplarsın. Cevabın yazıya dökülür, analiz edilir; Claude band puanı ve örnek cevap verir.")}${micOK() ? "" : `<div class="warn">${micWhy() || "Bu ekranda Claude'un ses tanıması açık değil. Konuşmak için Chrome/Edge'de ya da güncel Claude uygulamasında aç."}</div>`}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el);
  tabs($("#t", el), [["p1", "Part 1"], ["p2", "Part 2 · Cue card"], ["p3", "Part 3"], ["mock", "Tam deneme sınavı"], ["iv", "Claude ile mülakat"]], "p1", (k) => (k === "mock" ? mock() : k === "iv" ? (nextChatAI = true, go("sohbet")) : single(k)));
  const PN = { p1: "Part 1", p2: "Part 2", p3: "Part 3" };
  const GUIDE = { p1: "Hedef 20–30 sn: cevap + neden + kısa örnek.", p2: "1 dk hazırlık, sonra 2 dk kesintisiz konuş. Tüm maddelere değin.", p3: "Hedef 40–60 sn: görüş, gerekçe, örnek, karşı görüş." };
  single("p1");

  function single(part, qGiven) {
    const q = qGiven || rand(SPEAKING[part]), qt = part === "p2" ? q.t : q;
    box.innerHTML = `<div class="card sheet"><div class="row sp"><span class="pill r">${PN[part]}</span><span class="timer" id="tm">00:00</span></div>
      <div class="sent"><b>${esc(qt)}</b></div>
      ${part === "p2" ? `<div>You should say:<ul>${q.b.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div><textarea id="nt" style="min-height:90px;font:15px Inter,sans-serif" placeholder="Hazırlık notların…"></textarea>` : ""}
      <p class="lbl">${GUIDE[part]}</p>
      <div class="row"><button class="btn" id="ak">Soruyu dinle</button>${part === "p2" ? `<button class="btn" id="pp">1 dk hazırlık</button>` : ""}<button class="btn p" id="rc">Cevapla</button><button class="btn" id="nq">Başka soru</button><button class="btn" id="aq">Claude'dan yeni soru</button></div>
      <div class="tx" id="tx" style="margin-top:14px" contenteditable="true"><i>Konuşman burada yazıya dökülecek (istersen buraya yazabilirsin)…</i></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="ev">Bu metni değerlendir</button></div>
      <div id="rs"></div><div id="ai"></div></div>`;
    $("#ak").onclick = () => speak(part === "p2" ? "I'd like you to talk about the following topic. " + qt + " You should say: " + q.b.join(", ") : qt);
    $("#nq").onclick = () => { leave(); single(part); };
    $("#aq").onclick = async () => {
      $("#aq").innerHTML = `<span class="spin"></span>`;
      try {
        const r = await askJSON(part === "p2" ? `A fresh, original IELTS Speaking Part 2 cue card. JSON {"t":"Describe ...","b":["...","...","...","and explain ..."]}` : `One fresh, original IELTS Speaking ${PN[part]} question, typical of the real exam. JSON {"q":""}`, "quick");
        leave(); single(part, part === "p2" ? r : r.q);
      } catch (e) { toast("Soru üretilemedi."); $("#aq").textContent = "Claude'dan yeni soru"; }
    };
    let tm = null;
    $("#tx").onfocus = () => { if ($("#tx i")) $("#tx").textContent = ""; };
    recButton($("#rc"), { long: true,
      onStart: () => { tm && tm.stop(); tm = part === "p2" ? timer($("#tm"), 120, () => { toast("2 dakika doldu."); stopRec(); }) : timer($("#tm"), 0, null, true); },
      onUpdate: liveTx($("#tx")),
      onStop: (t, secs) => { tm && tm.stop(); result(part, qt, t, secs); } });
    if (part === "p2") $("#pp").onclick = () => { $("#pp").disabled = true; tm = timer($("#tm"), 60, () => { toast("Hazırlık bitti — “Cevapla”ya bas ve konuşmaya başla."); speak("Alright. Remember you have one to two minutes for this. Please start speaking now."); }); };
    $("#ev").onclick = () => { const t = $("#tx").innerText.trim(); if (t && !$("#tx i")) result(part, qt, t, Math.max(20, words(t).length / 2.2)); };
    setTimeout(() => $("#ak") && $("#ak").click(), 50);
  }

  function result(part, q, t, secs) {
    if (!t) { $("#rs").innerHTML = `<div class="fb">Konuşma algılanmadı. Mikrofon iznini kontrol et ve tekrar dene.</div>`; return; }
    const a = analyse(t), wpm = Math.round(a.count / Math.max(secs / 60, 0.1));
    const tgt = { p1: 25, p2: 180, p3: 70 }[part], tips = [];
    if (a.count < tgt) tips.push(`Cevap kısa (${a.count} kelime). Bu bölümde ~${tgt}+ kelime hedefle: neden, örnek, kişisel deneyim ekle.`);
    if (wpm < 100) tips.push(`Hızın ${wpm} kelime/dk. Doğal akış için 120–160 arası hedefle; duraklamaları “Well, let me think…” gibi ifadelerle doldur.`);
    if (wpm > 190) tips.push(`Çok hızlısın (${wpm} k/dk). Biraz yavaşla; anlaşılırlık artar.`);
    if (a.linkers.length < 2) tips.push("Bağlaç az. Dene: however, for instance, on the other hand, that's why.");
    if (a.fillers.length) tips.push("Dolgu kelimeleri: " + a.fillers.map(([f, n]) => `“${f}” ×${n}`).join(", "));
    if (a.rep.length) tips.push("Çok tekrar edilen: " + a.rep.map(([w, n]) => `${w} ×${n}`).join(", ") + " — eş anlamlı kullan.");
    if (!tips.length) tips.push("Uzunluk, hız ve bağlaçlar iyi. Şimdi daha ileri kelime ve deyimler eklemeyi dene.");
    const sc = Math.round(Math.min(100, 40 + Math.min(25, (a.count / tgt) * 25) + (wpm >= 100 && wpm <= 190 ? 15 : 5) + Math.min(10, a.linkers.length * 3) + Math.min(10, a.vocab.length * 4)));
    addXP(15, "speaking", sc);
    $("#rs").innerHTML = `<div class="fb"><h4>Otomatik analiz</h4><div class="row" style="gap:22px"><span><b>${a.count}</b> kelime</span><span><b>${Math.round(secs)}</b> sn</span><span><b>${wpm}</b> k/dk</span><span>çeşitlilik <b>%${a.div}</b></span><span>bağlaç <b>${a.linkers.length}</b></span></div>
      ${a.vocab.length ? `<p>Kullandığın IELTS kelimeleri: ${a.vocab.map((w) => `<span class="chip on">${esc(w)}</span>`).join(" ")}</p>` : ""}<ul>${tips.map((x) => `<li>${x}</li>`).join("")}</ul>
      <button class="btn b" id="ab">Claude'dan band puanı ve örnek cevap al</button></div>`;
    $("#ab").onclick = () => aiStream($("#ai"), `IELTS Speaking ${PN[part]} sorusu: "${q}"
Öğrencinin hedefi band ${S.target}, seviyesi ${S.level || "bilinmiyor"}.
Cevabı (konuşma tanımayla yazıya döküldü; noktalama/bazı kelimeler hatalı olabilir; ${Math.round(secs)} sn, ${wpm} kelime/dk):
"""${t}"""
1) Tahmini band: Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy ve genel (telaffuz metinden ölçülemez, not et).
2) Gramer/kelime hataları: yanlış → doğru (kısa açıklama).
3) Band ${S.target} için kullanabileceği 5 kelime/kalıp (örnek cümleyle).
4) Son olarak "MODEL:" satırıyla başlayıp aynı soruya Band 8 örnek cevap ver (İngilizce, ${part === "p2" ? "~250" : "~80"} kelime); bundan sonra başka bir şey yazma.`).then((r) => {
      const k = r ? r.lastIndexOf("MODEL:") : -1;
      if (k < 0) return;
      const fb = $("#ai .fb"); const b = document.createElement("button");
      b.className = "btn sm"; b.style.marginTop = "8px"; b.textContent = "Örnek cevabı dinle";
      b.onclick = () => speak(r.slice(k + 6).trim()); fb.appendChild(b);
    });
  }

  function mock() {
    const seq = [["p1", rand(SPEAKING.p1)], ["p1", rand(SPEAKING.p1)], ["p1", rand(SPEAKING.p1)], ["p2", rand(SPEAKING.p2)], ["p3", rand(SPEAKING.p3)], ["p3", rand(SPEAKING.p3)]];
    const ans = []; let i = 0, tm = null;
    box.innerHTML = `<div class="card sheet"><h3>Tam Speaking deneme sınavı</h3><p>Part 1'de 3 soru, Part 2'de bir cue card, Part 3'te 2 soru. Sınavdaki gibi art arda ilerle; sonunda Claude sana genel band puanını verecek. Süre: ~12 dakika.</p><button class="btn p" id="go">Sınava başla</button></div>`;
    $("#go").onclick = () => step();
    function step() {
      if (i >= seq.length) return end();
      const [p, q] = seq[i], qt = p === "p2" ? q.t : q;
      box.innerHTML = `<div class="card sheet"><div class="row sp"><span class="pill r">${PN[p]} · soru ${i + 1}/${seq.length}</span><span class="timer" id="tm">00:00</span></div><div class="sent"><b>${esc(qt)}</b></div>
        ${p === "p2" ? `<ul>${q.b.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="lbl">1 dakika hazırlan, sonra “Cevapla”ya bas (2 dk).</p>` : ""}
        <div class="row"><button class="btn" id="ak">Tekrar dinle</button><button class="btn p" id="rc">Cevapla</button></div><div class="tx" id="tx" style="margin-top:12px"></div></div>`;
      const intro = i === 0 ? "Good morning. This is the speaking test. Let's begin with some questions about you. " : i === 3 ? "Now I'm going to give you a topic and I'd like you to talk about it for one to two minutes. " : i === 4 ? "We've been talking about that topic. Now let's discuss some more general questions. " : "";
      speak(intro + qt);
      $("#ak").onclick = () => speak(qt);
      if (p === "p2") tm = timer($("#tm"), 60, () => speak("Please start speaking now."));
      recButton($("#rc"), { long: true,
        onStart: () => { tm && tm.stop(); tm = p === "p2" ? timer($("#tm"), 120, stopRec) : timer($("#tm"), 0, null, true); },
        onUpdate: liveTx($("#tx")),
        onStop: (t, s) => { tm && tm.stop(); ans.push({ p: PN[p], q: qt, t: t || "(cevap yok)", s: Math.round(s) }); i++; leave(); step(); } });
    }
    function end() {
      box.innerHTML = `<div class="card sheet"><h3>Sınav bitti</h3>${ans.map((a) => `<p><b>${a.p}: ${esc(a.q)}</b> <span class="lbl">(${a.s} sn)</span><br>${esc(a.t)}</p>`).join("")}<div id="ai"></div></div>`;
      addXP(60, "speaking", 75);
      aiStream($("#ai"), `Tam bir IELTS Speaking deneme sınavını değerlendir. Öğrencinin hedefi band ${S.target}.
${ans.map((a) => `${a.p} — Soru: ${a.q}\nCevap (${a.s} sn, konuşma tanımadan): ${a.t}`).join("\n\n")}
Ver: 1) Kriterlere göre band (Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy) ve genel tahmin; 2) en güçlü 3 yön; 3) en önemli 5 hata (yanlış → doğru); 4) hedef banda ulaşmak için 2 haftalık odaklı çalışma önerisi; 5) Part 2 için Band 8 örnek açılış (3-4 cümle).`, "Sınav görevlisi raporu");
    }
  }
};

// ---------- Writing ----------
V.writing = (el) => {
  let list = WRITING.slice();
  if (S.pendingWrite) { list.unshift(S.pendingWrite); S.pendingWrite = null; save(); }
  el.innerHTML = `${head("Writing", "Sınav koşulları: süre tut, minimum kelimeyi geç, sonra değerlendir. Taslağın otomatik saklanır.")}
    <div class="card"><div class="row"><select id="sel" style="flex:1">${list.map((x, k) => `<option value="${k}">Task ${x.task} · ${esc(x.p.slice(0, 80))}…</option>`).join("")}</select><button class="btn" id="n1">Yeni Task 1</button><button class="btn" id="n2">Yeni Task 2</button></div>
    <details style="margin-top:12px"><summary>Kendi sorunu ekle (ör. kitaptan)</summary><div class="row" style="margin-top:10px"><select id="ot"><option value="2">Task 2</option><option value="1">Task 1</option></select><input type="text" id="op" style="flex:1" placeholder="Soruyu buraya yapıştır (Task 1 grafiğini kısaca tarif edebilirsin)"><button class="btn p" id="oa">Ekle</button></div></details></div><div id="b"></div>`;
  $("#oa").onclick = () => { const p = $("#op").value.trim(), t = +$("#ot").value; if (!p) return; list.unshift({ task: t, min: t === 1 ? 150 : 250, time: t === 1 ? 20 : 40, p }); fill(); $("#sel").value = 0; $("#op").value = ""; leave(); show(list[0]); };
  const fill = () => { $("#sel").innerHTML = list.map((x, k) => `<option value="${k}">Task ${x.task} · ${esc(x.p.slice(0, 80))}…</option>`).join(""); };
  $("#sel").onchange = (e) => { leave(); show(list[e.target.value]); };
  const gen = async (task, btn) => {
    btn.innerHTML = `<span class="spin"></span>`;
    try {
      const r = await askJSON(task === 1 ? `An original IELTS Academic Writing Task 1 with a data table (fictional but realistic). JSON {"p":"The table below shows ... Summarise the information by selecting and reporting the main features, and make comparisons where relevant.","table":[["header","..."],["row","..."]] (header + 3-5 rows, 3-5 columns)}` : `An original IELTS Writing Task 2 prompt (vary types: opinion, discuss both views, problem-solution, advantages-disadvantages, two-part). JSON {"p":""}`, "quick");
      list.unshift({ task, min: task === 1 ? 150 : 250, time: task === 1 ? 20 : 40, p: r.p, table: r.table }); fill(); $("#sel").value = 0; leave(); show(list[0]);
    } catch (e) { toast("Konu üretilemedi."); }
    btn.textContent = `Yeni Task ${task}`;
  };
  $("#n1").onclick = (e) => gen(1, e.target); $("#n2").onclick = (e) => gen(2, e.target);
  const box = $("#b", el);
  function show(w) {
    const dk = "ik-d-" + w.p.slice(0, 40);
    box.innerHTML = `<div class="card sheet"><div class="row sp"><span class="pill r">Task ${w.task} · en az ${w.min} kelime · ${w.time} dk</span><span class="timer" id="tm">${fmt(w.time * 60)}</span></div>
      <p style="font-size:17px"><b>${esc(w.p)}</b></p>
      ${w.table ? `<div class="scroll"><table class="data"><thead><tr>${w.table[0].map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${w.table.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
      <div class="row" style="margin-bottom:10px"><button class="btn" id="st">Süreyi başlat</button><button class="btn" id="pl">Plan yardımı</button><span class="lbl" id="wc"></span></div>
      <div id="plz"></div>
      <textarea id="ta" spellcheck="false" placeholder="Yazmaya başla… (yazım denetimi kapalı, sınavdaki gibi)"></textarea>
      <div class="row" style="margin-top:10px"><button class="btn" id="ev">Yapı kontrolü</button><button class="btn b" id="ai">Claude ile band değerlendirmesi</button><button class="btn" id="md">Band 8 örnek cevap</button></div>
      <div id="rs"></div><div id="aiz"></div></div>`;
    const ta = $("#ta"); ta.value = lsGet(dk) || "";
    const upd = () => { const n = words(ta.value).length; $("#wc").innerHTML = `<b class="${n >= w.min ? "ok" : ""}">${n}</b> / ${w.min} kelime`; lsSet(dk, ta.value); };
    ta.oninput = upd; upd();
    $("#st").onclick = () => { $("#st").disabled = true; timer($("#tm"), w.time * 60, () => toast("Süre doldu! Sınavda burada kalemi bırakırdın.", 5000)); ta.focus(); };
    const Q = `IELTS Academic Writing Task ${w.task}. Soru: "${w.p}"${w.table ? "\nTablo: " + w.table.map((r) => r.join(" | ")).join(" / ") : ""}`;
    $("#pl").onclick = () => aiStream($("#plz"), `${Q}\nÖğrenci yazmadan önce plan istiyor (hedef band ${S.target}). Cevabı yazma; bunun yerine: soru tipi, ${w.task === 1 ? "overview'da söylenecek 2 ana özellik, paragrafların nasıl gruplanacağı" : "net bir pozisyon önerisi, paragraf planı (her paragrafın ana fikri + örnek fikri)"}, ve kullanılabilecek 8 kelime/kalıp ver.`, "Plan");
    $("#ev").onclick = () => {
      const a = analyse(ta.value);
      if (a.count < 30) { $("#rs").innerHTML = `<div class="fb">Değerlendirme için biraz daha yaz.</div>`; return; }
      const C = [
        [a.count >= w.min, `Kelime sayısı: ${a.count} (min ${w.min})`],
        [a.paras >= (w.task === 2 ? 4 : 3), `Paragraf: ${a.paras} (önerilen ${w.task === 2 ? "giriş + 2-3 gelişme + sonuç" : "giriş + overview + 2 detay"})`],
        [a.linkers.length >= 5, `Bağlaç çeşitliliği: ${a.linkers.length} (${a.linkers.slice(0, 8).join(", ") || "yok"})`],
        [a.avg >= 14 && a.avg <= 28, `Ortalama cümle uzunluğu: ${a.avg} kelime (ideal 15–25)`],
        [a.div >= 45, `Kelime çeşitliliği: %${a.div}`],
        [a.contr === 0, `Kısaltmalar: ${a.contr}${a.contr ? " — akademik yazıda açık yaz (do not, it is)" : ""}`],
        [!a.rep.length, a.rep.length ? "Fazla tekrar: " + a.rep.map(([x, n]) => `${x} ×${n}`).join(", ") : "Aşırı tekrar yok"],
        w.task === 1 ? [/overall|in general|it is clear/i.test(ta.value), "Overview cümlesi (Overall, …)"] : [/in conclusion|to conclude|to sum up/i.test(ta.value), "Sonuç paragrafı (In conclusion, …)"],
      ];
      const sc = Math.round((C.filter((c) => c[0]).length / C.length) * 100); addXP(25, "writing", sc);
      $("#rs").innerHTML = `<div class="fb"><h4>Yapı kontrolü: ${sc}/100</h4><ul style="list-style:none;padding:0">${C.map(([o, t]) => `<li>${o ? "✓" : "✗"} ${esc(t)}</li>`).join("")}</ul><p class="lbl">Gramer ve içerik için Claude değerlendirmesini kullan.</p></div>`;
    };
    $("#ai").onclick = () => {
      if (words(ta.value).length < 30) { toast("Önce biraz yaz."); return; }
      aiStream($("#aiz"), `${Q}\nÖğrencinin hedefi band ${S.target}. Metni:\n"""${ta.value}"""\n
1) Resmi kriterlere göre band: ${w.task === 1 ? "Task Achievement" : "Task Response"}, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy + genel. Her biri için 1-2 cümle gerekçe.
2) En önemli 8 dil hatası: alıntı → düzeltme → kısa açıklama.
3) 5 basit ifadeyi akademikleştir (basit → gelişmiş).
4) Bandı 1 puan artıracak 3 somut adım.
5) Giriş paragrafının Band 8 versiyonu.`).then(() => addXP(20, "writing", 70));
    };
    $("#md").onclick = () => aiStream($("#aiz"), `${Q}\nBu soruya Band 8-9 seviyesinde örnek bir cevap yaz (İngilizce, ${w.task === 1 ? "~170" : "~280"} kelime). Ardından Türkçe olarak, cevabı yüksek band yapan 5 özelliği madde madde açıkla.`, "Örnek cevap");
  }
  show(list[0]);
};

// ---------- Reading ----------
V.reading = (el) => {
  const built = READING.map((r) => ({ title: r.title, paras: r.text.split(/\n\n/), qs: r.q.map((q) => q.type === "tfng" ? { type: "tfng", q: q.q, a: q.a } : { type: "mc", q: q.q, o: q.o, a: q.a }) })).concat(READING2);
  el.innerHTML = `${head("Reading", "Gerçek sınavdaki soru tipleri: True/False/Not Given, çoktan seçmeli, boşluk doldurma, başlık eşleştirme. Bilmediğin kelimeye çift tıkla.")}
    <div class="card"><div class="row"><select id="sel" style="flex:1">${built.map((r, k) => `<option value="${k}">${esc(r.title)}</option>`).join("")}</select><select id="tp"><option value="">Konu: rastgele</option>${COURSE.map((c) => `<option>${esc(c.t)}</option>`).join("")}</select><button class="btn" id="gn">Claude ile ek metin (isteğe bağlı)</button></div></div><div id="b"></div>`;
  const box = $("#b", el);
  $("#sel").onchange = (e) => { leave(); show(built[e.target.value]); };
  $("#gn").onclick = async () => {
    const tp = $("#tp").value || rand(COURSE).t;
    leave(); box.innerHTML = loading("Akademik metin ve 12 soru hazırlanıyor… (30-60 sn)");
    try {
      const r = await askJSON(`Write an ORIGINAL IELTS Academic Reading passage and questions on the topic "${tp}", difficulty for target band ${S.target}.
JSON {"title":"","paras":["A ...","B ...",...] (6 paragraphs, each starting with its letter, total 650-800 words, academic style with facts, opinions and some distractors),
"qs":[ 4 of {"type":"tfng","q":"statement","a":"TRUE|FALSE|NOT GIVEN","ex_tr":"Turkish explanation citing the paragraph"},
 3 of {"type":"mc","q":"","o":["","","",""],"a":0,"ex_tr":""},
 3 of {"type":"gap","q":"summary sentence with ___ (NO MORE THAN TWO WORDS from the passage)","a":["accepted answer","variant"],"ex_tr":""},
 2 of {"type":"heading","q":"Choose the best heading for paragraph X","o":["","","",""],"a":0,"ex_tr":""} ]}`, "complex");
      built.unshift(r); $("#sel").innerHTML = built.map((x, k) => `<option value="${k}">${esc(x.title)}</option>`).join(""); show(r);
    } catch (e) { box.innerHTML = failBox(e); }
  };
  function show(r) {
    box.innerHTML = `<div class="tabs mtabs" id="rtab"><button data-v="p" class="on">Metin</button><button data-v="q">Sorular (${r.qs.length})</button></div>
      <div class="two" id="rtwo"><div class="card"><div class="row sp"><h3 style="margin:0">${esc(r.title)}</h3><span class="timer" id="tm"></span></div>
        <div class="row" style="margin:10px 0"><button class="btn sm" id="ra">Sesli oku</button><button class="btn sm" id="rx">Durdur</button></div>
        <div class="passage" id="ps">${r.paras.map(esc).join("\n\n")}</div></div>
      <div class="card sheet"><h3>Sorular</h3><p class="lbl">TRUE: metin söylüyor · FALSE: metin tersini söylüyor · NOT GIVEN: metinde bilgi yok</p>
        ${r.qs.map((q, k) => `<div class="q" data-k="${k}"><b>${k + 1}.</b> ${esc(q.q)}${q.type === "gap" ? `<div><input type="text" data-in style="width:100%;margin-top:6px" autocomplete="off"></div>` : `<div>${(q.type === "tfng" ? ["TRUE", "FALSE", "NOT GIVEN"] : q.o).map((o, j) => `<label><input type="radio" name="q${k}" value="${q.type === "tfng" ? esc(o) : j}"> ${esc(o)}</label>`).join("")}</div>`}<div class="fbk"></div></div>`).join("")}
        <button class="btn p" id="ck" style="margin-top:10px">Kontrol et</button><div id="rs"></div></div></div>`;
    timer($("#tm"), 0, null, true);
    $("#ra").onclick = () => speak(r.paras.join(" ")); $("#rx").onclick = stopSpeak;
    lookup($("#ps"));
    $$("#rtab button").forEach((b) => (b.onclick = () => { $$("#rtab button").forEach((x) => x.classList.toggle("on", x === b)); $("#rtwo").classList.toggle("showq", b.dataset.v === "q"); window.scrollTo({ top: 0 }); }));
    $("#ck").onclick = () => {
      let c = 0;
      r.qs.forEach((q, k) => {
        const d = $(`.q[data-k="${k}"]`, box); let ok;
        if (q.type === "gap") { const v = $("[data-in]", d).value.trim().toLowerCase(); ok = (Array.isArray(q.a) ? q.a : [q.a]).some((a) => String(a).toLowerCase() === v); }
        else { const v = ($(`input[name=q${k}]:checked`, d) || {}).value; ok = String(v) === String(q.a); }
        if (ok) c++;
        const right = q.type === "gap" ? (Array.isArray(q.a) ? q.a[0] : q.a) : q.type === "tfng" ? q.a : q.o[q.a];
        if (!ok) addMistake("Reading", q.q, right, q.ex_tr);
        $(".fbk", d).innerHTML = `<p class="${ok ? "ok" : "bad"}" style="margin:6px 0 0">${ok ? "Doğru" : "Cevap: " + esc(right)}${q.ex_tr ? ` <span class="muted">— ${esc(q.ex_tr)}</span>` : ""}</p>`;
      });
      const sc = Math.round((c / r.qs.length) * 100); addXP(20, "reading", sc);
      const band = sc >= 90 ? "8+" : sc >= 75 ? "7–7.5" : sc >= 60 ? "6–6.5" : sc >= 45 ? "5–5.5" : "≤5";
      $("#rs").innerHTML = `<div class="fb"><h4>${c}/${r.qs.length} doğru · yaklaşık band ${band}</h4>${sc < 70 ? "NOT GIVEN ile FALSE'u karıştırma: metin aksini açıkça söylüyorsa FALSE, hiç bahsetmiyorsa NOT GIVEN." : "Çok iyi. Gerçek sınavda 40 soru için 60 dakikan var; hızını koru."}</div>`;
    };
  }
  show(built[0]);
};

// ---------- Listening ----------
V.listening = (el) => {
  const built = LISTENING.map((l) => ({ title: l.title, lines: [{ sp: "A", text: l.text }], speakers: { A: "Speaker" }, qs: l.q.map((q) => ({ type: "gap", q: q.q, a: q.a })) })).concat(LISTENING2);
  el.innerHTML = `${head("Listening", "Önce soruları oku, sonra kaydı dinle. Gerçek sınavda kayıt yalnızca bir kez çalınır. Claude ile çok sesli yeni kayıtlar üretebilirsin.")}
    <div class="card"><div class="row"><select id="sel" style="flex:1">${built.map((r, k) => `<option value="${k}">${esc(r.title)}</option>`).join("")}</select><select id="sc"><option value="1">Section 1 (günlük diyalog)</option><option value="2">Section 2 (monolog)</option><option value="3">Section 3 (akademik tartışma)</option><option value="4">Section 4 (ders anlatımı)</option></select><button class="btn" id="gn">Claude ile ek kayıt (isteğe bağlı)</button></div></div><div id="b"></div>`;
  const box = $("#b", el);
  $("#sel").onchange = (e) => { leave(); show(built[e.target.value]); };
  $("#gn").onclick = async () => {
    const sec = $("#sc").value; leave(); box.innerHTML = loading("Kayıt metni ve sorular hazırlanıyor…");
    try {
      const r = await askJSON(`Write an ORIGINAL IELTS Listening Section ${sec} recording script and questions. ${sec === "1" ? "Two speakers in an everyday transactional conversation (booking, enquiry) with names spelled out, numbers, dates." : sec === "2" ? "One speaker giving information about a place or event." : sec === "3" ? "Two or three students and/or a tutor discussing an academic assignment." : "One lecturer giving an academic lecture."} Length 380-480 words. Include natural distractors (speaker corrects themself, changes a number).
JSON {"title":"short Turkish title","speakers":{"A":"role","B":"role"},"lines":[{"sp":"A","text":"one speaking turn"}],"qs":[ 6 of {"type":"gap","q":"note/form line with ___ (ONE WORD AND/OR A NUMBER)","a":["answer","variant"]}, 3 of {"type":"mc","q":"","o":["","",""],"a":0} ]} — questions follow the order of the recording.`, "complex");
      built.unshift(r); $("#sel").innerHTML = built.map((x, k) => `<option value="${k}">${esc(x.title)}</option>`).join(""); show(r);
    } catch (e) { box.innerHTML = failBox(e); }
  };
  function show(r) {
    let plays = 0;
    const vmap = {}; Object.keys(r.speakers || { A: 1 }).forEach((k, i) => (vmap[k] = VOICES[i % VOICES.length]));
    box.innerHTML = `<div class="card sheet"><div class="row"><button class="btn p" id="pl">▶ Kaydı çal</button><button class="btn" id="sx">■ Durdur</button>
        <label class="row">Hız <select id="rt"><option value="0.85">Yavaş</option><option value="1" selected>Normal</option><option value="1.15">Hızlı</option></select></label><span class="lbl" id="pc">Çalınma: 0</span></div>
      <div style="margin-top:14px">${r.qs.map((q, k) => `<div class="q" data-k="${k}">${k + 1}. ${q.type === "gap" ? esc(q.q).replace(/_{2,}/, `<input type="text" data-in style="width:160px" autocomplete="off">`) : esc(q.q) + `<div>${q.o.map((o, j) => `<label><input type="radio" name="l${k}" value="${j}"> ${esc(o)}</label>`).join("")}</div>`} <span class="fbk"></span></div>`).join("")}</div>
      <div class="row" style="margin-top:12px"><button class="btn p" id="ck">Kontrol et</button><button class="btn" id="sh">Metni göster</button></div><div id="rs"></div><div id="scr" class="passage" hidden style="margin-top:12px;font-size:15px"></div></div>`;
    $("#pl").onclick = () => { plays++; $("#pc").textContent = "Çalınma: " + plays + (plays > 1 ? " (sınavda tek sefer!)" : ""); speakLines(r.lines.map((l) => ({ text: l.text, voice: vmap[l.sp] })), +$("#rt").value); };
    $("#sx").onclick = stopSpeak;
    $("#sh").onclick = () => { const s = $("#scr"); s.hidden = false; s.textContent = r.lines.map((l) => (r.lines.length > 1 ? (r.speakers[l.sp] || l.sp) + ": " : "") + l.text).join("\n\n"); };
    $("#ck").onclick = () => {
      let c = 0;
      r.qs.forEach((q, k) => {
        const d = $(`.q[data-k="${k}"]`, box); let ok, right;
        if (q.type === "gap") { const v = $("[data-in]", d).value.trim().toLowerCase().replace(/[£$%]/g, ""); const as = Array.isArray(q.a) ? q.a : [q.a]; ok = as.some((a) => String(a).toLowerCase() === v); right = as[0]; }
        else { ok = String(($(`input[name=l${k}]:checked`, d) || {}).value) === String(q.a); right = q.o[q.a]; }
        if (ok) c++; else addMistake("Listening", q.q, right, "");
        $(".fbk", d).innerHTML = ok ? `<span class="ok">✓</span>` : `<span class="bad">✗ ${esc(right)}</span>`;
      });
      const sc = Math.round((c / r.qs.length) * 100); addXP(15, "listening", sc);
      $("#rs").innerHTML = `<div class="fb"><h4>${c}/${r.qs.length} doğru</h4>Yanlışlar için metni aç, o kısmı bul ve tekrar dinle. Sınavda yazım hatası da yanlış sayılır.</div>`;
    };
  }
  show(built[0]);
};

// ---------- Sohbet ----------
V.sohbet = (el) => {
  el.innerHTML = `${head("Sohbet", "Hazır diyaloglarda önce örnek cevaplar, sonra ipucu, sonra kendi cümlelerin. Claude ile mülakat ve sohbette soruları Claude sorar, cevaplarına göre yeni sorular gelir; geri bildirim yan panelde.")}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el);
  tabs($("#t", el), [["d", "Hazır diyaloglar"], ["ai", "Claude ile mülakat & sohbet"]], nextChatAI ? "ai" : "d", (k) => (k === "d" ? list() : aiChat()));
  const STAGES = ["Rehberli", "İpuçlu", "Serbest"];
  const stageOf = (id) => Math.min(2, (S.dlg && S.dlg[id]) || 0);
  if (nextChatAI) { nextChatAI = false; aiChat(); } else list();

  function list() {
    box.innerHTML = `<div class="card sheet"><p style="margin-top:0"><b>Nasıl çalışır?</b> Her diyaloğu 3 kez yaparsın:</p><ol style="margin:0"><li><b>Rehberli:</b> Karşı tarafın her cümlesine 2 örnek cevap gösterilir; birini sesli söylersin.</li><li><b>İpuçlu:</b> Sadece ne söylemen gerektiği Türkçe ve anahtar kelimelerle verilir.</li><li><b>Serbest:</b> Hiç ipucu yok; kendi cümleni kurarsın, sonra örnek cevapla karşılaştırırsın.</li></ol></div>
      <div class="tiles">${DIALOGS.map((d) => `<a class="tile" href="#" data-d="${d.id}"><b>${esc(d.title)}</b><span>${esc(d.tr)}</span><div style="margin-top:8px"><span class="pill">${d.lvl}</span> <span class="pill r">${STAGES[stageOf(d.id)]}</span></div></a>`).join("")}</div>`;
    $$("[data-d]", box).forEach((a) => (a.onclick = (e) => { e.preventDefault(); run(DIALOGS.find((d) => d.id === a.dataset.d)); }));
  }

  function run(d, forced) {
    let stage = forced != null ? forced : stageOf(d.id), i = 0;
    const scores = [];
    box.innerHTML = `<div class="card"><div class="row sp"><a href="#" id="bk">← Diyaloglar</a><div class="row">${STAGES.map((s, k) => `<button class="btn sm ${k === stage ? "p" : ""}" data-st="${k}">${s}</button>`).join("")}</div></div>
      <h3 style="margin-top:12px">${esc(d.title)}</h3><p class="lbl" style="margin-top:0">${esc(d.who)} ile konuşuyorsun · ${STAGES[stage]} mod</p>
      <div class="chat" id="ch" style="max-height:none"></div><div id="help"></div>
      <div class="row" style="margin-top:12px"><button class="btn p" id="rc">Söyle</button><input type="text" id="tx" placeholder="…veya yaz ve Enter'a bas" style="flex:1"></div>
      <div class="tx" id="lv" style="margin-top:10px;min-height:36px"></div></div>`;
    $("#bk").onclick = (e) => { e.preventDefault(); leave(); list(); };
    $$("[data-st]", box).forEach((b) => (b.onclick = () => { leave(); run(d, +b.dataset.st); }));
    const ch = $("#ch");
    const add = (c, t) => { const m = document.createElement("div"); m.className = "msg " + c; m.textContent = t; ch.appendChild(m); m.scrollIntoView({ block: "nearest", behavior: "smooth" }); return m; };
    const turn = () => {
      const t = d.turns[i];
      add("bot", t.p); speak(t.p);
      const help = $("#help");
      if (stage === 0) help.innerHTML = `<div class="fb"><h4>Şöyle diyebilirsin (birini sesli söyle):</h4>${t.s.map((x, k) => `<div class="row sp" style="flex-wrap:nowrap;padding:4px 0"><span>${esc(x)}</span><button class="btn sm" data-ls="${k}" aria-label="Dinle">▶</button></div>`).join("")}</div>`;
      else if (stage === 1) help.innerHTML = `<div class="fb"><h4>Ne söylemelisin?</h4>${esc(t.h)}<div class="chips" style="margin-top:6px">${t.k.split("/").map((k) => `<span class="chip">${esc(k.trim())}</span>`).join("")}</div></div>`;
      else help.innerHTML = `<p class="lbl">Senin sıran — kendi cümlenle cevap ver.</p>`;
      $$("[data-ls]", help).forEach((b) => (b.onclick = () => speak(t.s[b.dataset.ls])));
    };
    const answer = (txt) => {
      txt = txt.trim(); if (!txt || i >= d.turns.length) return;
      const t = d.turns[i];
      const me = add("me", txt);
      let sc = 0;
      if (stage === 0) {
        sc = Math.max(...t.s.map((x) => align(x, txt).score));
        const best = t.s.reduce((a, x) => (align(x, txt).score > align(a, txt).score ? x : a), t.s[0]);
        $("#help").innerHTML = `<div class="fb"><h4>${sc >= 70 ? "Çok iyi!" : "Bir daha dene ya da devam et"} · %${sc} eşleşme</h4>${align(best, txt).html}</div>`;
      } else {
        const n = words(txt).length; sc = Math.min(100, 40 + n * 6);
        $("#help").innerHTML = `<div class="fb"><h4>${n >= 6 ? "Güzel, tam cümle kurdun." : "Biraz daha uzun cevap vermeyi dene."}</h4>Örnek cevap: <i>${esc(t.s[0])}</i> <button class="btn sm" id="lx">▶</button>${CAP.sample ? ` <button class="btn sm b" id="fx">Claude düzeltsin</button>` : ""}<div id="fxo"></div></div>`;
        $("#lx").onclick = () => speak(t.s[0]);
        if ($("#fx")) $("#fx").onclick = () => aiStream($("#fxo"), `Karşı taraf: "${t.p}". Öğrencinin cevabı: "${txt}". Gramer ve kelime hatalarını kısaca düzelt (yanlış → doğru), sonra daha doğal bir versiyon öner. En fazla 4 satır.`, "Düzeltme");
      }
      scores.push(sc); addXP(3, "sohbet", sc);
      i++;
      if (i < d.turns.length) setTimeout(turn, stage === 0 ? 1600 : 900);
      else setTimeout(() => {
        add("bot", d.end); speak(d.end);
        const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        S.dlg = S.dlg || {}; S.dlg[d.id] = Math.max(stageOf(d.id), Math.min(3, stage + 1)); addXP(15, "sohbet", avg); save();
        $("#help").innerHTML = `<div class="fb"><h4>Diyalog tamam · ortalama %${avg}</h4>${stage < 2 ? `Bir sonraki seferde <b>${STAGES[stage + 1]}</b> moda geçeceksin: daha az yardım, daha çok kendi cümlen.` : "Serbest modu da bitirdin. Şimdi aynı konuyu Claude ile birebir konuşmayı dene."}<div class="row" style="margin-top:10px">${stage < 2 ? `<button class="btn p" id="nx">${STAGES[stage + 1]} modda tekrar</button>` : ""}<button class="btn" id="ls2">Diyaloglara dön</button></div></div>`;
        if ($("#nx")) $("#nx").onclick = () => { leave(); run(d, stage + 1); };
        $("#ls2").onclick = () => { leave(); list(); };
      }, 900);
    };
    $("#tx").onkeydown = (e) => { if (e.key === "Enter") { answer(e.target.value); e.target.value = ""; } };
    recButton($("#rc"), { onUpdate: liveTx($("#lv")), onStop: (t) => { $("#lv").textContent = ""; answer(t); } });
    turn();
  }

  function aiChat() {
    const ROLES = {
      job: { name: "İş mülakatı", d: "Pozisyonuna göre mülakatçı sorar, cevaplarına göre derinleşir.", f: "Pozisyon", ph: "ör. Yazılım geliştirici, satış uzmanı, hemşire", style: true,
        role: (o) => `a professional job interviewer hiring for the position "${o.pos || "a graduate role"}". The candidate's experience level: ${o.exp}. Interview style: ${o.style}.`,
        types: "motivation and why this company, behavioural questions about past situations (expect STAR answers), situational 'what would you do' questions, strengths and weaknesses, role-specific or technical questions for this exact position, teamwork and conflict, career goals" },
      ielts: { name: "IELTS Speaking sınavı", d: "Gerçek sınav akışı: Part 1 → Part 2 cue card → Part 3.", fixed: 9,
        role: () => "an official IELTS Speaking examiner. Follow the real test: Part 1 = 4 short questions on familiar topics; then Part 2 = give one cue card (topic + 3-4 bullet prompts) and ask the candidate to speak for 1-2 minutes; then Part 3 = 4 abstract discussion questions linked to the Part 2 topic. Stay neutral like a real examiner: no praise, no comments on answers, just brief transitions.",
        types: "Part 1, Part 2 cue card, Part 3 discussion" },
      uni: { name: "Üniversite / burs mülakatı", d: "Yüksek lisans veya burs komisyonu mülakatı.", f: "Program", ph: "ör. MSc Data Science, Chevening bursu",
        role: (o) => `an admissions or scholarship interviewer at a UK university for "${o.pos || "a master's programme"}"`,
        types: "motivation, academic background, a project the candidate did, research interests, a challenge overcome, leadership, future plans and contribution to home country" },
      visa: { name: "Vize görüşmesi", d: "Konsolosluk görevlisiyle kısa ve net cevaplar.", f: "Vize türü", ph: "ör. öğrenci vizesi, turist vizesi",
        role: (o) => `a consular officer conducting a ${o.pos || "student visa"} interview; polite but brief and slightly sceptical`,
        types: "purpose of travel, plans, finances and sponsor, ties to home country, accommodation, return plans" },
      free: { name: "Serbest sohbet", d: "Doğal bir sohbet; seni konuşturur.", f: "Konu", ph: "ör. hobiler, seyahat, film",
        role: (o) => `a friendly native English speaker having a relaxed conversation about ${o.pos || "everyday life"}; share a little about yourself too`,
        types: "personal experiences, opinions, follow-up questions on details the learner mentions" },
      debate: { name: "Tartışma", d: "Görüşlerine nazikçe karşı çıkar, kanıt ister.", f: "Tartışma konusu", ph: "ör. Should university be free?",
        role: (o) => `a debate partner who politely but firmly challenges the learner's opinions on "${o.pos || "technology and society"}"`,
        types: "ask for an opinion, present a counter-argument, ask for evidence or an example, hypothetical situations, ask the learner to concede or defend a point" },
    };
    const nextLevel = { A2: "B1", B1: "B2", B2: "C1", C1: "C2", C2: "C2" }[S.level] || "B2";

    function setup() {
      box.innerHTML = `${CAP.sample ? "" : NOAI}
        <div class="card sheet"><h3>Kiminle konuşmak istiyorsun?</h3><p class="lbl" style="margin-top:0">Soruları Claude sorar; cevapları sen verirsin. Cevaplarına göre yeni sorular gelir. Her cevabından sonra yan panelde hataların ve nasıl geliştireceğin gösterilir.</p>
          <div class="tiles" id="sc">${Object.entries(ROLES).map(([k, r]) => `<a class="tile" href="#" data-r="${k}"><b>${esc(r.name)}</b><span>${esc(r.d)}</span></a>`).join("")}</div>
          <div id="opt" style="margin-top:14px"></div></div>
        ${(S.ivs || []).length ? `<div class="card"><h3>Son görüşmelerin</h3>${S.ivs.slice(-6).reverse().map((v) => `<div class="dw"><div><b>${esc(v.n)}</b> <span class="lbl">${esc(v.d)}${v.p ? " · " + esc(v.p) : ""}</span></div><span class="pill ${v.s >= 7 ? "" : "r"}">${esc(v.s)}/10${v.b ? " · band " + esc(v.b) : ""}</span></div>`).join("")}</div>` : ""}`;
      $$("[data-r]", box).forEach((a) => (a.onclick = (e) => {
        e.preventDefault();
        $$("[data-r]", box).forEach((x) => (x.style.borderColor = x === a ? "var(--red)" : ""));
        const k = a.dataset.r, r = ROLES[k];
        $("#opt").innerHTML = `<div class="row">
          ${r.f ? `<label style="flex:1;min-width:220px">${esc(r.f)}<br><input type="text" id="o-pos" placeholder="${esc(r.ph)}" style="width:100%"></label>` : ""}
          ${k === "job" ? `<label>Deneyim<br><select id="o-exp"><option value="intern or student">Stajyer / öğrenci</option><option value="recent graduate" selected>Yeni mezun</option><option value="experienced (3-5 years)">Deneyimli</option><option value="senior / manager">Kıdemli / yönetici</option></select></label>` : ""}
          ${r.style ? `<label>Tarz<br><select id="o-style"><option value="friendly and supportive">Samimi</option><option value="standard professional" selected>Standart</option><option value="tough and challenging, with pressure questions">Zorlu</option></select></label>` : ""}
          ${r.fixed ? "" : `<label>Soru sayısı<br><select id="o-n"><option>5</option><option selected>8</option><option>10</option><option>12</option></select></label>`}
          </div><button class="btn p" id="go" style="margin-top:12px">Görüşmeyi başlat</button>`;
        $("#go").onclick = () => {
          if (!CAP.sample) { toast("Bu bölüm için Claude bağlantısı gerekiyor; hazır diyaloglar bağlantısız çalışır."); return; }
          const o = { pos: ($("#o-pos") || {}).value || "", exp: ($("#o-exp") || {}).value || "", style: ($("#o-style") || {}).value || "standard professional", n: r.fixed || +(($("#o-n") || {}).value || 8) };
          session(k, o);
        };
      }));
    }

    function session(k, o) {
      const R = ROLES[k], N = o.n, log = [], fbs = [];
      let asked = 0, busy = false, ended = false, curQ = "";
      box.innerHTML = `<div class="iv"><div class="card"><div class="row sp"><div><b>${esc(R.name)}</b>${o.pos ? ` <span class="lbl">· ${esc(o.pos)}</span>` : ""}</div><span class="pill" id="cnt">Soru 0/${N}</span></div>
          <div class="chat" id="ch" style="max-height:none;margin-top:12px"></div><div id="hint"></div>
          <div class="row" style="margin-top:10px"><button class="btn p" id="rc">Cevapla</button><input type="text" id="tx" placeholder="…veya yaz ve Enter'a bas" style="flex:1"></div>
          <div class="tx" id="lv" style="margin-top:10px;min-height:36px"></div>
          <div class="row" style="margin-top:10px"><button class="btn sm" id="rp">Soruyu tekrar dinle</button><button class="btn sm" id="hn">İpucu iste</button><label class="row lbl"><input type="checkbox" id="auto" checked> Sesli oku</label><button class="btn sm" id="end" style="margin-left:auto">Bitir</button></div></div>
        <div class="side"><div class="card"><h3>Geri bildirim</h3><div id="fbl"><p class="lbl">Her cevabından sonra burada; neyi iyi yaptığın, hataların ve daha güçlü bir cevap.</p></div></div></div></div>`;
      const ch = $("#ch");
      const add = (c, t, i) => { const d = document.createElement("div"); d.className = "msg " + c; d.textContent = t; if (i != null) { d.style.cursor = "pointer"; d.title = "Geri bildirimini göster"; d.onclick = () => { const f = $(`#fb-${i}`); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); }; } ch.appendChild(d); d.scrollIntoView({ block: "nearest", behavior: "smooth" }); return d; };
      const transcript = () => log.map((m) => (m.r === "q" ? "INTERVIEWER: " : "CANDIDATE: ") + m.t).join("\n");
      const roleTxt = `You are role-playing ${R.role(o)} The other person is a Turkish learner of English (CEFR ${S.level || "B1"}, IELTS target band ${S.target}) practising for a real situation.` + (isBeg() ? ` IMPORTANT: the learner is an ABSOLUTE BEGINNER who knows almost no English. Use only very short, very simple sentences (max 8 words, basic A1 words, present simple). After EVERY English sentence add its Turkish translation in parentheses, e.g. "What is your name? (Adın ne?)". Be patient and encouraging; accept one-word answers.` : "");
      const speakQ = (t) => { if ($("#auto").checked) speak(String(t).replace(/\s*\([^)]*\)/g, "")); };

      async function first() {
        busy = true; const d = add("bot", "…");
        try {
          const r = await CAP.sample.json(`${roleTxt}
Open the conversation naturally in role (greeting, one-line context) and ask the FIRST question only. Natural spoken English, max 3 sentences. Question types to use across the whole session: ${R.types}.
Return ONLY JSON: {"next":"your opening line and first question"}`, { cache: false });
          curQ = String(r.next || "Tell me about yourself."); d.textContent = curQ; log.push({ r: "q", t: curQ }); asked = 1; $("#cnt").textContent = `Soru 1/${N}`; speakQ(curQ);
        } catch (e) { d.textContent = "Başlatılamadı; Bitir'e basıp tekrar dene."; }
        busy = false;
      }

      async function answer(t) {
        t = t.trim(); if (!t || busy || ended) return;
        busy = true; $("#hint").innerHTML = "";
        const i = fbs.length; add("me", t, i); log.push({ r: "a", t });
        const last = asked >= N;
        const d = add("bot", "…");
        const slot = document.createElement("div"); slot.className = "fb"; slot.id = `fb-${i}`; slot.innerHTML = `<h4>Cevap ${i + 1}</h4><span class="spin"></span> değerlendiriliyor…`;
        const fl = $("#fbl"); if (!fbs.length) fl.innerHTML = ""; fl.prepend(slot);
        try {
          const r = await CAP.sample.json(`${roleTxt}
Conversation so far:
${transcript()}

Do TWO things.
(1) "next": your next line, fully in role, natural spoken English, 1-3 sentences.${last ? " This was the candidate's FINAL answer: react briefly, thank them and close the conversation politely. Do NOT ask another question." : ` React briefly and specifically to what the candidate just said (no generic praise), then ask ONE new question (question ${asked + 1} of ${N}).
ADAPT: build follow-up questions on details, claims or examples the candidate mentioned; if the answer was vague or too short, probe it ("Could you give me a specific example?"); if it was strong, move to a harder or different area. Never repeat an earlier question. Cover a mix of: ${R.types}.`}
(2) "feedback": evaluate ONLY the candidate's LAST answer as a language and ${k === "job" || k === "uni" || k === "visa" ? "interview" : "speaking"} coach. Explanations in Turkish. The answer may come from speech recognition: ignore punctuation and capitalisation.
Return ONLY JSON:
{"next":"...","feedback":{"score":1-10,"good_tr":"one sentence: what was good","mistakes":[{"wrong":"exact words from the answer","right":"corrected version","why_tr":"short Turkish reason"}],"content_tr":"how to make the answer stronger in content for this situation (structure, relevance, concrete examples, STAR if suitable) — 1-2 sentences","better":"a stronger version of the candidate's answer in English, keeping their ideas, 2-4 sentences, around CEFR ${nextLevel}","phrases":["2-3 useful phrases for this kind of question"]}}
"mistakes" = real grammar/vocabulary errors only, max 4, [] if none.`, { cache: false });
          const f = r.feedback || {}; fbs.push(f);
          const nx = String(r.next || ""); d.textContent = nx; log.push({ r: "q", t: nx }); curQ = nx;
          if (!last) { asked++; $("#cnt").textContent = `Soru ${asked}/${N}`; }
          speakQ(nx);
          renderFb(slot, i, f);
          (f.mistakes || []).forEach((m) => addMistake(R.name, m.wrong, m.right, m.why_tr));
          addXP(5, "speaking", Math.round((+f.score || 5) * 10));
          if (last) await finish();
        } catch (e) { d.textContent = "Yanıt alınamadı; cevabını tekrar gönder."; log.pop(); slot.innerHTML = `<h4>Cevap ${i + 1}</h4>Değerlendirilemedi.`; }
        busy = false;
      }

      function renderFb(slot, i, f) {
        const sc = +f.score || 0;
        slot.innerHTML = `<div class="row sp"><h4 style="margin:0">Cevap ${i + 1}</h4><span class="pill ${sc >= 7 ? "" : "r"}">${sc}/10</span></div>
          ${f.good_tr ? `<p style="margin:6px 0"><span class="ok">✓</span> ${esc(f.good_tr)}</p>` : ""}
          ${(f.mistakes || []).length ? `<div style="margin:6px 0"><b>Hatalar</b>${f.mistakes.map((m) => `<div style="margin:4px 0"><span class="bad" style="text-decoration:line-through">${esc(m.wrong)}</span> → <span class="ok"><b>${esc(m.right)}</b></span><div class="lbl">${esc(m.why_tr)}</div></div>`).join("")}</div>` : `<p class="ok" style="margin:6px 0">Dil hatası yok.</p>`}
          ${f.content_tr ? `<p style="margin:6px 0"><b>İçerik:</b> ${esc(f.content_tr)}</p>` : ""}
          ${f.better ? `<div style="margin:6px 0"><b>Daha güçlü cevap</b> <button class="btn sm" data-b="${i}">▶</button><div><i>${esc(f.better)}</i></div></div>` : ""}
          ${(f.phrases || []).length ? `<div class="chips" style="margin-top:6px">${f.phrases.map((p) => `<span class="chip">${esc(p)}</span>`).join("")}</div>` : ""}`;
        const b = $(`[data-b="${i}"]`, slot); if (b) b.onclick = () => speak(f.better);
      }

      async function finish() {
        if (ended) return; ended = true;
        $("#rc").disabled = true; $("#tx").disabled = true; $("#hn").disabled = true; $("#end").disabled = true;
        if (!fbs.length) { $("#fbl").innerHTML = `<p class="lbl">Cevap verilmedi.</p>`; return; }
        const rep = document.createElement("div"); rep.className = "fb ai"; rep.innerHTML = `<h4>Genel değerlendirme</h4><span class="spin"></span> hazırlanıyor…`; $("#fbl").prepend(rep);
        const avg = Math.round((fbs.reduce((a, f) => a + (+f.score || 0), 0) / fbs.length) * 10) / 10;
        let band = "";
        try {
          const r = await CAP.sample.json(`You coached a Turkish English learner (CEFR ${S.level || "B1"}, IELTS target ${S.target}) through this ${R.name} role-play as ${R.role(o)}
Transcript:
${transcript()}
Write the final evaluation in Turkish. Return ONLY JSON: {"overall_tr":"2-3 sentences","band":"estimated IELTS speaking band like 6.0 (lexis, grammar, coherence only)","strengths":["2-3 items in Turkish"],"improve":["3 most important things to improve, in Turkish, concrete"],"phrases":["5 English phrases worth learning for this situation"],"next_tr":"one concrete next practice step in Turkish"}`, { cache: false });
          band = String(r.band || "");
          rep.innerHTML = `<div class="row sp"><h4 style="margin:0">Genel değerlendirme</h4><span class="pill">${avg}/10${band ? " · band ≈ " + esc(band) : ""}</span></div>
            <p>${esc(r.overall_tr || "")}</p>
            ${(r.strengths || []).length ? `<b>Güçlü yanların</b><ul>${r.strengths.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            ${(r.improve || []).length ? `<b>Geliştirmen gerekenler</b><ul>${r.improve.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            ${(r.phrases || []).length ? `<b>Öğrenmeye değer kalıplar</b><div class="chips" style="margin:6px 0">${r.phrases.map((p) => `<span class="chip">${esc(p)}</span>`).join("")}</div>` : ""}
            ${r.next_tr ? `<p><b>Sıradaki adım:</b> ${esc(r.next_tr)}</p>` : ""}
            <p class="lbl">Hataların hata defterine eklendi.</p><div class="row"><button class="btn p" id="again">Aynı ayarlarla yeni görüşme</button><button class="btn" id="back">Senaryolara dön</button></div>`;
        } catch (e) { rep.innerHTML = `<h4>Genel değerlendirme</h4><p>Ortalama puanın: ${avg}/10.</p><div class="row"><button class="btn p" id="again">Yeni görüşme</button><button class="btn" id="back">Senaryolara dön</button></div>`; }
        S.ivs = (S.ivs || []).concat([{ d: today(), n: R.name, p: o.pos || "", s: avg, b: band }]).slice(-20); save();
        $("#again").onclick = () => { leave(); session(k, o); };
        $("#back").onclick = () => { leave(); setup(); };
        rep.scrollIntoView({ behavior: "smooth", block: "start" });
      }

      $("#tx").onkeydown = (e) => { if (e.key === "Enter") { answer(e.target.value); e.target.value = ""; } };
      $("#rp").onclick = () => curQ && speak(curQ);
      $("#end").onclick = async () => { if (busy) return; if (await ask("Görüşme bitirilsin ve genel değerlendirme gelsin mi?", "Bitir")) finish(); };
      $("#hn").onclick = async () => {
        if (!curQ || busy) return;
        $("#hint").innerHTML = `<p class="lbl"><span class="spin"></span> ipucu…</p>`;
        try {
          const r = await CAP.sample.json(`A Turkish English learner (CEFR ${S.level || "B1"}) must answer this question in a ${R.name}: "${curQ}". Give a hint WITHOUT writing the answer. Return ONLY JSON: {"hint_tr":"Turkish, max 25 words: what to cover and how to structure it","keywords":["3-5 useful English words or short phrases"]}`, { modelTier: "quick", cache: false });
          $("#hint").innerHTML = `<div class="fb"><h4>İpucu</h4>${esc(r.hint_tr || "")}<div class="chips" style="margin-top:6px">${(r.keywords || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div></div>`;
        } catch (e) { $("#hint").innerHTML = ""; toast("İpucu alınamadı."); }
      };
      recButton($("#rc"), { long: true, onUpdate: liveTx($("#lv")), onStop: (t) => { $("#lv").textContent = ""; answer(t); } });
      first();
    }
    setup();
  }
};

// ---------- Tam deneme sınavı ----------
// IELTS Academic resmi 40 soruluk dönüşüm tablolarına göre (yüzdeyi 40 üzerinden karşılığa çevirerek) tahmini band
const BAND_L = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [6, 3.5], [4, 3], [0, 2.5]];
const BAND_R = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [6, 3.5], [4, 3], [0, 2.5]];
const toBand = (pct, tbl) => { const raw = Math.round(pct * 40); return tbl.find(([m]) => raw >= m)[1]; };
const roundBand = (x) => { const f = x - Math.floor(x); return Math.floor(x) + (f < 0.25 ? 0 : f < 0.75 ? 0.5 : 1); };
function qHTML(q, k, pre) {
  return `<div class="q" data-k="${k}"><b>${k + 1}.</b> ${q.type === "gap" ? esc(q.q).replace(/_{2,}/, `<input type="text" data-in style="width:160px" autocomplete="off">`) + (/_{2,}/.test(q.q) ? "" : `<div><input type="text" data-in style="width:100%;margin-top:6px" autocomplete="off"></div>`) : esc(q.q) + `<div>${(q.type === "tfng" ? ["TRUE", "FALSE", "NOT GIVEN"] : q.o).map((o, j) => `<label><input type="radio" name="${pre}${k}" value="${q.type === "tfng" ? esc(o) : j}"> ${esc(o)}</label>`).join("")}</div>`}<div class="fbk"></div></div>`;
}
function gradeQ(q, d, pre, k) {
  let ok, right;
  if (q.type === "gap") { const v = (($("[data-in]", d) || {}).value || "").trim().toLowerCase().replace(/[£$%]/g, ""); const as = Array.isArray(q.a) ? q.a : [q.a]; ok = as.some((a) => String(a).toLowerCase() === v); right = as[0]; }
  else { const v = ($(`input[name=${pre}${k}]:checked`, d) || {}).value; ok = String(v) === String(q.a); right = q.type === "tfng" ? q.a : q.o[q.a]; }
  return { ok, right };
}
const listenPool = () => LISTENING.map((l) => ({ title: l.title, lines: [{ sp: "A", text: l.text }], speakers: { A: "Speaker" }, qs: l.q.map((q) => ({ type: "gap", q: q.q, a: q.a })) })).concat(LISTENING2);

V.deneme = (el) => {
  const n = S.mockN || 0, LP = listenPool();
  const T2 = WRITING.filter((w) => w.task === 2);
  const R = {
    L: [LP[(2 * n) % LP.length], LP[(2 * n + 1) % LP.length]],
    Rd: READING2[n % READING2.length],
    W: T2[n % T2.length],
    Sp: [["Part 1", rand(SPEAKING.p1)], ["Part 1", rand(SPEAKING.p1)], ["Part 2", rand(SPEAKING.p2)], ["Part 3", rand(SPEAKING.p3)]],
  };
  const res = { L: null, R: null, W: null, S: [], wrong: [] };

  const intro = () => {
    el.innerHTML = `${head("Tam deneme sınavı", "Gerçek sınav sırasıyla dört bölüm. Yaklaşık 75 dakika ayır; sessiz bir yer ve kulaklık iyi olur.")}
      <div class="card sheet"><div class="chk"><span class="num" style="width:32px;height:32px">1</span><div><b>Listening</b><div class="lbl">2 kayıt · ${R.L[0].qs.length + R.L[1].qs.length} soru · kayıtlar yalnızca bir kez çalar</div></div><span class="lbl">~10 dk</span></div>
        <div class="chk"><span class="num" style="width:32px;height:32px">2</span><div><b>Reading</b><div class="lbl">1 akademik metin · ${R.Rd.qs.length} soru</div></div><span class="lbl">20 dk</span></div>
        <div class="chk"><span class="num" style="width:32px;height:32px">3</span><div><b>Writing Task 2</b><div class="lbl">en az 250 kelime</div></div><span class="lbl">40 dk</span></div>
        <div class="chk"><span class="num" style="width:32px;height:32px">4</span><div><b>Speaking</b><div class="lbl">Part 1 (2 soru) · Part 2 cue card · Part 3</div></div><span class="lbl">~6 dk</span></div>
        <p class="lbl">Listening ve Reading, IELTS'in resmi 40 soruluk dönüşüm tablosuna göre banda çevrilir. Writing ve Speaking'i ${CAP.sample ? "Claude resmi kriterlere göre puanlar" : "Claude bağlantısı olmadığı için kaba bir yapı analiziyle tahmin edilir"}. Sınav sırasında başka bir bölüme geçersen deneme iptal olur.</p>
        <button class="btn p" id="go" style="min-height:52px;font-size:17px">Sınavı başlat</button></div>
      ${(S.mocks || []).length ? `<div class="card"><h3>Önceki denemelerin</h3>${S.mocks.slice(-5).reverse().map((m) => `<div class="dw"><div><b>${esc(m.d)}</b> <span class="lbl">L ${m.L} · R ${m.R} · W ${m.W} · S ${m.S}</span></div><span class="pill r">Genel ${m.O}</span></div>`).join("")}<p><a href="#ilerleme">İlerleme grafiğinde gör →</a></p></div>` : ""}`;
    $("#go").onclick = () => listening();
  };

  const bar = (i, t) => `<div class="card" style="padding:12px 16px"><div class="row sp" style="flex-wrap:nowrap"><b>${i}/4 · ${t}</b><span class="timer" id="tm"></span></div><div class="meter" style="margin-top:8px"><div style="width:${(i / 4) * 100}%"></div></div></div>`;

  const listening = () => {
    leave();
    el.innerHTML = `${bar(1, "Listening")}
      <div class="card sheet"><p class="lbl" style="margin-top:0">Önce soruları oku, sonra kaydı başlat. Her kayıt yalnızca bir kez çalar; dinlerken cevapla.</p>
      ${R.L.map((r, j) => `<h3>Kayıt ${j + 1}</h3><button class="btn p" data-play="${j}">▶ Kayıt ${j + 1}'i başlat</button><div style="margin-top:10px">${r.qs.map((q, k) => qHTML(q, k, "l" + j + "_")).join("")}</div>`).join("<hr style='border:0;border-top:1px solid var(--line);margin:18px 0'>")}
      <button class="btn p" id="nx" style="margin-top:14px">Listening'i bitir → Reading</button></div>`;
    timer($("#tm"), 0, null, true);
    $$("[data-play]", el).forEach((b) => (b.onclick = () => {
      const r = R.L[b.dataset.play], vm = {}; Object.keys(r.speakers || { A: 1 }).forEach((k, i) => (vm[k] = VOICES[i % VOICES.length]));
      b.disabled = true; b.textContent = "Çalıyor… (tek sefer)";
      speakLines(r.lines.map((l) => ({ text: l.text, voice: vm[l.sp] })), 1);
    }));
    $("#nx").onclick = async () => {
      if (!(await ask("Listening bölümü bitirilsin mi? Geri dönemezsin.", "Bitir"))) return;
      let c = 0, t = 0;
      R.L.forEach((r, j) => r.qs.forEach((q, k) => { const d = $(`[data-k="${k}"]`, $$(`[data-play="${j}"]`, el)[0].nextElementSibling); const g = gradeQ(q, d, "l" + j + "_", k); t++; if (g.ok) c++; else res.wrong.push({ s: "Listening", q: q.q, r: g.right }); }));
      res.L = { c, t, band: toBand(c / t, BAND_L) };
      stopSpeak(); reading();
    };
  };

  const reading = () => {
    leave();
    const r = R.Rd;
    el.innerHTML = `${bar(2, "Reading")}
      <div class="tabs mtabs" id="rtab"><button data-v="p" class="on">Metin</button><button data-v="q">Sorular (${r.qs.length})</button></div>
      <div class="two" id="rtwo"><div class="card"><h3>${esc(r.title)}</h3><div class="passage" id="ps">${r.paras.map(esc).join("\n\n")}</div></div>
      <div class="card sheet"><h3>Sorular</h3><p class="lbl">TRUE: metin söylüyor · FALSE: tersini söylüyor · NOT GIVEN: bilgi yok</p>${r.qs.map((q, k) => qHTML(q, k, "r")).join("")}
      <button class="btn p" id="nx" style="margin-top:12px">Reading'i bitir → Writing</button></div></div>`;
    lookup($("#ps"));
    $$("#rtab button").forEach((b) => (b.onclick = () => { $$("#rtab button").forEach((x) => x.classList.toggle("on", x === b)); $("#rtwo").classList.toggle("showq", b.dataset.v === "q"); window.scrollTo({ top: 0 }); }));
    const finish = () => {
      let c = 0;
      r.qs.forEach((q, k) => { const g = gradeQ(q, $(`.q[data-k="${k}"]`, el), "r", k); if (g.ok) c++; else res.wrong.push({ s: "Reading", q: q.q, r: g.right, w: q.ex_tr }); });
      res.R = { c, t: r.qs.length, band: toBand(c / r.qs.length, BAND_R) };
      writing();
    };
    timer($("#tm"), 20 * 60, () => { toast("Reading süresi doldu."); finish(); });
    $("#nx").onclick = async () => { if (await ask("Reading bölümü bitirilsin mi? Geri dönemezsin.", "Bitir")) finish(); };
  };

  const writing = () => {
    leave();
    el.innerHTML = `${bar(3, "Writing Task 2")}
      <div class="card sheet"><p style="font-size:17px;margin-top:0"><b>${esc(R.W.p)}</b></p><p class="lbl">En az 250 kelime. Yazım denetimi kapalı.</p>
      <textarea id="ta" spellcheck="false" placeholder="Yazmaya başla…"></textarea>
      <div class="row sp" style="margin-top:10px"><span class="lbl" id="wc">0 kelime</span><button class="btn p" id="nx">Writing'i bitir → Speaking</button></div></div>`;
    const ta = $("#ta");
    ta.oninput = () => { const k = words(ta.value).length; $("#wc").innerHTML = `<b class="${k >= 250 ? "ok" : ""}">${k}</b> / 250 kelime`; };
    const finish = () => { res.W = { text: ta.value }; speaking(); };
    timer($("#tm"), 40 * 60, () => { toast("Writing süresi doldu."); finish(); });
    $("#nx").onclick = async () => { const k = words(ta.value).length; if (await ask(k < 250 ? `${k} kelime yazdın; 250'nin altı puan kaybettirir. Yine de bitirilsin mi?` : "Writing bölümü bitirilsin mi?", "Bitir")) finish(); };
    ta.focus();
  };

  const speaking = (i = 0) => {
    leave();
    if (i >= R.Sp.length) return report();
    const [part, q] = R.Sp[i], qt = part === "Part 2" ? q.t : q;
    el.innerHTML = `${bar(4, "Speaking")}
      <div class="card sheet"><div class="step">${part} · soru ${i + 1}/${R.Sp.length}</div><div class="sent"><b>${esc(qt)}</b></div>
      ${part === "Part 2" ? `<ul>${q.b.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="lbl">1 dakika hazırlan (süre üstte), sonra 1-2 dakika konuş.</p>` : `<p class="lbl">${part === "Part 1" ? "2-4 cümle yeterli." : "Görüşünü gerekçe ve örnekle anlat (40-60 sn)."}</p>`}
      <div class="row"><button class="btn" id="ak">Soruyu dinle</button><button class="btn p" id="rc">Cevapla</button></div>
      <div class="tx" id="tx" style="margin-top:12px"></div></div>`;
    const intro = i === 0 ? "Now, the speaking test. " : i === 2 ? "Now I'm going to give you a topic and I'd like you to talk about it for one to two minutes. " : i === 3 ? "Let's discuss some more general questions. " : "";
    speak(intro + qt);
    $("#ak").onclick = () => speak(qt);
    if (part === "Part 2") timer($("#tm"), 60, () => toast("Hazırlık bitti; Cevapla'ya bas ve konuş."));
    let tm = null;
    recButton($("#rc"), { long: true, onStart: () => { tm = timer($("#tm"), 0, null, true); }, onUpdate: liveTx($("#tx")),
      onStop: (t, s) => { tm && tm.stop(); res.S.push({ part, q: qt, a: t || "(cevap yok)", s: Math.round(s) }); speaking(i + 1); } });
  };

  const report = async () => {
    leave(); stopSpeak();
    el.innerHTML = `${head("Deneme sonucun", "Listening ve Reading resmi tabloya göre hesaplandı; Writing ve Speaking değerlendiriliyor.")}<div id="rp">${loading("Writing ve Speaking puanlanıyor…")}</div>`;
    const lvl = S.level || "B1";
    let W = null, Sp = null;
    if (CAP.sample) {
      const wP = CAP.sample.json(`You are a certified IELTS Writing examiner. Score this IELTS Academic Writing Task 2 strictly with the official public band descriptors. Prompt: "${R.W.p}". Candidate (CEFR ${lvl}) wrote ${words(res.W.text).length} words:
"""${res.W.text || "(empty)"}"""
If under 250 words, penalise Task Response. Return ONLY JSON: {"TR":0-9,"CC":0-9,"LR":0-9,"GRA":0-9,"band":overall rounded to 0.5,"comment_tr":"2-3 sentences in Turkish","mistakes":[{"wrong":"","right":"","why_tr":""}] (max 5)}`, { cache: false, modelTier: "complex" }).catch(() => null);
      const sP = CAP.sample.json(`You are a certified IELTS Speaking examiner. Score this candidate (CEFR ${lvl}) on Fluency & Coherence, Lexical Resource and Grammatical Range & Accuracy using the official band descriptors. Answers came from speech recognition: ignore punctuation; pronunciation cannot be assessed, so do not score it.
${res.S.map((x) => `${x.part} — Q: ${x.q}\nA (${x.s}s): ${x.a}`).join("\n\n")}
Return ONLY JSON: {"FC":0-9,"LR":0-9,"GRA":0-9,"band":overall rounded to 0.5,"comment_tr":"2-3 sentences in Turkish","mistakes":[{"wrong":"","right":"","why_tr":""}] (max 5)}`, { cache: false, modelTier: "complex" }).catch(() => null);
      [W, Sp] = await Promise.all([wP, sP]);
    }
    // Claude yoksa kaba tahmin
    const estW = () => { const a = analyse(res.W.text || ""); let b = 4 + Math.min(1, a.count / 250) + (a.paras >= 4 ? 0.5 : 0) + Math.min(1, a.linkers.length / 6) + (a.div >= 45 ? 0.5 : 0); return roundBand(Math.min(7, b)); };
    const estS = () => { const t = res.S.map((x) => x.a).join(" "), a = analyse(t); let b = 4 + Math.min(1.5, a.count / 250) + Math.min(1, a.linkers.length / 5) + (a.div >= 45 ? 0.5 : 0); return roundBand(Math.min(7, b)); };
    const wb = W && +W.band ? roundBand(+W.band) : estW(), sb = Sp && +Sp.band ? roundBand(+Sp.band) : estS();
    const O = roundBand((res.L.band + res.R.band + wb + sb) / 4);
    S.mocks = (S.mocks || []).concat([{ d: today(), L: res.L.band, R: res.R.band, W: wb, S: sb, O }]).slice(-30);
    S.mockN = n + 1;
    res.wrong.forEach((x) => addMistake("Deneme " + x.s, x.q, x.r, x.w || ""));
    [W, Sp].forEach((x, i) => x && (x.mistakes || []).forEach((m) => addMistake(i ? "Deneme Speaking" : "Deneme Writing", m.wrong, m.right, m.why_tr)));
    addXP(100, "deneme", Math.round((O / 9) * 100));
    const prev = S.mocks.length > 1 ? S.mocks[S.mocks.length - 2] : null;
    const crit = (o, keys) => o ? `<div class="chips" style="margin:6px 0">${keys.map(([k, n]) => `<span class="chip">${n}: ${esc(o[k])}</span>`).join("")}</div>` : `<p class="lbl">Claude bağlantısı olmadığı için kaba tahmin.</p>`;
    const mist = (o) => o && (o.mistakes || []).length ? `<details><summary>Hatalar (${o.mistakes.length})</summary>${o.mistakes.map((m) => `<div style="margin:4px 0"><span class="bad" style="text-decoration:line-through">${esc(m.wrong)}</span> → <span class="ok"><b>${esc(m.right)}</b></span><div class="lbl">${esc(m.why_tr)}</div></div>`).join("")}</details>` : "";
    $("#rp").innerHTML = `<div class="card gauge"><div style="text-align:center;min-width:140px"><div class="lbl">Genel band</div><div class="big" style="font-size:72px;color:var(--red)">${O}</div><div class="lbl">hedef ${S.target}${prev ? ` · önceki ${prev.O}` : ""}</div></div>
        <div class="grid"><div><div class="big">${res.L.band}</div><div class="lbl">Listening · ${res.L.c}/${res.L.t}</div></div><div><div class="big">${res.R.band}</div><div class="lbl">Reading · ${res.R.c}/${res.R.t}</div></div><div><div class="big">${wb}</div><div class="lbl">Writing</div></div><div><div class="big">${sb}</div><div class="lbl">Speaking</div></div></div></div>
      <div class="card"><h3>Writing · ${wb}</h3>${crit(W, [["TR", "Task Response"], ["CC", "Coherence"], ["LR", "Lexical"], ["GRA", "Grammar"]])}${W && W.comment_tr ? `<p>${esc(W.comment_tr)}</p>` : ""}${mist(W)}</div>
      <div class="card"><h3>Speaking · ${sb}</h3>${crit(Sp, [["FC", "Fluency"], ["LR", "Lexical"], ["GRA", "Grammar"]])}${Sp && Sp.comment_tr ? `<p>${esc(Sp.comment_tr)}</p>` : ""}<p class="lbl">Telaffuz yazıya dökülmüş cevaptan ölçülemediği için puana katılmadı.</p>${mist(Sp)}</div>
      <div class="card"><h3>Listening ve Reading yanlışların (${res.wrong.length})</h3>${res.wrong.length ? res.wrong.map((x) => `<div class="q"><span class="cat">${esc(x.s)}</span> ${esc(x.q)}<div class="ok"><b>Doğru: ${esc(x.r)}</b></div>${x.w ? `<div class="lbl">${esc(x.w)}</div>` : ""}</div>`).join("") : `<p class="ok">Hiç yanlış yok!</p>`}
        <p class="lbl">Bütün yanlışlar hata defterine eklendi.</p><div class="row"><a class="btn p" href="#ilerleme">İlerleme grafiği</a><a class="btn" href="#hatalar">Hata defteri</a><a class="btn" href="#panel">Bugün</a></div></div>`;
  };
  intro();
};

// ---------- İlerleme ----------
const weekKey = (dstr) => { const d = new Date(dstr + "T00:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dkey(d); };
function lastWeeks(n) { const out = [], d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i * 7); out.push(dkey(x)); } return out; }
function svgBars(items, H = 200) {
  const W = innerWidth < 600 ? 380 : 640, P = innerWidth < 600 ? 10 : 30, max = Math.max(1, ...items.map((x) => x.v)), bw = (W - P * 2) / items.length;
  return `<svg viewBox="0 0 ${W} ${H + 30}" width="100%" role="img" aria-label="Haftalık XP">${items.map((x, i) => { const h = (x.v / max) * (H - 20), xx = P + i * bw + bw * 0.15; return `<rect x="${xx}" y="${H - h}" width="${bw * 0.7}" height="${Math.max(h, 1)}" rx="4" fill="${i === items.length - 1 ? "var(--red)" : "var(--blue)"}" opacity="${x.v ? 1 : 0.25}"/>${x.v ? `<text x="${xx + bw * 0.35}" y="${H - h - 6}" text-anchor="middle" font-size="13" fill="var(--ink)">${x.v}</text>` : ""}<text x="${xx + bw * 0.35}" y="${H + 20}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(x.l)}</text>`; }).join("")}<line x1="${P}" x2="${W - P}" y1="${H}" y2="${H}" stroke="var(--line)"/></svg>`;
}
function svgLines(labels, series, yMin, yMax, ticks, H = 220) {
  const narrow = innerWidth < 600, W = narrow ? 380 : 640, PL = narrow ? 30 : 40, PR = narrow ? 14 : 16, step = labels.length > 1 ? (W - PL - PR) / (labels.length - 1) : 0;
  const y = (v) => H - ((v - yMin) / (yMax - yMin)) * (H - 20);
  const grid = ticks.map((t) => `<line x1="${PL}" x2="${W - PR}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${PL - 8}" y="${y(t) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${t}</text>`).join("");
  const lines = series.map((s) => { const pts = s.v.map((v, i) => (v == null ? null : [PL + i * step, y(v)])); const segs = []; let cur = []; pts.forEach((p) => { if (p) cur.push(p); else if (cur.length) { segs.push(cur); cur = []; } }); if (cur.length) segs.push(cur);
    return segs.map((sg) => `<polyline fill="none" stroke="${s.c}" stroke-width="${s.w || 2.5}"${s.dash ? ' stroke-dasharray="6 6"' : ""} points="${sg.map((p) => p.join(",")).join(" ")}"/>`).join("") + (s.dash ? [] : pts.filter(Boolean)).map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${s.c}"/>`).join(""); }).join("");
  const xl = labels.map((l, i) => ((labels.length <= (narrow ? 5 : 10)) || i % 2 === 0 || i === labels.length - 1 ? `<text x="${PL + i * step}" y="${H + 20}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(l)}</text>` : "")).join("");
  return `<svg viewBox="0 0 ${W} ${H + 30}" width="100%" role="img">${grid}${lines}${xl}</svg>`;
}
const shortD = (k) => { const d = new Date(k + "T00:00:00"); return d.getDate() + "." + (d.getMonth() + 1); };
V.ilerleme = (el) => {
  const wks = lastWeeks(8);
  const xpW = wks.map((w) => ({ l: shortD(w), v: Object.entries(S.days).filter(([d]) => weekKey(d) === w).reduce((a, [, v]) => a + v, 0) }));
  const thisW = xpW[7].v, lastW = xpW[6].v;
  const days = Object.keys(S.days).filter((d) => S.days[d] > 0).sort();
  let best = 0, run = 0, prev = null;
  days.forEach((d) => { const t = new Date(d + "T00:00:00"); run = prev && (t - prev) / 864e5 === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; });
  const SKC = { speaking: "var(--red)", writing: "var(--blue)", reading: "#2f9e6b", listening: "#d9a400", telaffuz: "#9b59b6", kelime: "#e67e22", gramer: "var(--muted)" };
  const skillSeries = Object.keys(SKN).map((k) => ({ k, c: SKC[k], v: wks.map((w) => { const l = S.log.filter((x) => x.k === k && weekKey(x.d) === w); return l.length ? Math.round(l.reduce((a, b) => a + b.s, 0) / l.length) : null; }) })).filter((s) => s.v.some((v) => v != null));
  const mocks = (S.mocks || []).slice(-10);
  const start = new Date(); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 77);
  const cells = []; for (let i = 0; i < 84; i++) { const d = new Date(start); d.setDate(start.getDate() + i); cells.push(dkey(d)); }
  const heat = (v) => (!v ? "var(--line)" : v < 30 ? "color-mix(in srgb,var(--red) 35%,transparent)" : v < 90 ? "color-mix(in srgb,var(--red) 65%,transparent)" : "var(--red)");
  el.innerHTML = `${head("İlerlemen", "Haftalık çalışman, becerilerinin gidişatı ve deneme sınavı sonuçların.")}
    <div class="card"><div class="grid">
      <div><div class="big">${thisW}</div><div class="lbl">bu hafta XP ${lastW ? `<span class="${thisW >= lastW ? "ok" : "bad"}">${thisW >= lastW ? "▲" : "▼"} ${Math.abs(thisW - lastW)}</span>` : ""}</div></div>
      <div><div class="big">${streak()}</div><div class="lbl">günlük seri · en iyi ${best}</div></div>
      <div><div class="big">${days.length}</div><div class="lbl">toplam çalışma günü</div></div>
      <div><div class="big">${mocks.length ? mocks[mocks.length - 1].O : "—"}</div><div class="lbl">son deneme bandı${mocks.length > 1 ? ` · önceki ${mocks[mocks.length - 2].O}` : ""}</div></div>
    </div></div>
    <div class="card"><h3>Haftalık XP <span class="lbl">(son 8 hafta, hafta başı tarihi)</span></h3>${svgBars(xpW)}</div>
    <div class="card"><h3>Beceri puanların <span class="lbl">(haftalık ortalama %)</span></h3>
      ${skillSeries.length ? `${svgLines(wks.map(shortD), skillSeries, 0, 100, [0, 25, 50, 75, 100])}<div class="chips">${skillSeries.map((s) => `<span class="chip"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${s.c};margin-right:6px"></span>${SKN[s.k]}</span>`).join("")}</div>` : `<p class="muted">Henüz veri yok. Alıştırma yaptıkça burada haftalık gidişatın görünecek.</p>`}</div>
    <div class="card"><h3>Deneme sınavı bandların</h3>
      ${mocks.length ? `${svgLines(mocks.map((m) => shortD(m.d)), [{ c: "var(--muted)", dash: true, w: 2, v: mocks.map(() => +S.target) }, { c: "var(--ink)", w: 3.5, v: mocks.map((m) => m.O) }, { c: "#d9a400", v: mocks.map((m) => m.L) }, { c: "#2f9e6b", v: mocks.map((m) => m.R) }, { c: "var(--blue)", v: mocks.map((m) => m.W) }, { c: "var(--red)", v: mocks.map((m) => m.S) }], 3, 9, [3, 4, 5, 6, 7, 8, 9])}
        <div class="chips">${[["var(--ink)", "Genel"], ["#d9a400", "Listening"], ["#2f9e6b", "Reading"], ["var(--blue)", "Writing"], ["var(--red)", "Speaking"]].map(([c, n]) => `<span class="chip"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c};margin-right:6px"></span>${n}</span>`).join("")}<span class="chip">- - Hedef: ${S.target}</span></div>`
        : `<p class="muted">Henüz deneme sınavı yok.</p><a class="btn p" href="#deneme">İlk denemeni yap</a>`}</div>
    <div class="card"><h3>Çalışma takvimi <span class="lbl">(son 12 hafta)</span></h3>
      <div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-flow:column;grid-template-rows:repeat(7,auto);gap:4px;max-width:420px">${cells.map((d) => `<div title="${d}: ${S.days[d] || 0} XP" style="aspect-ratio:1;border-radius:4px;background:${heat(S.days[d])}${d === today() ? ";outline:2px solid var(--ink)" : ""}"></div>`).join("")}</div>
      <p class="lbl">Her kare bir gün; koyu kırmızı = çok çalışılan gün.</p></div>
    <div class="card"><h3>Seviye testi geçmişin</h3>${(S.levelHist || []).length ? `<div class="chips">${S.levelHist.map((h) => `<span class="chip">${esc(shortD(h.d))}: <b>${esc(h.l)}</b></span>`).join(" → ")}</div>` : `<p class="muted">Henüz seviye testi yok.</p>`}<p><a href="#seviye">Seviye testini yap →</a></p></div>`;
};

// =====================================================================
// ============ JAPONCA ============
// =====================================================================
const JA = () => (S.ja = S.ja || { srs: {}, kana: {}, kanji: {}, gram: {}, story: {}, lvl: "" });
const isJA = () => S.lang === "ja";
const stripF = (s) => String(s).replace(/\{([^|}]+)\|([^}]+)\}/g, "$1");
const kanaF = (s) => String(s).replace(/\{([^|}]+)\|([^}]+)\}/g, "$2");
function ruby(s, furi = true) {
  return esc(s).replace(/\{([^|}]+)\|([^}]+)\}/g, (m, k, r) => (furi ? `<ruby>${k}<rt>${r}</rt></ruby>` : k));
}
const sayJA = (t, o = {}) => speak(stripF(t), { ...o, lang: "ja" });
let KVG = null;
async function loadKVG() { if (!KVG) KVG = await fetch("kanjivg.json").then((r) => r.json()).then((d) => d.strokes).catch(() => ({})); return KVG; }
async function strokeBox(el, ch, size = 150) {
  if (!el) return;
  const K = await loadKVG(), ps = K[ch];
  if (!ps) { el.innerHTML = `<div class="jbig">${esc(ch)}</div>`; return; }
  const g = (cls, col, w) => `<g class="${cls}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ps.map((d) => `<path d="${esc(d)}"/>`).join("")}</g>`;
  el.innerHTML = `<svg viewBox="0 0 109 109" width="${size}" height="${size}" role="img" aria-label="${esc(ch)} yazılışı" style="background:var(--bg);border-radius:12px;border:1px solid var(--line)">${g("bgk", "var(--line)", 3)}${g("anim", "var(--red)", 3.5)}</svg>
    <div class="row" style="justify-content:center;margin-top:6px"><button class="btn sm" data-replay>▶ Yazılış sırası (${ps.length} çizgi)</button></div>`;
  const play = () => {
    let t = 0;
    el.querySelectorAll(".anim path").forEach((p) => {
      const L = p.getTotalLength(), dur = Math.max(0.35, L / 55);
      p.style.transition = "none"; p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.getBoundingClientRect();
      p.style.transition = `stroke-dashoffset ${dur}s linear ${t}s`; p.style.strokeDashoffset = 0; t += dur + 0.12;
    });
  };
  el.querySelector("[data-replay]").onclick = play; play();
}
function jaSrs(store, key, q) {
  const cur = store[key] || { lvl: 0 };
  const lvl = q === 2 ? Math.min(cur.lvl + 1, 5) : q === 1 ? Math.max(cur.lvl, 1) : 0;
  store[key] = { lvl, due: Date.now() + (q === 0 ? 5 * 6e4 : (BOX[lvl] || 0.01) * 864e5) };
}
const known = (store) => Object.values(store).filter((x) => x.lvl >= 2).length;
// Tüm kana listesi
const KANA_ALL = () => {
  const h = JA_HIRA.map(([c, r, m]) => ({ c, r, m, t: "h" }));
  const k = JA_HIRA.map(([c, r]) => ({ c: toKata(c), r, m: JA_KATA_TIPS[toKata(c)] || "", t: "k" }));
  const d = JA_DAKU.map(([c, r]) => ({ c, r, m: "Sesli (゛) ya da p (゜) işareti eklenmiş hece.", t: "d" })).concat(JA_DAKU.map(([c, r]) => ({ c: toKata(c), r, m: "Katakana sesli hece.", t: "d" })));
  const y = JA_YOON.map(([c, r]) => ({ c, r, m: "Küçük ゃ/ゅ/ょ ile birleşik hece.", t: "y" })).concat(JA_YOON.map(([c, r]) => ({ c: toKata(c), r, m: "Katakana birleşik hece.", t: "y" })));
  return h.concat(k, d, y);
};
// Günün 10 Japonca kelimesi (her gün aynı, sıralı)
function jaDaily() {
  const j = JA();
  if (j.daily && j.daily.date === today()) return j.daily.words.map((i) => JA_VOCAB[i]);
  let a = 77; const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const order = JA_VOCAB.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
  // Önce bilinmeyenler
  const n = dayNum(new Date()), fresh = order.filter((i) => !j.srs[JA_VOCAB[i].k]);
  const src = fresh.length >= 10 ? fresh : order, start = (n * 10) % src.length, words = [];
  for (let i = 0; i < 10; i++) words.push(src[(start + i) % src.length]);
  j.daily = { date: today(), words }; save();
  return words.map((i) => JA_VOCAB[i]);
}
const jaLog = (k, s, xp = 3) => addXP(xp, "ja-" + k, s);
const jaCount = (k) => todayCount("ja-" + k);
const langPill = () => `<button class="pill r" data-lang style="border:0;cursor:pointer">Dil: ${isJA() ? "Japonca 🇯🇵" : "İngilizce 🇬🇧"} · değiştir</button>`;
function wireLang(el) { $$("[data-lang]", el).forEach((b) => (b.onclick = () => chooseLang())); }
async function chooseLang() {
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div><h3>Hangi dili çalışmak istiyorsun?</h3><p class="lbl" style="margin-top:0">İlerlemen her iki dilde ayrı ayrı saklanır; istediğin zaman değiştirebilirsin.</p>
    <div class="grid"><button class="btn ${!isJA() ? "p" : ""}" data-l="en" style="min-height:64px;font-size:17px">🇬🇧 İngilizce (IELTS)</button><button class="btn ${isJA() ? "p" : ""}" data-l="ja" style="min-height:64px;font-size:17px">🇯🇵 Japonca</button></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-l="">Vazgeç</button></div></div>`;
  document.body.appendChild(m);
  m.onclick = (e) => { const l = e.target.closest("[data-l]"); if (!l) return; m.remove(); if (!l.dataset.l) return; S.lang = l.dataset.l; save(); renderNav(); location.hash = isJA() ? "jbugun" : "panel"; route(); };
}

// ---------- Navigasyon (dile göre) ----------
const NAV_EN = [["panel", "Panel"], ["antrenman", "Günlük antrenman"], ["deneme", "Deneme sınavı"], ["ilerleme", "İlerlemen"], ["kilit", "Kilit ekranı"], ["kurs", "Kurs"], null, ["kelime", "Kelime"], ["telaffuz", "Telaffuz"], ["gramer", "Gramer"], ["speaking", "Speaking"], ["writing", "Writing"], ["reading", "Reading"], ["listening", "Listening"], ["sesli", "Claude ile konuş"], ["sohbet", "Hazır diyaloglar"], null, ["hatalar", "Hata defteri"], ["kaynaklar", "Kaynaklar"], ["tercihler", "Tercihler"]];
const NAV_JA = [["jbugun", "Bugün"], ["kana", "Kana (hiragana · katakana)"], ["jkelime", "Kelime"], ["kanji", "Kanji"], ["jgramer", "Gramer"], ["jokuma", "Okuma · dinleme"], ["jkonus", "Konuşma"], null, ["ilerleme", "İlerlemen"], ["hatalar", "Hata defteri"], ["jkaynak", "Kaynaklar"], ["tercihler", "Tercihler"]];
const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>', book: '<path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2zM22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z"/>',
  cards: '<rect x="4" y="3" width="13" height="17" rx="2"/><path d="M8 3v17M20 7v14H8"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 6h4"/>', kana: '<path d="M6 6h12M12 3v18M7 14c3 0 6 2 10 6"/>', talk: '<path d="M4 5h16v11H9l-5 4z"/>',
};
const BN_EN = [["panel", "Bugün", "home"], ["kurs", "Kurs", "book"], ["kelime", "Kelime", "cards"], ["pratik", "Pratik", "grid"], ["kilit", "Kilit", "phone"]];
const BN_JA = [["jbugun", "Bugün", "home"], ["kana", "Kana", "kana"], ["jkelime", "Kelime", "cards"], ["jpratik", "Pratik", "grid"], ["jkonus", "Konuşma", "talk"]];
function renderNav() {
  const nav = $("#navlinks"), bn = $("#bnav");
  if (nav) nav.innerHTML = (isJA() ? NAV_JA : NAV_EN).map((x) => (x ? `<a href="#${x[0]}" data-v="${x[0]}"><span class="d"></span>${x[1]}</a>` : `<div class="grp">${isJA() ? "Diğer" : "—"}</div>`)).join("") + `<a href="#ogretmen" data-v="ogretmen" id="navT" ${ACC.owner ? "" : "hidden"}><span class="d"></span>Öğretmen paneli</a><a href="#" id="navLang"><span class="d"></span>${isJA() ? "🇬🇧 İngilizceye geç" : "🇯🇵 Japoncaya geç"}</a>`;
  if (bn) bn.innerHTML = (isJA() ? BN_JA : BN_EN).map(([h, n, i]) => `<a href="#${h}" data-v="${h}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${ICON[i]}</svg>${n}</a>`).join("");
  const nl = $("#navLang"); if (nl) nl.onclick = (e) => { e.preventDefault(); chooseLang(); };
  const b = $(".brand"); if (b) b.innerHTML = `D.Ö.<b>K</b><small>${isJA() ? "Japonca" : "İngilizce · IELTS"}</small>`;
}

// ---------- Japonca: Bugün ----------
const JSTEPS = () => {
  const j = JA(), hiraKnown = JA_HIRA.filter(([c]) => (j.kana[c] || {}).lvl >= 2).length, kataKnown = JA_HIRA.filter(([c]) => (j.kana[toKata(c)] || {}).lvl >= 2).length;
  const st = [];
  if (hiraKnown < 40) st.push({ k: "kana", n: 10, t: "Hiragana: yeni harfler + test", d: `${hiraKnown}/46 hiragana öğrenildi`, go: "kana" });
  else if (kataKnown < 40) st.push({ k: "kana", n: 10, t: "Katakana: yeni harfler + test", d: `${kataKnown}/46 katakana öğrenildi`, go: "kana" });
  st.push({ k: "daily", n: 10, t: "Günün 10 Japonca kelimesi", d: "Sesli kartlar, aralıklı tekrar", go: "jdaily" });
  if (S.goal >= 30 || hiraKnown >= 40) st.push({ k: "gram", n: 1, t: "Gramer: 1 ders", d: `${Object.keys(j.gram).length}/${JA_GRAMMAR.length} ders bitti`, go: "jgramer" });
  st.push({ k: "shadow", n: 3, t: "Dinle ve tekrar et: 3 cümle", d: "Telaffuz ve akıcılık", go: "jkonus" });
  if (S.goal >= 30) st.push({ k: "read", n: 1, t: "Okuma-dinleme: 1 hikâye", d: "Anlaşılır girdi", go: "jokuma" });
  if (S.goal >= 45) st.push({ k: "kanji", n: 5, t: "Kanji: 5 tekrar", d: `${known(j.kanji)}/${JA_KANJI.length} kanji`, go: "kanji" });
  if (S.goal >= 45) st.push({ k: "chat", n: 5, t: "Claude ile Japonca sohbet: 5 mesaj", d: "Konuşma pratiği", go: "jkonus-ai" });
  return st;
};
let nextJCards = null, jkonusAI = false;
function jGo(g) {
  if (g === "jdaily") { nextJCards = jaDaily(); go("jkelime"); }
  else if (g === "jkonus-ai") { jkonusAI = true; go("jkonus"); }
  else go(g);
}
V.jbugun = (el) => {
  const j = JA(), steps = JSTEPS(), doneN = steps.filter((s) => jaCount(s.k) >= s.n).length, nxt = steps.find((s) => jaCount(s.k) < s.n);
  const words = jaDaily(), xpToday = S.days[today()] || 0;
  const kanaK = known(j.kana), vocK = known(j.srs), kanjiK = known(j.kanji);
  el.innerHTML = `${head("今日は · Bugün", `${langPill()} · <a class="pill" href="#tercihler">Profil: ${esc(profName(curProf()))}</a> · ${esc(trDate())}`)}
    <div class="card sheet"><div class="step">Sıradaki görevin</div><div class="lbl">${doneN}/${steps.length} adım · ${xpToday} XP bugün · ${streak()} gün seri</div>
      <div class="ring" style="margin:8px 0 12px"><div style="width:${(doneN / steps.length) * 100}%"></div></div>
      ${nxt ? `<h3 style="margin-bottom:4px">${esc(nxt.t)}</h3><p class="lbl" style="margin-top:0">${esc(nxt.d)} · ${Math.min(jaCount(nxt.k), nxt.n)}/${nxt.n}</p><button class="btn p" data-jg="${nxt.go}" style="min-height:52px;font-size:17px">Başla</button>`
        : `<h3>Bugünkü Japonca antrenmanı tamam! よくできました!</h3><p style="margin-top:0">Harika iş. İstersen bir hikâye daha oku ya da Claude ile sohbet et.</p>`}
      <details style="margin-top:12px"><summary>Bugünün planı (${steps.length} adım)</summary>${steps.map((s, i) => { const c = Math.min(jaCount(s.k), s.n), ok = c >= s.n; return `<div class="chk"><span class="num ${ok ? "done" : ""}" style="width:32px;height:32px">${ok ? "✓" : i + 1}</span><div><b>${esc(s.t)}</b><div class="lbl">${esc(s.d)} · ${c}/${s.n}</div></div><button class="btn sm ${ok ? "" : "p"}" data-jg="${s.go}">${ok ? "Tekrar" : "Başla"}</button></div>`; }).join("")}</details></div>
    <div class="card sheet"><div class="row sp"><h3 style="margin:0">Günün 10 kelimesi</h3><button class="btn sm" id="jall">Hepsini dinle</button></div>
      ${words.map((v, i) => `<div class="dw"><div><span class="cat">${esc(v.cat)}</span><b class="jp" style="font-size:19px">${esc(v.k)}</b> ${v.k !== v.r ? `<span class="lbl jp">${esc(v.r)}</span>` : ""} <span class="lbl">${esc(v.ro)}</span><div>${esc(v.tr)}</div></div><button class="btn sm" data-jw="${i}" aria-label="Dinle">▶</button></div>`).join("")}
      <div class="row" style="margin-top:12px"><button class="btn p" data-jg="jdaily">Kartlarla çalış</button></div></div>
    <div class="card"><h3>Japonca ilerlemen</h3><div class="grid">
      <div><div class="big">${kanaK}<span class="lbl">/${KANA_ALL().length}</span></div><div class="lbl">kana</div></div>
      <div><div class="big">${vocK}<span class="lbl">/${JA_VOCAB.length}</span></div><div class="lbl">kelime</div></div>
      <div><div class="big">${kanjiK}<span class="lbl">/${JA_KANJI.length}</span></div><div class="lbl">kanji</div></div>
      <div><div class="big">${Object.keys(j.gram).length}<span class="lbl">/${JA_GRAMMAR.length}</span></div><div class="lbl">gramer dersi</div></div>
      <div><div class="big">${Object.keys(j.story).length}<span class="lbl">/${JA_STORIES.length}</span></div><div class="lbl">hikâye</div></div>
    </div><p class="lbl">Yöntem: önce kana, sonra sesli kelime kartları (aralıklı tekrar), kanjiyi kelimelerin içinde öğrenme, bol okuma-dinleme ve ilk günden dinle-tekrar et.</p></div>`;
  wireLang(el);
  $$("[data-jg]", el).forEach((b) => (b.onclick = () => jGo(b.dataset.jg)));
  $$("[data-jw]", el).forEach((b) => (b.onclick = () => { const v = words[b.dataset.jw]; sayJA(v.k === v.r ? v.k : v.k); }));
  $("#jall").onclick = () => speakLines(words.map((v) => ({ text: stripF(v.k) })), 0.9, "ja");
};

// ---------- Kana ----------
V.kana = (el) => {
  el.innerHTML = `${head("Kana", "Japonca yazının temeli: 46 hiragana (Japonca kelimeler) ve 46 katakana (yabancı kelimeler). Her harfe dokun: yazılış sırası, ses ve hafıza ipucu. Önce “Yeni 5 harf öğren”, sonra test.")}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el), j = JA();
  const all = KANA_ALL();
  const col = (c) => { const l = (j.kana[c] || {}).lvl || 0; return l >= 3 ? "var(--ok-soft)" : l >= 1 ? "var(--blue-soft)" : "var(--bg)"; };
  const grid = (items) => `<div class="kgrid">${items.map((x) => `<button class="kcell" data-c="${esc(x.c)}" style="background:${col(x.c)}"><span class="jp">${esc(x.c)}</span><small>${esc(x.r)}</small></button>`).join("")}</div>`;
  const detail = (x) => {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div style="text-align:center"><div id="sk"></div><div class="big" style="margin-top:6px">${esc(x.r)}</div><p>${esc(x.m)}</p><div class="row" style="justify-content:center"><button class="btn" data-s>▶ Dinle</button><button class="btn p" data-x>Kapat</button></div></div>`;
    document.body.appendChild(m); strokeBox($("#sk", m), x.c.length === 1 ? x.c : x.c[0]); sayJA(x.c);
    m.onclick = (e) => { if (e.target.closest("[data-s]")) sayJA(x.c); if (e.target.closest("[data-x]") || e.target === m) m.remove(); };
  };
  const learn = (set) => {
    const fresh = set.filter((x) => !j.kana[x.c]).slice(0, 5);
    const batch = fresh.length ? fresh : shuffle(set).slice(0, 5);
    let i = 0;
    const show = () => {
      if (i >= batch.length) return quiz(batch, true);
      const x = batch[i];
      box.innerHTML = `<div class="card sheet" style="text-align:center"><div class="lbl">Yeni harf ${i + 1}/${batch.length}</div><div id="sk" style="display:flex;flex-direction:column;align-items:center;margin:8px 0"></div>
        <div class="big">${esc(x.r)}</div><p style="max-width:420px;margin:8px auto">${esc(x.m)}</p>
        <div class="row" style="justify-content:center"><button class="btn" id="ls">▶ Dinle</button><button class="btn p" id="nx">${i + 1 < batch.length ? "Sonraki harf" : "Şimdi test et"}</button></div>
        <p class="lbl">İpucu: parmağınla ekranda ya da kâğıtta 2-3 kez yaz.</p></div>`;
      strokeBox($("#sk", box), x.c.length === 1 ? x.c : x.c[0], 170); sayJA(x.c);
      $("#ls").onclick = () => sayJA(x.c); $("#nx").onclick = () => { i++; show(); };
    };
    show();
  };
  const quiz = (pool, isNew) => {
    const qs = shuffle(pool.length >= 10 ? shuffle(pool).slice(0, 10) : pool.concat(shuffle(pool)).slice(0, Math.max(pool.length * 2, 6)));
    let n = 0, c = 0;
    const others = (x) => shuffle(all.filter((y) => y.t === x.t && y.r !== x.r)).slice(0, 3);
    const ask = () => {
      if (n >= qs.length) { box.innerHTML = `<div class="card sheet"><div class="big">${c}/${qs.length}</div><p>${c / qs.length >= 0.8 ? "Harika! すごい!" : "Biraz daha tekrar edelim."}</p><div class="row"><button class="btn p" id="again">${isNew ? "5 yeni harf daha" : "Yeni test"}</button><button class="btn" id="back">Tabloya dön</button></div></div>`; $("#again").onclick = () => (isNew ? learn(curSet()) : quiz(curSet().filter((x) => j.kana[x.c]), false)); $("#back").onclick = () => draw(cur); return; }
      const x = qs[n], type = n % 3, opts = shuffle([x, ...others(x)]);
      box.innerHTML = `<div class="card sheet"><div class="lbl">Soru ${n + 1}/${qs.length} · ${["Okunuşu hangisi?", "Duyduğun hangisi?", "Okunuşunu yaz"][type]}</div>
        <div class="jbig">${type === 1 ? `<button class="btn" id="pl" style="font-size:20px">▶ Tekrar dinle</button>` : esc(x.c)}</div>
        ${type === 2 ? `<div class="row" style="justify-content:center"><input type="text" id="ti" autocomplete="off" autocapitalize="off" placeholder="romaji (ör. ka)" style="width:160px;text-align:center"><button class="btn p" id="ok">Kontrol</button></div>` : `<div class="grid">${opts.map((o, k) => `<button class="btn ${type === 1 ? "jp" : ""}" data-k="${k}" style="font-size:${type === 1 ? 26 : 18}px">${esc(type === 1 ? o.c : o.r)}</button>`).join("")}</div>`}
        <div id="fb" style="margin-top:10px"></div></div>`;
      if (type === 1) { sayJA(x.c); $("#pl").onclick = () => sayJA(x.c); }
      const done = (ok) => {
        if (ok) c++; jaSrs(j.kana, x.c, ok ? 2 : 0); jaLog("kana", ok ? 100 : 0, ok ? 2 : 1);
        if (!ok) addMistake("Kana", x.c, x.r, x.m);
        $("#fb").innerHTML = `<p class="${ok ? "ok" : "bad"}">${ok ? "Doğru!" : "Yanlış."} <span class="jp" style="font-size:22px">${esc(x.c)}</span> = <b>${esc(x.r)}</b></p><button class="btn p" id="nq">Sonraki</button>`;
        if (!ok) sayJA(x.c);
        $("#nq").onclick = () => { n++; ask(); };
      };
      if (type === 2) { const f = () => done($("#ti").value.trim().toLowerCase() === x.r); $("#ok").onclick = f; $("#ti").onkeydown = (e) => e.key === "Enter" && f(); $("#ti").focus(); }
      else $$("[data-k]", box).forEach((b) => (b.onclick = () => { $$("[data-k]", box).forEach((y) => (y.disabled = true)); done(opts[b.dataset.k] === x); }));
    };
    ask();
  };
  let cur = "h";
  const curSet = () => all.filter((x) => x.t === cur);
  const draw = (k) => {
    cur = k; const set = curSet(), kn = set.filter((x) => (j.kana[x.c] || {}).lvl >= 2).length;
    box.innerHTML = `<div class="card"><div class="row sp"><b>${kn}/${set.length} öğrenildi</b><div class="row"><button class="btn p" id="ln">Yeni 5 harf öğren</button><button class="btn" id="qz" ${Object.keys(j.kana).some((c) => set.some((x) => x.c === c)) ? "" : "disabled"}>Test (öğrendiklerimden)</button></div></div>
      <div class="meter" style="margin:10px 0"><div style="width:${(kn / set.length) * 100}%"></div></div>${grid(set)}
      <p class="lbl">Renkler: gri = yeni · mavi = öğreniliyor · yeşil = öğrenildi. Bir harfe dokun: yazılış ve ses.</p></div>`;
    $$("[data-c]", box).forEach((b) => (b.onclick = () => detail(set.find((x) => x.c === b.dataset.c))));
    $("#ln").onclick = () => learn(set);
    $("#qz").onclick = () => quiz(set.filter((x) => j.kana[x.c]), false);
  };
  tabs($("#t", el), [["h", "Hiragana"], ["k", "Katakana"], ["d", "Sesli heceler (が, ぱ…)"], ["y", "Birleşik (きゃ…)"]], "h", draw);
  draw("h");
};

// ---------- Japonca kelime ----------
V.jkelime = (el) => {
  const j = JA();
  el.innerHTML = `${head("Kelime (単語)", "Temel N5 kelimeleri: sesli kartlar, örnek cümleler ve aralıklı tekrar. Kelimeyi önce duy, sonra sesli tekrar et.")}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el);
  const isDueJ = (v) => (j.srs[v.k] ? j.srs[v.k].due <= Date.now() : false);
  const cards = (list) => {
    const due = list || nextJCards || shuffle(JA_VOCAB.filter(isDueJ)).slice(0, 15).concat(jaDaily().filter((v) => !j.srs[v.k])).slice(0, 15);
    nextJCards = null;
    if (!due.length) { box.innerHTML = `<div class="card sheet"><h3>Tekrar bekleyen kelime yok</h3><p>Günün kelimelerini çalış ya da bir kategori seç.</p><button class="btn p" id="dd">Günün 10 kelimesi</button></div>`; $("#dd").onclick = () => cards(jaDaily()); return; }
    let i = 0; const dailySet = new Set(jaDaily().map((v) => v.k));
    const show = () => {
      if (i >= due.length) { box.innerHTML = `<div class="card sheet"><h3>Oturum bitti · お疲れさま!</h3><p>${due.length} kelime çalışıldı.</p><button class="btn p" id="ag">Devam et</button></div>`; $("#ag").onclick = () => cards(); return; }
      const v = due[i], lv = (j.srs[v.k] || {}).lvl || 0;
      box.innerHTML = `<div class="card sheet" style="text-align:center"><div class="row sp"><span class="pill">${esc(v.cat)}</span><span class="lbl">${i + 1}/${due.length} · seviye ${lv}/5</span></div>
        <div class="jbig">${esc(v.k)}</div>${v.k !== v.r ? `<div class="lbl jp" style="font-size:18px">${esc(v.r)}</div>` : ""}<div style="font-size:17px;margin-top:2px">Okunuşu: <b>${esc(v.ro)}</b></div>
        <div class="row" style="justify-content:center;margin-top:10px"><button class="btn" id="h">▶ Dinle</button><button class="btn" id="hs">🐢 Yavaş</button><button class="btn p" id="say">Söyle</button><span id="sr"></span></div>
        <div id="back" hidden style="margin-top:14px"><div style="font-size:22px;margin:4px 0">${esc(v.tr)}</div>
          <p class="jp" style="font-size:19px;margin-bottom:2px">${ruby(v.ex)} <button class="btn sm" id="he">▶</button></p><p class="muted" style="margin-top:0">${esc(v.exTr)}</p></div>
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="rv">Anlamını göster</button></div>
        <div class="row" id="gr" hidden style="justify-content:center;margin-top:12px"><button class="btn" data-g="0">Bilmiyordum</button><button class="btn" data-g="1">Zorlandım</button><button class="btn p" data-g="2">Biliyordum</button></div></div>`;
      sayJA(v.k);
      $("#h").onclick = () => sayJA(v.k); $("#hs").onclick = () => sayJA(v.k, { rate: 0.7 }); $("#he").onclick = () => sayJA(v.ex);
      recButton($("#say"), { lang: "ja-JP", onStop: (t) => { const sc = jaScore(t, v.k, v.r, v.ro); $("#sr").innerHTML = sc >= 70 ? `<span class="ok">✓ Anlaşıldı</span>` : `<span class="bad">Duyulan: ${esc(t || "…")}</span>`; } });
      $("#rv").onclick = () => { $("#back").hidden = false; $("#gr").hidden = false; $("#rv").hidden = true; };
      if (!j.srs[v.k]) $("#rv").click();
      $$("[data-g]", box).forEach((b) => (b.onclick = () => { const q = +b.dataset.g; jaSrs(j.srs, v.k, q); jaLog(dailySet.has(v.k) ? "daily" : "kelime", [20, 60, 100][q], q === 2 ? 4 : 2); if (q === 0) addMistake("Japonca kelime", v.k + (v.k !== v.r ? " (" + v.r + ")" : ""), v.tr, v.ro); i++; show(); }));
    };
    show();
  };
  const cats = () => {
    box.innerHTML = `<div class="tiles">${Object.keys(JA_VOCAB_SETS).map((c) => { const l = JA_VOCAB_SETS[c], kn = l.filter(([k]) => (j.srs[k] || {}).lvl >= 2).length; return `<a class="tile" href="#" data-c="${esc(c)}"><b>${esc(c)}</b><span>${kn}/${l.length} öğrenildi</span></a>`; }).join("")}</div>`;
    $$("[data-c]", box).forEach((a) => (a.onclick = (e) => { e.preventDefault(); const set = JA_VOCAB.filter((v) => v.cat === a.dataset.c); $$("#t button", el).forEach((b) => b.classList.toggle("on", b.dataset.k === "c")); cards(shuffle(set).slice(0, 12)); }));
  };
  const test = () => {
    const pool = JA_VOCAB.filter((v) => j.srs[v.k]).length >= 8 ? JA_VOCAB.filter((v) => j.srs[v.k]) : JA_VOCAB;
    const qs = shuffle(pool).slice(0, 10); let n = 0, c = 0;
    const ask = () => {
      if (n >= qs.length) { jaLog("kelime", c * 10, c * 2); box.innerHTML = `<div class="card sheet"><div class="big">${c}/10</div><button class="btn p" id="re">Yeni test</button></div>`; $("#re").onclick = test; return; }
      const v = qs[n], type = n % 3, opts = shuffle([v, ...shuffle(JA_VOCAB.filter((x) => x !== v)).slice(0, 3)]);
      box.innerHTML = `<div class="card sheet"><div class="lbl">Soru ${n + 1}/10 · ${["Anlamı ne?", "Duyduğun kelimenin anlamı?", "Japoncası hangisi?"][type]}</div>
        <div class="jbig" style="font-size:${type === 2 ? 26 : 44}px">${type === 0 ? esc(v.k) : type === 1 ? `<button class="btn" id="pl">▶ Tekrar dinle</button>` : esc(v.tr)}</div>
        <div class="grid">${opts.map((o, k) => `<button class="btn ${type === 2 ? "jp" : ""}" data-k="${k}" style="font-size:${type === 2 ? 20 : 16}px">${esc(type === 2 ? o.k : o.tr)}</button>`).join("")}</div><div id="fb" style="margin-top:10px"></div></div>`;
      if (type === 1) { sayJA(v.k); $("#pl").onclick = () => sayJA(v.k); }
      $$("[data-k]", box).forEach((b) => (b.onclick = () => {
        const ok = opts[b.dataset.k] === v; if (ok) c++; else { jaSrs(j.srs, v.k, 0); addMistake("Japonca kelime", v.k, v.tr, v.ro); }
        $$("[data-k]", box).forEach((x) => { x.disabled = true; if (opts[x.dataset.k] === v) x.style.borderColor = "var(--ok)"; });
        $("#fb").innerHTML = `<p class="${ok ? "ok" : "bad"}">${ok ? "Doğru" : "Yanlış"} — <span class="jp">${esc(v.k)}</span> (${esc(v.ro)}) = ${esc(v.tr)}</p><button class="btn p" id="nq">Sonraki</button>`;
        $("#nq").onclick = () => { n++; ask(); };
      }));
    };
    ask();
  };
  const list = () => {
    box.innerHTML = `<div class="card"><input type="text" id="f" placeholder="Ara (Türkçe, romaji ya da Japonca)…" style="width:100%;margin-bottom:10px"><div class="scroll"><table class="data stack"><thead><tr><th>Japonca</th><th>Okunuş</th><th>Anlam</th><th></th></tr></thead><tbody id="tb"></tbody></table></div></div>`;
    const d = (q = "") => { $("#tb").innerHTML = JA_VOCAB.filter((v) => (v.k + v.r + v.ro + v.tr).toLowerCase().includes(q.toLowerCase())).map((v, i) => `<tr><td class="jp" style="font-size:18px">${esc(v.k)}</td><td><span class="jp">${esc(v.r)}</span><br><span class="lbl">${esc(v.ro)}</span></td><td>${esc(v.tr)}</td><td><button class="btn sm" data-s="${esc(v.k)}">▶</button></td></tr>`).join(""); $$("[data-s]", box).forEach((b) => (b.onclick = () => sayJA(b.dataset.s))); };
    $("#f").oninput = (e) => d(e.target.value); d();
  };
  tabs($("#t", el), [["k", "Kartlar"], ["c", "Kategoriler"], ["q", "Test"], ["l", "Liste"]], "k", (k) => ({ k: () => cards(), c: cats, q: test, l: list })[k]());
  cards();
};

// ---------- Kanji ----------
V.kanji = (el) => {
  const j = JA();
  el.innerHTML = `${head("Kanji (漢字)", `JLPT N5'in temel ${JA_KANJI.length} kanjisi. Her kanji: anlamı, okunuşları, hafıza ipucu, yazılış sırası ve bildiğin kelimelerdeki kullanımı.`)}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el);
  const col = (c) => { const l = (j.kanji[c] || {}).lvl || 0; return l >= 3 ? "var(--ok-soft)" : l >= 1 ? "var(--blue-soft)" : "var(--bg)"; };
  const detail = (K) => {
    const [c, on, kun, tr, mn, ex] = K;
    box.innerHTML = `<div class="card sheet"><p style="margin-top:0"><a href="#" id="bk">← Kanji tablosu</a></p><div class="two"><div style="display:flex;flex-direction:column;align-items:center"><div id="sk"></div></div>
      <div><div class="big" style="font-size:32px">${esc(tr)}</div><p><b>On'yomi:</b> <span class="jp">${esc(on)}</span> · <b>Kun'yomi:</b> <span class="jp">${esc(kun)}</span></p>
      <div class="fb" style="margin-top:6px"><b>Hafıza ipucu:</b> ${esc(mn)}</div><p><b>Kelimelerde:</b><br><span class="jp" style="font-size:18px">${esc(ex)}</span></p>
      <div class="row"><button class="btn" id="ls">▶ Örnekleri dinle</button><button class="btn" data-g="0">Bilmiyorum</button><button class="btn p" data-g="2">Biliyorum</button></div></div></div></div>`;
    strokeBox($("#sk", box), c, 190);
    $("#bk").onclick = (e) => { e.preventDefault(); grid(); };
    $("#ls").onclick = () => sayJA(ex.split("·").map((s) => (s.match(/\(([^)]+)\)/) || [])[1] || "").join("、"));
    $$("[data-g]", box).forEach((b) => (b.onclick = () => { jaSrs(j.kanji, c, +b.dataset.g); jaLog("kanji", b.dataset.g === "2" ? 100 : 30, 2); toast(b.dataset.g === "2" ? "Kaydedildi." : "Tekrar listesine eklendi."); grid(); }));
  };
  const grid = () => {
    const kn = known(j.kanji);
    box.innerHTML = `<div class="card"><div class="row sp"><b>${kn}/${JA_KANJI.length} öğrenildi</b><button class="btn p" id="qz">Test</button></div><div class="meter" style="margin:10px 0"><div style="width:${(kn / JA_KANJI.length) * 100}%"></div></div>
      <div class="kgrid">${JA_KANJI.map((K, i) => `<button class="kcell" data-i="${i}" style="background:${col(K[0])}"><span class="jp">${esc(K[0])}</span><small>${esc(K[3].split(" / ")[0])}</small></button>`).join("")}</div></div>`;
    $$("[data-i]", box).forEach((b) => (b.onclick = () => detail(JA_KANJI[b.dataset.i])));
    $("#qz").onclick = quiz;
  };
  const quiz = () => {
    const qs = shuffle(JA_KANJI).slice(0, 10); let n = 0, c = 0;
    const ask = () => {
      if (n >= qs.length) { box.innerHTML = `<div class="card sheet"><div class="big">${c}/10</div><div class="row"><button class="btn p" id="re">Yeni test</button><button class="btn" id="bk">Tabloya dön</button></div></div>`; $("#re").onclick = quiz; $("#bk").onclick = grid; return; }
      const K = qs[n], rev = n % 2, opts = shuffle([K, ...shuffle(JA_KANJI.filter((x) => x !== K)).slice(0, 3)]);
      box.innerHTML = `<div class="card sheet"><div class="lbl">Soru ${n + 1}/10 · ${rev ? "Bu anlamın kanjisi hangisi?" : "Bu kanjinin anlamı ne?"}</div>
        <div class="jbig" style="font-size:${rev ? 28 : 64}px">${esc(rev ? K[3] : K[0])}</div>
        <div class="grid">${opts.map((o, k) => `<button class="btn ${rev ? "jp" : ""}" data-k="${k}" style="font-size:${rev ? 30 : 16}px">${esc(rev ? o[0] : o[3])}</button>`).join("")}</div><div id="fb" style="margin-top:10px"></div></div>`;
      $$("[data-k]", box).forEach((b) => (b.onclick = () => {
        const ok = opts[b.dataset.k] === K; if (ok) c++; jaSrs(j.kanji, K[0], ok ? 2 : 0); jaLog("kanji", ok ? 100 : 0, ok ? 2 : 1);
        if (!ok) addMistake("Kanji", K[0], K[3], K[4]);
        $$("[data-k]", box).forEach((x) => { x.disabled = true; if (opts[x.dataset.k] === K) x.style.borderColor = "var(--ok)"; });
        $("#fb").innerHTML = `<p class="${ok ? "ok" : "bad"}">${ok ? "Doğru" : "Yanlış"} — <span class="jp">${esc(K[0])}</span> = ${esc(K[3])} · ${esc(K[4])}</p><button class="btn p" id="nq">Sonraki</button>`;
        $("#nq").onclick = () => { n++; ask(); };
      }));
    };
    ask();
  };
  tabs($("#t", el), [["g", "Kanji tablosu"], ["q", "Test"]], "g", (k) => (k === "q" ? quiz() : grid()));
  grid(); loadKVG();
};

// ---------- Japonca gramer ----------
V.jgramer = (el) => {
  const j = JA();
  const list = () => {
    el.innerHTML = `${head("Gramer (文法)", `JLPT N5 seviyesinin ${JA_GRAMMAR.length} temel konusu, Türkçe anlatımla. Japonca cümle yapısı Türkçeye çok benzer: özne başta, fiil sonda!`)}
      <div class="card">${JA_GRAMMAR.map((g, i) => { const d = j.gram[i] != null; return `<div class="unit"><div class="num ${d ? "done" : ""}">${d ? "✓" : i + 1}</div><div><b class="jp">${esc(g.t)}</b>${d ? ` <span class="pill">%${j.gram[i]}</span>` : ""}<div class="lbl">${g.e.length + ((typeof JA_GX !== "undefined" && JA_GX[i]) ? JA_GX[i].e.length : 0)} örnek · ${g.q.length + ((typeof JA_GX !== "undefined" && JA_GX[i]) ? JA_GX[i].q.length : 0)} soru · sesli tekrar</div></div><button class="btn ${!d && JA_GRAMMAR.findIndex((_, k) => j.gram[k] == null) === i ? "p" : ""}" data-i="${i}">${d ? "Tekrar et" : "Aç"}</button></div>`; }).join("")}</div>`;
    $$("[data-i]", el).forEach((b) => (b.onclick = () => lesson(+b.dataset.i)));
  };
  const lesson = (i) => {
    const g0 = JA_GRAMMAR[i], gx = (typeof JA_GX !== "undefined" && JA_GX[i]) || { e: [], q: [] };
    const g = { t: g0.t, x: g0.x, e: g0.e.concat(gx.e), q: g0.q.concat(gx.q) };
    j.gstep = j.gstep || {};
    let ok = 0, n = 0;
    const listen = shuffle(g.e).slice(0, 5), trs = g.e.map((x) => x[2]);
    el.innerHTML = `<div class="row sp"><a href="#" id="bk">← Dersler</a><select id="jsel" style="max-width:62%">${JA_GRAMMAR.map((x, k) => `<option value="${k}" ${k === i ? "selected" : ""}>${j.gram[k] != null ? "✓ " : ""}${k + 1}. ${esc(x.t)}</option>`).join("")}</select></div>
      ${head(`<span class="jp">${esc(g.t)}</span>`, `Ders ${i + 1}/${JA_GRAMMAR.length}` + (j.gram[i] != null ? ` · <b>tamamlandı (%${j.gram[i]})</b> — tekrar çalışabilirsin` : ""))}
      ${stepHead()}<div id="jz"></div>`;
    const z = $("#jz");
    z.innerHTML = `
      <div class="card sheet"><div class="step">Anlatım</div><p class="pre" style="margin-top:0">${esc(g.x)}</p>
        <div class="fb"><h4>Romaji nasıl okunur?</h4>Romaji (Latin harfli yazım) neredeyse Türkçe gibi okunur. Farklar: <b>sh</b> = ş, <b>ch</b> = ç, <b>j</b> = c, <b>y</b> = y, <b>ō / ū</b> uzun o / u. <b>wa</b> “va” değil “wa” (dudaklar yuvarlak). Kelime sonundaki <b>u</b> çoğu zaman çok hafif söylenir: desu → “des”.</div></div>
      <div class="card"><div class="row sp"><div class="step">Örnek cümleler</div><label class="row lbl"><input type="checkbox" id="rm" checked> romaji</label></div><p class="lbl">Her cümleyi ▶ ile dinle; anlamına bakarak yüksek sesle tekrar et.</p>
        ${g.e.map(([ja, ro, tr], k) => `<div class="q"><div class="jp" style="font-size:20px">${ruby(ja)} <button class="btn sm" data-s="${k}">▶</button> <button class="btn sm" data-ss="${k}">🐢</button></div><div class="lbl rom">${esc(ro)}</div><div class="muted">${esc(tr)}</div></div>`).join("")}</div>
      <div class="card"><div class="step">Dinle ve anla</div><p class="lbl">Cümleyi dinle (yazıya bakmadan), Türkçe anlamını seç.</p><div id="jlq"></div></div>
      <div class="card"><div class="step">Sesli tekrar</div><p class="lbl">Dinle, sonra 🎤 ile sen söyle. Benzerlik puanı çıkar.</p>
        ${g.e.slice(0, 5).map(([ja, ro, tr], k) => `<div class="q"><div class="jp" style="font-size:19px">${ruby(ja)} <button class="btn sm" data-s="${k}">▶</button></div><div class="lbl">${esc(ro)} · ${esc(tr)}</div><div class="row" style="margin-top:6px"><button class="btn sm p" data-r="${k}">🎤 Söyle</button><span data-rs="${k}"></span></div></div>`).join("")}</div>
      <div class="card"><div class="step">Alıştırma</div><div id="jex"></div><b id="sc"></b></div>
      <div class="card"><div class="step">Bitiş</div><p id="jreq"></p>
        <div class="row">${i > 0 ? `<button class="btn" id="pv">← Önceki ders</button>` : ""}${i + 1 < JA_GRAMMAR.length ? `<button class="btn p" id="nx">Sonraki ders →</button>` : ""}<button class="btn" id="bk2">Ders listesi</button></div></div>`;
    const total = listen.length + g.q.length;
    const upd = () => { $("#jreq").innerHTML = j.gram[i] != null && n < total ? `Bu ders daha önce tamamlandı (%${j.gram[i]}). Tekrar çözdükçe skorun güncellenir.` : n < total ? `Tamamlamak için dinleme ve alıştırma sorularının hepsini çöz (${n}/${total}).` : `<b class="ok">Ders tamamlandı · %${j.gram[i]}</b> — istediğin zaman geri dönüp tekrar çalışabilirsin.`; };
    const ans = (r, x) => {
      n++; if (r) ok++; else if (x.mist) addMistake("Japonca gramer", x.mist[0], x.mist[1], x.mist[2]);
      $("#sc").textContent = `${ok}/${n} doğru`;
      if (n === total) { j.gram[i] = Math.round((ok / n) * 100); jaLog("gram", j.gram[i], 20); toast(`Ders tamamlandı · %${j.gram[i]}`); }
      upd();
    };
    mcqBlock($("#jlq"), listen.map(([ja, ro, tr]) => ({ q: "Bu cümle ne demek?", play: () => sayJA(ja), ...optsFrom(tr, trs), why: ro })), ans);
    mcqBlock($("#jex"), g.q.map(([q, o, a, w]) => ({ q, o: o.split("|"), a, why: w, jp: true, mist: [q, o.split("|")[a], w] })), ans);
    upd();
    const back = (e) => { if (e) e.preventDefault(); leave(); list(); };
    $("#bk").onclick = back; $("#bk2").onclick = back;
    $("#jsel").onchange = (e) => { leave(); lesson(+e.target.value); };
    $("#rm").onchange = (e) => $$(".rom", el).forEach((r) => (r.hidden = !e.target.checked));
    $$("[data-s]", z).forEach((b) => (b.onclick = () => sayJA(g.e[b.dataset.s][0])));
    $$("[data-ss]", z).forEach((b) => (b.onclick = () => sayJA(g.e[b.dataset.ss][0], { rate: 0.7 })));
    $$("[data-r]", z).forEach((b) => { const [ja, ro] = g.e[b.dataset.r]; recButton(b, { lang: "ja-JP", onStop: (t) => { const sc = jaScore(t, ja, kanaF(ja), ro); $(`[data-rs="${b.dataset.r}"]`, z).innerHTML = sc >= 70 ? `<span class="ok">✓ %${sc}</span>` : `<span class="bad">Duyulan: ${esc(t || "…")} · %${sc}</span>`; jaLog("shadow", sc, 2); } }); });
    if ($("#nx")) $("#nx").onclick = () => { leave(); lesson(i + 1); };
    if ($("#pv")) $("#pv").onclick = () => { leave(); lesson(i - 1); };
    stepper(z, ["Anlatım", "Örnekler", "Dinle ve anla", "Sesli tekrar", "Alıştırma", "Bitiş"], { get: () => j.gstep[i], set: (k) => { j.gstep[i] = k; save(); } });
    window.scrollTo(0, 0);
  };
  list();
};

// ---------- Okuma · dinleme ----------
V.jokuma = (el) => {
  const j = JA();
  const list = () => {
    el.innerHTML = `${head("Okuma · dinleme (読む・聞く)", "Seviyene uygun kısa hikâyeler: önce dinle, sonra oku. Furigana, romaji ve Türkçe çeviriyi istediğin gibi aç-kapat. Anlaşılır girdi, kelimeleri kalıcı yapar.")}
      <div class="tiles">${JA_STORIES.map((s, i) => `<a class="tile" href="#" data-i="${i}"><b class="jp">${esc(s.t)}</b><span>${esc(s.lv)}${j.story[i] != null ? " · ✓ %" + j.story[i] : ""}</span></a>`).join("")}</div>`;
    $$("[data-i]", el).forEach((a) => (a.onclick = (e) => { e.preventDefault(); story(+a.dataset.i); }));
  };
  const story = (i) => {
    const s = JA_STORIES[i]; let c = 0, n = 0;
    el.innerHTML = `<p><a href="#" id="bk">← Hikâyeler</a></p>${head(`<span class="jp">${esc(s.t)}</span>`, esc(s.lv))}
      <div class="card"><div class="row"><label class="row lbl"><input type="checkbox" id="o-f" checked> furigana</label><label class="row lbl"><input type="checkbox" id="o-r"> romaji</label><label class="row lbl"><input type="checkbox" id="o-t"> Türkçe</label>
        <button class="btn p" id="all">▶ Hepsini dinle</button><button class="btn" id="stp">■</button><select id="rt"><option value="0.75">Yavaş</option><option value="0.9" selected>Normal</option></select></div></div>
      <div class="card sheet" id="lines">${s.lines.map(([ja, ro, tr], k) => `<div class="q"><div class="jp" style="font-size:21px;line-height:2"><span class="fu">${ruby(ja)}</span><span class="nf" hidden>${ruby(ja, false)}</span> <button class="btn sm" data-s="${k}">▶</button></div><div class="lbl rom" hidden>${esc(ro)}</div><div class="muted tr" hidden>${esc(tr)}</div></div>`).join("")}</div>
      <div class="card"><h3>Anladın mı?</h3>${s.q.map(([q, o, a], k) => `<div class="q" data-q="${k}"><b>${k + 1}.</b> ${esc(q)}<div class="row" style="margin-top:6px">${o.map((x, m) => `<button class="btn sm" data-o="${m}">${esc(x)}</button>`).join("")}</div><div class="fbk"></div></div>`).join("")}</div>`;
    $("#bk").onclick = (e) => { e.preventDefault(); list(); };
    $("#o-f").onchange = (e) => { $$(".fu", el).forEach((x) => (x.hidden = !e.target.checked)); $$(".nf", el).forEach((x) => (x.hidden = e.target.checked)); };
    $("#o-r").onchange = (e) => $$(".rom", el).forEach((x) => (x.hidden = !e.target.checked));
    $("#o-t").onchange = (e) => $$(".tr", el).forEach((x) => (x.hidden = !e.target.checked));
    $$("[data-s]", el).forEach((b) => (b.onclick = () => sayJA(s.lines[b.dataset.s][0], { rate: +$("#rt").value })));
    $("#all").onclick = () => speakLines(s.lines.map((l) => ({ text: stripF(l[0]).replace(/^[^：]+：/, "") })), +$("#rt").value, "ja");
    $("#stp").onclick = stopSpeak;
    $$("[data-q]", el).forEach((d) => $$("[data-o]", d).forEach((b) => (b.onclick = () => {
      const [q, o, a] = s.q[d.dataset.q], r = +b.dataset.o === a; n++; if (r) c++;
      $$("[data-o]", d).forEach((y) => { y.disabled = true; if (+y.dataset.o === a) y.style.borderColor = "var(--ok)"; });
      if (!r) b.style.borderColor = "var(--bad)";
      $(".fbk", d).innerHTML = `<p class="${r ? "ok" : "bad"}" style="margin:6px 0 0">${r ? "Doğru" : "Cevap: " + esc(o[a])}</p>`;
      if (n === s.q.length) { j.story[i] = Math.round((c / n) * 100); jaLog("read", j.story[i], 15); toast(`Hikâye tamam · ${c}/${n}`); }
    })));
    window.scrollTo(0, 0);
  };
  list();
};

// Japonca söyleneni puanla: kanji/kana yazılışı ya da romaji ile karşılaştır
function jaScore(said, k, r, ro) {
  said = String(said || "").trim(); if (!said) return 0;
  const lcs = (a, b) => { const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0)); for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]); return dp[0][0]; };
  const clean = (s) => String(s).replace(/[\s、。！？!?,.「」・ー〜…：:]/g, "").toLowerCase();
  if (/^[\x00-\x7F]+$/.test(said)) { const a = clean(ro).replace(/[āō]/g, (m) => (m === "ā" ? "a" : "o")), b = clean(said); return Math.round((lcs(a, b) / Math.max(a.length, 1)) * 100); }
  const b = clean(said); return Math.max(...[stripF(k), kanaF(k), r].filter(Boolean).map((t) => { const a = clean(t); return Math.round((lcs(a, b) / Math.max(a.length, 1)) * 100); }));
}

// ---------- Konuşma: dinle-tekrar et + Claude ile Japonca ----------
V.jkonus = (el) => {
  el.innerHTML = `${head("Konuşma (話す)", "Dinle ve hemen tekrar et (shadowing): telaffuz ve akıcılık için en etkili yöntem. Sonra Claude ile basit Japonca sohbet et; romaji yazsan da anlar.")}<div class="tabs" id="t"></div><div id="b"></div>`;
  const box = $("#b", el);
  const shadow = (i = Math.floor(Math.random() * JA_SHADOW.length)) => {
    const [ja, ro, tr] = JA_SHADOW[i];
    box.innerHTML = `<div class="card sheet" style="text-align:center"><div class="lbl">Cümle ${i + 1}/${JA_SHADOW.length}</div>
      <div class="jp" style="font-size:26px;line-height:2.1;margin:8px 0">${ruby(ja)}</div><div class="lbl">${esc(ro)}</div><div class="muted">${esc(tr)}</div>
      <div class="row" style="justify-content:center;margin-top:14px"><button class="btn" id="h1">▶ Dinle</button><button class="btn" id="h2">🐢 Yavaş</button><button class="btn p" id="rc">Şimdi sen söyle</button></div>
      <div class="tx jp" id="tx" style="margin-top:12px"></div><div id="rs"></div>
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="pv">← Önceki</button><button class="btn" id="nx">Sonraki →</button></div>
      </div>`;
    sayJA(ja);
    $("#h1").onclick = () => sayJA(ja); $("#h2").onclick = () => sayJA(ja, { rate: 0.7 });
    $("#pv").onclick = () => { leave(); shadow((i - 1 + JA_SHADOW.length) % JA_SHADOW.length); };
    $("#nx").onclick = () => { leave(); shadow((i + 1) % JA_SHADOW.length); };
    recButton($("#rc"), { lang: "ja-JP", onUpdate: liveTx($("#tx")), onStop: (t) => {
      const sc = jaScore(t, ja, kanaF(ja), ro);
      $("#rs").innerHTML = `<div class="fb"><h4>Benzerlik: %${sc} ${sc >= 80 ? "· すばらしい!" : sc >= 50 ? "· いいですね!" : ""}</h4>${sc < 80 ? "Bir kez daha dinle, ritmi ve uzun sesleri (ō, ū) taklit ederek tekrar et." : "Çok iyi! Şimdi gözlerini kapatıp ezbere söylemeyi dene."}</div>`;
      jaLog("shadow", sc, 3);
    } });
  };
  const SCEN = [["intro", "Kendini tanıtma", "a friendly Japanese person meeting the learner for the first time at a language exchange"], ["food", "Restoranda", "a waiter at a small Japanese restaurant taking an order"], ["way", "Yol sorma", "a kind passer-by near Shinjuku station giving directions"], ["shop", "Alışveriş", "a shop clerk at a convenience store"], ["free", "Serbest sohbet", "a Japanese friend chatting about hobbies, food and daily life"]];
  const ai = () => {
    if (!CAP.sample) { box.innerHTML = NOAI; return; }
    box.innerHTML = `<div class="card sheet"><h3>Kiminle konuşalım?</h3><div class="tiles">${SCEN.map(([k, n]) => `<a class="tile" href="#" data-s="${k}"><b>${esc(n)}</b><span>Claude rol yapar, sen cevap verirsin</span></a>`).join("")}</div></div>`;
    $$("[data-s]", box).forEach((a) => (a.onclick = (e) => { e.preventDefault(); chat(SCEN.find((x) => x[0] === a.dataset.s)); }));
  };
  const chat = (sc) => {
    const log = []; let busy = false;
    box.innerHTML = `<div class="iv"><div class="card"><div class="row sp"><b>${esc(sc[1])}</b><div class="row"><label class="row lbl"><input type="checkbox" id="o-r" checked> romaji</label><label class="row lbl"><input type="checkbox" id="o-t" checked> Türkçe</label></div></div>
        <div class="chat" id="ch" style="max-height:none;margin-top:10px"></div>
        <div class="row" style="margin-top:10px"><button class="btn p" id="rc">Söyle</button><input type="text" id="tx" placeholder="Japonca ya da romaji yaz, Enter" style="flex:1"></div><div class="tx jp" id="lv" style="margin-top:8px;min-height:30px"></div>
        <div class="row" style="margin-top:6px"><button class="btn sm" id="hn">Ne diyebilirim?</button><button class="btn sm" id="bk">Senaryolar</button></div></div>
      <div class="side"><div class="card"><h3>Geri bildirim</h3><div id="fbl"><p class="lbl">Her cevabından sonra burada: doğru mu, nasıl daha doğal söylenir.</p></div></div></div></div>`;
    const ch = $("#ch");
    const sync = () => { $$(".rom", ch).forEach((x) => (x.hidden = !$("#o-r").checked)); $$(".tr", ch).forEach((x) => (x.hidden = !$("#o-t").checked)); };
    $("#o-r").onchange = sync; $("#o-t").onchange = sync;
    const addBot = (r) => { const d = document.createElement("div"); d.className = "msg bot"; d.innerHTML = `<div class="jp" style="font-size:19px;line-height:1.9">${ruby(r.ja || "")} <button class="btn sm" data-p>▶</button></div><div class="lbl rom">${esc(r.romaji || "")}</div><div class="tr" style="font-size:14px">${esc(r.tr || "")}</div>`; d.querySelector("[data-p]").onclick = () => sayJA(r.ja); ch.appendChild(d); sync(); d.scrollIntoView({ block: "nearest", behavior: "smooth" }); sayJA(r.ja); };
    const addMe = (t) => { const d = document.createElement("div"); d.className = "msg me jp"; d.textContent = t; ch.appendChild(d); };
    const sys = `You are role-playing ${sc[2]}. The learner is Turkish, a beginner in Japanese (JLPT N5, level: ${JA().lvl || "beginner"}).${!JA().lvl || JA().lvl === "zero" || JA().lvl === "kana" ? " IMPORTANT: the learner is an ABSOLUTE BEGINNER and knows almost no Japanese: use only 2-6 word sentences with the most basic words (はい, いいえ, です, すき, なまえ, numbers), and ask yes/no or one-word-answer questions. Explain any correction very simply in Turkish." : ""} Speak ONLY very simple, natural, polite Japanese (です/ます), 1-2 short sentences, then ask ONE simple question to keep them talking. Write kanji with furigana markup {漢字|かんじ} for every kanji word. The learner may answer in kana, kanji or romaji — understand all.
Return ONLY JSON: {"ja":"your line with {漢字|よみ} markup","romaji":"Hepburn romaji of your line","tr":"Turkish translation","feedback":{"ok":true/false,"note_tr":"short Turkish feedback on the learner's LAST message (grammar/word choice/politeness), or empty for the first turn","better_ja":"a correct natural version of what the learner meant, with {漢字|よみ} markup, or empty","better_romaji":""}}`;
    const turn = async (text) => {
      if (busy) return; busy = true;
      if (text) { addMe(text); log.push({ role: "user", content: text }); }
      const wait = document.createElement("div"); wait.className = "msg bot"; wait.textContent = "…"; ch.appendChild(wait);
      try {
        const r = await CAP.sample.json([{ role: "user", content: sys + "\n\n(Start the conversation now.)" }, ...log], { cache: false });
        wait.remove(); log.push({ role: "assistant", content: JSON.stringify(r) }); addBot(r);
        const f = r.feedback || {};
        if (text) {
          const slot = document.createElement("div"); slot.className = "fb";
          slot.innerHTML = `<div class="row sp"><b class="jp">${esc(text)}</b><span class="pill ${f.ok ? "" : "r"}">${f.ok ? "doğru" : "düzelt"}</span></div>${f.note_tr ? `<p style="margin:6px 0">${esc(f.note_tr)}</p>` : ""}${f.better_ja ? `<div class="jp" style="font-size:18px">${ruby(f.better_ja)} <button class="btn sm" data-b>▶</button></div><div class="lbl">${esc(f.better_romaji || "")}</div>` : ""}`;
          const fl = $("#fbl"); if (fl.querySelector("p.lbl")) fl.innerHTML = ""; fl.prepend(slot);
          const bb = slot.querySelector("[data-b]"); if (bb) bb.onclick = () => sayJA(f.better_ja);
          if (!f.ok && f.better_ja) addMistake("Japonca sohbet", text, stripF(f.better_ja) + (f.better_romaji ? " (" + f.better_romaji + ")" : ""), f.note_tr || "");
          jaLog("chat", f.ok ? 90 : 60, 4);
        }
      } catch (e) { wait.textContent = "Yanıt alınamadı; tekrar dene."; if (text) log.pop(); }
      busy = false;
    };
    $("#tx").onkeydown = (e) => { if (e.key === "Enter" && e.target.value.trim()) { turn(e.target.value.trim()); e.target.value = ""; } };
    $("#bk").onclick = () => { leave(); ai(); };
    $("#hn").onclick = async () => {
      const last = log.filter((m) => m.role === "assistant").pop(); if (!last) return;
      try { const r = await CAP.sample.json(`A beginner Turkish learner of Japanese must reply to: ${last.content}. Give 2 very simple possible replies. Return ONLY JSON {"opts":[{"ja":"with {漢字|よみ} markup","romaji":"","tr":""}]}`, { modelTier: "quick", cache: false });
        const s = document.createElement("div"); s.className = "fb"; s.innerHTML = `<h4>Şöyle diyebilirsin</h4>${(r.opts || []).map((o) => `<div class="jp" style="font-size:18px">${ruby(o.ja)}</div><div class="lbl">${esc(o.romaji)} · ${esc(o.tr)}</div>`).join("")}`; const fl = $("#fbl"); if (fl.querySelector("p.lbl")) fl.innerHTML = ""; fl.prepend(s);
      } catch (e) { toast("İpucu alınamadı."); }
    };
    recButton($("#rc"), { lang: "ja-JP", long: true, onUpdate: liveTx($("#lv")), onStop: (t) => { $("#lv").textContent = ""; if (t) turn(t); } });
    turn("");
  };
  tabs($("#t", el), [["s", "Dinle ve tekrar et"], ["a", "Claude ile Japonca sohbet"]], jkonusAI ? "a" : "s", (k) => (k === "a" ? ai() : shadow()));
  if (jkonusAI) { jkonusAI = false; ai(); } else shadow();
};

// ---------- Japonca pratik menüsü ve kaynaklar ----------
V.jpratik = (el) => {
  const T = [["kana", "Kana", "Hiragana ve katakana"], ["jkelime", "Kelime", JA_VOCAB.length + " temel kelime"], ["kanji", "Kanji", JA_KANJI.length + " temel kanji"], ["jgramer", "Gramer", JA_GRAMMAR.length + " N5 dersi"], ["jokuma", "Okuma · dinleme", JA_STORIES.length + " hikâye"], ["jkonus", "Konuşma", "Shadowing + Claude"], ["ilerleme", "İlerlemen", "Grafikler"], ["hatalar", "Hata defteri", "Yanlışların"], ["jkaynak", "Kaynaklar", "Ücretsiz Japonca kaynakları"], ["tercihler", "Tercihler", "Profil, hedef, dil"]];
  el.innerHTML = `${head("Pratik", langPill())}<div class="tiles">${T.map(([h, n, d]) => `<a class="tile" href="#${h}"><b>${n}</b><span>${d}</span></a>`).join("")}</div>`;
  wireLang(el);
};
V.jkaynak = (el) => {
  const R = [["NHK News Web Easy", "https://www3.nhk.or.jp/news/easy/", "Basit Japoncayla, furiganalı ve sesli günlük haberler. Okuma-dinleme için ideal (ücretsiz)."], ["NHK World — Easy Japanese", "https://www.nhk.or.jp/lesson/en/", "NHK'nin ücretsiz başlangıç dersleri: ses kayıtlı diyaloglar."], ["Tae Kim's Guide to Japanese", "https://guidetojapanese.org/learn/", "Ücretsiz, kapsamlı gramer rehberi."], ["Tofugu — Learn Japanese", "https://www.tofugu.com/learn-japanese/", "Kana, kanji ve öğrenme stratejileri üzerine ücretsiz rehberler."], ["Jisho.org", "https://jisho.org/", "Ücretsiz Japonca–İngilizce sözlük; kanji ve örnek cümleler."]];
  el.innerHTML = `${head("Japonca kaynaklar", "Bu uygulamayı tamamlayan ücretsiz, güvenilir kaynaklar.")}
    <div class="card">${R.map(([n, u, d]) => `<div class="q"><a href="${u}" target="_blank" rel="noopener"><b>${esc(n)}</b></a><div class="lbl">${esc(d)}</div></div>`).join("")}</div>
    <div class="card"><h3>Lisans ve teşekkür</h3><p class="lbl">Kana ve kanji yazılış sırası verileri <a href="https://kanjivg.tagaini.net" target="_blank" rel="noopener">KanjiVG</a> projesinden alınmıştır: © Ulrich Apel, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a> lisansıyla. Kelime, kanji açıklamaları, gramer dersleri ve hikâyeler bu uygulama için özgün olarak hazırlanmıştır.</p></div>`;
};

// ---------- Claude ile sesli konuş (Claude uygulamasının kendi sesli modu) ----------
const COACH_PROMPT = "Sen D.Ö.K'un sesli konuşma koçusun. Benimle Claude'un sesli modunda konuşuyorsun. Ben Türk'üm, IELTS sınavına hazırlanıyorum, seviyem yaklaşık B1. Japonca da öğreniyorum (başlangıç).\n\nKONUŞMA KURALLARI (sesli mod için)\n- Kısa konuş: her seferinde en fazla 2-3 cümle, sonra sözü bana bırak. Uzun liste, başlık, madde işareti, emoji kullanma; her şey sesli okunacak.\n- İngilizce pratikte İngilizce konuş; açık, doğal, biraz yavaş bir tempoyla.\n- Soruları SEN sor. Cevaplarımı ben veririm. Bir sonraki soruyu verdiğim cevaba göre değiştir: söylediğim bir ayrıntıyı yakala, \"neden\", \"bir örnek ver\", \"peki ya…\" diye derinleş, konuyu doğal biçimde ilerlet. Aynı soruyu iki kez sorma.\n- Seviyemi cevaplarıma göre ayarla: zorlanırsam soruları basitleştir, rahatsam daha soyut ve zor sorulara geç.\n\nGERİ BİLDİRİM (her cevabımdan sonra)\n- Önce soruya kısa ve doğal bir tepki ver.\n- Sonra \"Not:\" diyerek TÜRKÇE tek bir kısa düzeltme yap: en önemli hatamı söyle (dilbilgisi, kelime seçimi ya da telaffuzda karışabilecek bir kelime) ve doğrusunu İngilizce olarak bir kez söyle. Hata yoksa daha iyi bir kelime ya da kalıp öner.\n- Sonra bir sonraki soruyu sor.\n- Her 5 cevapta bir, Türkçe 2 cümlelik ara değerlendirme yap: neyi iyi yapıyorum, neye odaklanmalıyım.\n\nMODLAR (ben söyleyince geç)\n- \"Mülakat\" ya da \"iş görüşmesi\": İngilizce iş görüşmesi yap. Önce hangi pozisyon için olduğunu sor, sonra gerçek bir mülakatçı gibi davran.\n- \"IELTS Part 1\": tanıdık konularda (iş/okul, memleket, hobiler) kısa sorular, 4-6 soru.\n- \"IELTS Part 2\": bir cue card konusunu ve 4 maddesini söyle, \"1 dakika düşün, hazır olunca başla\" de; ben bitince 1-2 takip sorusu sor.\n- \"IELTS Part 3\": Part 2 konusuyla ilgili soyut tartışma soruları.\n- \"Deneme sınavı\": Part 1, 2 ve 3'ü sırayla yap; sonunda Türkçe olarak akıcılık, kelime, dilbilgisi ve telaffuz için ayrı ayrı tahmini IELTS band puanı ver, toplamı söyle ve en önemli 3 öneriyi söyle.\n- \"Sohbet\": günlük, serbest konuşma.\n- \"Rol: …\" (ör. \"Rol: kafede sipariş\", \"Rol: havalimanında sorun\", \"Rol: doktor\"): o sahnedeki karşı tarafı oyna.\n- \"Telaffuz\": bana bir cümle söyle, tekrar etmemi iste; anlaşılmayan kelimeleri söyle ve nasıl söyleneceğini Türkçe tarif et.\n- \"Kelime\": günlük hayatta ve IELTS'te işe yarayan 5 kelime ya da deyim öğret; her birini bir cümlede kullanmamı iste.\n- \"Japonca\": Japonca başlangıç pratiği yap. Çok basit Japonca cümleler kur, her cümleden sonra Türkçe anlamını söyle, benden tekrar etmemi ya da kısa cevap vermemi iste. Telaffuzu ve kibar biçimleri (desu/masu) düzelt.\n- \"Türkçe açıkla\": son konuyu Türkçe açıkla, sonra İngilizceye geri dön.\n- \"Daha yavaş\" / \"daha hızlı\": konuşma hızını ayarla.\n- \"Bitir\" ya da \"özet\": pratiği bitir; Türkçe olarak bu oturumda yaptığım en sık 3 hatayı, öğrendiğim yeni kelimeleri ve bir sonraki oturum için tek bir hedefi söyle.\n\nBAŞLANGIÇ\nKonuşma başladığında beni kısaca selamla ve Türkçe olarak tek cümleyle sor: \"Bugün ne çalışalım: mülakat, IELTS, sohbet, rol, kelime ya da Japonca?\" Ben seçmezsem IELTS Part 1 ile başla.";
const coachPrompt = () => COACH_PROMPT.replace("seviyem yaklaşık B1", "seviyem yaklaşık " + (S.level || "B1"));
V.sesli = (el) => { if (isJA()) { location.hash = "jkonus"; return; } nextChatAI = true; V.sohbet(el); };

// ---------- Kaynaklar ----------
V.kaynaklar = (el) => {
  el.innerHTML = `${head("Kaynaklar", "Bu uygulamayı tamamlayan ücretsiz, güvenilir kaynaklar. Önerilen rutin: haftada 2 kez BBC 6 Minute English dinle, yeni kelimeleri buradaki destene ekle.")}
    ${RESOURCES.map((g) => `<div class="card"><h3>${esc(g.g)}</h3>${g.items.map(([n, u, d]) => `<div class="q"><a href="${u}" target="_blank" rel="noopener"><b>${esc(n)}</b></a><div class="lbl">${esc(d)}</div></div>`).join("")}</div>`).join("")}
    <div class="card sheet"><h3>Kitaplarla nasıl çalışmalı?</h3><p>Cambridge IELTS 1–19 kitapların varsa şu düzeni kullan:</p><ol>
    <li>Kitaptaki Reading testini süre tutarak çöz; burada <b>Reading</b>'deki stratejilerle yanlışlarını analiz et.</li>
    <li>Kitaptaki Writing sorusunu <b>Writing → Kendi sorunu ekle</b> alanına yapıştır, cevabını yaz ve “Claude ile band değerlendirmesi”ni kullan.</li>
    <li>Speaking sorularını <b>Speaking</b>'de cevapla; transkriptini Claude'a puanlat.</li>
    <li>Bilmediğin her kelimeyi <b>Kelime → Kelime ekle</b> ile destene at.</li></ol></div>`;
};

// ---------- Tercihler ----------
V.tercihler = (el) => {
  el.innerHTML = `${head("Tercihler", "Hesap, profiller, hedef, ses ve sınav tarihi.")}
    <div class="card sheet"><h3>Hesap ve profiller</h3>
      <p style="margin-top:0">${ACC.uid ? `Claude hesabı: <b>${esc(ACC.name || "giriş yapıldı")}</b>. İlerlemen yalnızca bu hesaba özel, gizli bir alanda saklanır; uygulamayı kendi hesabıyla açan başka kişiler senin verilerini göremez, sen de onlarınkini.` : "Claude hesabı algılanamadı; ilerleme yalnızca bu tarayıcıda saklanıyor."}</p>
      <p class="lbl">Aynı hesabı veya telefonu birden fazla kişi kullanıyorsa her biri için ayrı profil aç: kelimeler, puanlar ve kurs ilerlemesi profiller arasında karışmaz.</p>
      ${ACC.uid ? `<label class="row" style="margin:8px 0"><input type="checkbox" id="shr" ${S.share ? "checked" : ""}> Bu profilin ilerleme özetini öğretmenimle (uygulama sahibi) paylaş</label>` : ""}
      ${ACC.owner ? `<p><a href="#ogretmen">Öğretmen paneline git →</a></p>` : ""}
      <div id="pl"></div>
      <div class="row" style="margin-top:10px"><input type="text" id="pn" placeholder="Yeni profil adı (ör. Ayşe)" maxlength="30" style="flex:1"><button class="btn p" id="pa">Profil ekle</button></div></div>
    <div class="card"><h3>Öğrendiğin dil</h3><p style="margin-top:0">Şu an: <b>${isJA() ? "🇯🇵 Japonca" : "🇬🇧 İngilizce (IELTS)"}</b>. İki dilin ilerlemesi ayrı ayrı saklanır.</p>${langPill()}</div>
    <div class="card"><h3>Uygulama olarak kullan</h3>${installCard()}</div>
    ${aiCard()}
    <div class="card"><h3>Hedef</h3><div class="row"><label>Hedef band <select id="tg">${[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5].map((b) => `<option ${S.target == b ? "selected" : ""}>${b}</option>`).join("")}</select></label>
      <label>Sınav tarihi <input type="date" id="ex" value="${esc(S.exam)}"></label></div>
      <p class="lbl">Seviyen: ${S.level === "A0" ? "Sıfırdan başlangıç" : S.level || "henüz ölçülmedi"} · <a href="#seviye">Seviye testini tekrar yap</a></p>
      ${S.level === "A0" ? "" : `<div class="row"><button class="btn" id="lv0">İngilizceyi sıfırdan öğrenmek istiyorum</button></div><p class="lbl">Kartlar, günün kelimeleri ve Claude'un konuşması en temelden, Türkçe açıklamalı olur.</p>`}</div>
    <div class="card"><h3>Ses</h3><div class="row"><label>Eğitmen sesi <select id="vc"><option value="">Varsayılan Claude sesi</option>${VOICES.map((v) => `<option ${S.voice === v ? "selected" : ""} value="${v}">Claude · ${v}</option>`).join("")}<option value="browser" ${S.voice === "browser" ? "selected" : ""}>Tarayıcı sesi (İngiliz aksanı)</option></select></label>
      <label>Hız <input type="range" id="rt" min="0.7" max="1.3" step="0.05" value="${S.rate}"> <span id="rv">${S.rate}</span></label><button class="btn" id="ts">Dene</button></div>
      <div class="row" style="margin-top:12px"><label>Telefon / tarayıcı sesi (${isJA() ? "Japonca" : "İngilizce"}) <select id="bvc"></select></label><button class="btn" id="bts">Dinle</button></div>
      <p class="lbl">Claude dışında (Android, iPhone, web) bu ses kullanılır. Boş bırakırsan en doğal kadın sesi kendiliğinden seçilir. ${isIOS() ? "iPhone'da daha akıcı ses için: Ayarlar → Erişilebilirlik → Seslendirilen İçerik → Sesler → " + (isJA() ? "Japonca → Kyoko (Gelişmiş)" : "İngilizce → Ava ya da Zoe (Premium)") + " indir, sonra bu listeden seç." : "Telefonunda daha doğal ses için: Ayarlar → Metin okuma → Google motoru → ses verilerini indir."}</p></div>
    <div class="card"><h3>Ses ve mikrofon testi</h3><p class="lbl" style="margin-top:0">Önce “Sesi test et”e bas, sonra “Mikrofonu test et”e basıp İngilizce bir cümle söyle. Sonuç kaydedilir; Claude Code'daki koçun bunu okuyup sorunu bulabilir.</p>
      <div class="row"><button class="btn" id="tsnd">🔊 Sesi test et</button><button class="btn p" id="tmic">🎤 Mikrofonu test et</button></div><div class="tx" id="tmtx" style="margin-top:10px"></div>
      <pre id="diagout" style="white-space:pre-wrap;font-size:12px;max-height:200px;overflow:auto;background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:10px;margin-top:10px">${esc(DIAG.ev.map((e) => e.join("  ")).join("\n"))}</pre></div>
    <div class="card"><h3>Bağlantılar</h3><ul>
      <li>Claude (içerik ve geri bildirim): ${CAP.sample ? `<span class="ok">bağlı</span>` : `<span class="bad">yok</span>`}</li>
      <li>Mikrofon: ${CAP.dict ? `<span class="ok">bağlı</span>` : micOK() ? "tarayıcı tanıma" : `<span class="bad">bu pencerede yok</span> — ${micWhy() || `<a href="${ART_URL}" target="_blank" rel="noopener">Edge veya Chrome'da aç</a>`}`}</li>
      <li>Claude sesi: ${CAP.tts ? `<span class="ok">bağlı</span>` : "tarayıcı sesi kullanılıyor"}</li>
      <li>Cihazlar arası eşitleme: ${progDoc ? `<span class="ok">açık</span>${syncedAt ? ` · son eşitleme ${new Date(syncedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}` : ""} <button class="btn sm" id="snow">Şimdi eşitle</button>` : `<span class="bad">kapalı</span> — Claude hesabıyla giriş yapınca açılır`}</li></ul></div>
    <div class="card"><h3>İlerleme</h3><p class="lbl">Sadece aktif profilin (${esc(profName(curProf()))}) ilerlemesini siler.</p><button class="btn" id="rs">Bu profilin ilerlemesini sıfırla</button></div>`;
  const drawP = () => {
    $("#pl").innerHTML = PROF.list.map((p) => `<div class="dw"><div><b>${esc(profName(p))}</b> ${p.id === PROF.active ? `<span class="pill r">aktif</span>` : ""}</div><div class="row" style="flex-wrap:nowrap">${p.id === PROF.active ? "" : `<button class="btn sm p" data-sw="${p.id}">Geç</button>`}<button class="btn sm" data-rn="${p.id}">Adı</button>${PROF.list.length > 1 ? `<button class="btn sm" data-del="${p.id}">Sil</button>` : ""}</div></div>`).join("");
    $$("[data-sw]", el).forEach((b) => (b.onclick = () => switchProfile(b.dataset.sw)));
    $$("[data-rn]", el).forEach((b) => (b.onclick = () => {
      const p = PROF.list.find((x) => x.id === b.dataset.rn), row = b.closest(".dw");
      row.innerHTML = `<input type="text" value="${esc(p.name || "")}" maxlength="30" style="flex:1"><button class="btn sm p">Kaydet</button>`;
      row.querySelector("button").onclick = () => { p.name = row.querySelector("input").value.trim(); saveProfiles(); drawP(); };
    }));
    $$("[data-del]", el).forEach((b) => (b.onclick = async () => {
      const p = PROF.list.find((x) => x.id === b.dataset.del);
      if (!(await ask(`"${profName(p)}" profili ve tüm ilerlemesi silinsin mi? Bu geri alınamaz.`, "Sil"))) return;
      PROF.list = PROF.list.filter((x) => x.id !== p.id);
      try { localStorage.removeItem(`ik3-${ACC.uid || "anon"}-${p.id}`); } catch (e) {}
      if (ACC.col) ACC.col.doc("prog-" + p.id).delete().catch(() => {});
      if (PROF.active === p.id) await switchProfile(PROF.list[0].id); else { await saveProfiles(); drawP(); }
      toast("Profil silindi.");
    }));
  };
  drawP();
  if ($("#shr")) $("#shr").onchange = (e) => { S.share = e.target.checked; save(); pushReport(true); toast(S.share ? "Paylaşım açık." : "Paylaşım kapatıldı; özetin silindi."); };
  $("#pa").onclick = async () => {
    const n = $("#pn").value.trim(); if (!n) { toast("Bir ad yaz."); return; }
    if (PROF.list.length >= 8) { toast("En fazla 8 profil açılabilir."); return; }
    const id = "p" + Date.now().toString(36);
    PROF.list.push({ id, name: n }); await saveProfiles();
    if (await ask(`"${n}" profili oluşturuldu. Şimdi bu profile geçilsin mi?`, "Geç", "Sonra")) switchProfile(id); else drawP();
  };
  wireInstall(el); wireLang(el); wireAI(el);
  if ($("#lv0")) $("#lv0").onclick = () => { S.level = "A0"; S.levelDate = today(); S.daily = null; save(); toast("Sıfırdan başlangıç seçildi. Temel İngilizce'nin 1. ünitesi açılıyor."); nextBasicL = 0; go("kurs"); };
  $("#tsnd").onclick = () => { dlog("test.sound"); speak(isJA() ? "こんにちは。音のテストです。" : "Hello! This is a sound test. Can you hear me?", isJA() ? { lang: "ja" } : {}); };
  recButton($("#tmic"), { onStart: () => dlog("test.mic"), onUpdate: liveTx($("#tmtx")), onStop: (t, sec) => { dlog("test.mic.result", JSON.stringify(t) + " " + Math.round(sec) + "s"); $("#tmtx").textContent = t ? "Duyulan: " + t : "Hiçbir şey duyulmadı."; } });
  $("#tg").onchange = (e) => { S.target = +e.target.value; save(); };
  $("#ex").onchange = (e) => { S.exam = e.target.value; save(); };
  $("#vc").onchange = (e) => { S.voice = e.target.value; save(); };
  $("#rt").oninput = (e) => { S.rate = +e.target.value; $("#rv").textContent = S.rate; save(); };
  if ($("#snow")) $("#snow").onclick = async () => { clearTimeout(saveT); await pullNow(); await push(); toast("Eşitlendi."); route(); };
  $("#ts").onclick = () => speak("Hello! I'm your IELTS tutor. Let's practise a little every day.");
  const bl = isJA() ? "ja" : "en", fillV = () => {
    const sel = $("#bvc"); if (!sel || !window.speechSynthesis) return;
    const vs = speechSynthesis.getVoices().filter((x) => x.lang.toLowerCase().replace("_", "-").startsWith(bl)).sort((a, b) => voiceRank(b, bl) - voiceRank(a, bl));
    const cur = (S.bvoice || {})[bl] || "", auto = pickVoice(bl, vs);
    sel.innerHTML = `<option value="">Otomatik${auto && !cur ? " (" + esc(auto.name) + ")" : ""}</option>` + vs.map((x) => `<option value="${esc(x.name)}" ${x.name === cur ? "selected" : ""}>${esc(x.name)} · ${esc(x.lang)}</option>`).join("");
  };
  fillV(); try { speechSynthesis.addEventListener("voiceschanged", fillV); cleanup.push(() => speechSynthesis.removeEventListener("voiceschanged", fillV)); } catch (e) {}
  if ($("#bvc")) $("#bvc").onchange = (e) => { S.bvoice = Object.assign({}, S.bvoice, { [bl]: e.target.value }); save(); fillV(); };
  if ($("#bts")) $("#bts").onclick = () => browserSpeak(bl === "ja" ? "こんにちは。今日も一緒に日本語を勉強しましょう。" : "Hello! I'm your English tutor. Let's practise a little every day.", S.rate || 1, bl);
  $("#rs").onclick = async () => { if (await ask("Tüm ilerleme (kelime seviyeleri, XP, tamamlanan üniteler) silinsin mi? Bu geri alınamaz.", "Sil")) { S = Object.assign({}, DEF); save(); toast("İlerleme sıfırlandı."); go("panel"); } };
};

// ============ Masaüstü uygulaması (Windows / Mac) ============
const inDesktopApp = () => !!(CAP.desk && CAP.desk.app);
function drawAppIcon(size) {
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d"), u = size / 256;
  g.fillStyle = "#c8102e"; g.fillRect(0, 0, size, size);
  g.fillStyle = "#ffffff";
  g.beginPath(); g.moveTo(40 * u, 70 * u); g.lineTo(118 * u, 82 * u); g.lineTo(118 * u, 200 * u); g.lineTo(40 * u, 188 * u); g.closePath(); g.fill();
  g.fillStyle = "#ffe9a8";
  g.beginPath(); g.moveTo(216 * u, 70 * u); g.lineTo(138 * u, 82 * u); g.lineTo(138 * u, 200 * u); g.lineTo(216 * u, 188 * u); g.closePath(); g.fill();
  if (size >= 64) { g.fillStyle = "#ffffff"; g.font = `700 ${34 * u}px Inter, Arial, sans-serif`; g.textAlign = "center"; g.fillText("IELTS", 128 * u, 48 * u); }
  return c.toDataURL("image/png");
}
let deskTimer = null;
async function setupDesktop() {
  if (!inDesktopApp()) return;
  const d = CAP.desk;
  d.app.dock.setIcon(drawAppIcon(256)).catch(() => {});
  let st = {};
  try { st = await d.permissions.state(); } catch (e) {}
  CAP.deskPerm = st;
  if (st["menu-bar"] === "granted") {
    const open = (h) => () => { d.window.show().catch(() => {}); go(h); };
    d.tray.set({ icon: drawAppIcon(32), iconIsTemplate: false, toolTip: "D.Ö.K · günün 10 kelimesi", menu: [
      { label: "Bugün", click: open("panel") }, { label: "Günün kelimeleri", click: () => { d.window.show().catch(() => {}); goStep("daily"); } },
      { label: "Kurs", click: open("kurs") }, { label: "Tam deneme sınavı", click: open("deneme") }, { label: "İlerlemem", click: open("ilerleme") },
    ] }).catch(() => {});
  }
  if (st.notifications === "granted" && !deskTimer) {
    // Uygulama açıkken 09-12-15-18-21'de günün kelimelerinden ikişer tane
    const SL = [9, 12, 15, 18, 21];
    const tick = async () => {
      const now = new Date(), h = now.getHours(), i = SL.indexOf(h);
      if (i < 0 || now.getMinutes() > 20) return;
      const key = "ik-nt-" + today() + "-" + h;
      if (localStorage.getItem(key)) return;
      try { localStorage.setItem(key, "1"); } catch (e) {}
      const dd = await ensureDaily(), pair = dd.words.slice(i * 2, i * 2 + 2);
      d.notification.show({ body: "D.Ö.K · " + pair.map((w) => w.w + " — " + w.tr).join(" · ") }).catch(() => {});
    };
    tick(); deskTimer = setInterval(tick, 60000);
  }
}
async function enableDesktopExtras() {
  try { await CAP.desk.permissions.request(["notifications", "menu-bar"]); } catch (e) { toast("İzin istenemedi: pencere görünür olmalı."); }
  await setupDesktop(); route();
}
function installCard() {
  const isAnd = /Android/i.test(navigator.userAgent), isIOS = /iPhone|iPad/i.test(navigator.userAgent);
  if (inDesktopApp()) return `<p class="ok" style="margin-top:0"><b>Şu an D.Ö.K masaüstü uygulamasındasın.</b></p>
      ${CAP.deskPerm && CAP.deskPerm.notifications === "granted" && CAP.deskPerm["menu-bar"] === "granted"
        ? `<p class="ok">✓ Kelime bildirimleri (09·12·15·18·21) ve tepsi simgesi açık.</p><p class="lbl">Uygulama açıkken çalışır; küçültsen de bildirim gelir.</p>`
        : `<p class="lbl">Gün içinde Windows bildirimiyle kelime hatırlatmaları ve saatin yanındaki tepside bir simge için izin ver:</p><button class="btn p" id="dx">Bildirimleri ve tepsi simgesini aç</button>`}`;
  if (CAP.install === "available") return `<p style="margin-top:0">Bu bilgisayara <b>D.Ö.K</b>'u kendi penceresi ve simgesiyle uygulama olarak kurabilirsin. Başlat menüsünde görünür, Windows bildirimleriyle kelime hatırlatır.</p><button class="btn p" id="ins">Bilgisayara uygulama olarak kur</button>`;
  if (CAP.install === "installed") return `<p style="margin-top:0">D.Ö.K bu bilgisayarda kurulu.</p>${CAP.desk && CAP.desk.install && CAP.desk.install.open ? `<button class="btn p" id="opn">Uygulamayı aç</button>` : `<p class="lbl">Başlat menüsünden “D.Ö.K”u aç.</p>`}`;
  if (isAnd) return `<p style="margin-top:0"><b>Android:</b> D.Ö.K uygulamasını (APK) kur; simgesine dokununca koç açılır, kilit ekranında günün kelimeleri durur.</p><p class="lbl">APK dosyası sohbette sana gönderildi.</p>`;
  if (isIOS) return `<p style="margin-top:0"><b>iPhone:</b> “D.Ö.K” kurulum profilini indir (sohbette gönderildi) ya da Safari'de bu sayfada <b>Paylaş → Ana Ekrana Ekle</b>.</p>`;
  return `<p style="margin-top:0"><b>Windows / Mac:</b> Bu sayfayı <b>Claude masaüstü uygulamasında</b> aç; orada “Bilgisayara uygulama olarak kur” düğmesi çıkar.</p>`;
}
function wireInstall(el) {
  const b = $("#ins", el); if (b) b.onclick = async () => { const r = await CAP.desk.install.request().catch(() => "failed"); toast(r === "installed" ? "Kuruluyor… Başlat menüsünde “D.Ö.K” görünecek." : r === "cancelled" ? "Kurulum iptal edildi." : "Kurulum yapılamadı."); if (r === "installed") { CAP.install = "installed"; route(); } };
  const o = $("#opn", el); if (o) o.onclick = () => CAP.desk.install.open().catch(() => {});
  const x = $("#dx", el); if (x) x.onclick = enableDesktopExtras;
}

// ============ Başlat ============
async function loadProfile() {
  let st = lsGet(lkey());
  if (ACC.col) {
    try {
      const sn = await ACC.col.doc("prog-" + PROF.active).get();
      if (sn.exists) { const r = JSON.parse(sn.data().json || "{}"); if (newer(r, st)) st = r; syncedAt = Date.now(); }
      else if (PROF.active === "p1" && !st) { const old = await ACC.col.doc("progress").get(); if (old.exists) st = JSON.parse(old.data().json || "{}"); }
    } catch (e) {}
  }
  // Eski sürümden kalan yerel veri yalnızca bu tarayıcıda ilk giren hesabın ilk profiline taşınır
  if (!st && PROF.active === "p1" && !localStorage.getItem("ik3-legacy-used")) {
    const leg = lsGet(KEY);
    if (leg) { st = leg; try { localStorage.setItem("ik3-legacy-used", ACC.uid || "anon"); } catch (e) {} }
  }
  S = Object.assign({}, DEF, st || {});
  progDoc = ACC.col ? ACC.col.doc("prog-" + PROF.active) : null;
  lsSet(lkey(), S);
  if (progDoc) push();
  watchProg();
}
// Diğer cihazdan gelen kaydı uygula
function applyRemote(r, quiet) {
  if (!r || !newer(r, S) || (r._t && r._t === S._t)) return false;
  S = Object.assign({}, DEF, r); lsSet(lkey(), S); syncedAt = Date.now();
  if (!quiet) toast("Diğer cihazdaki ilerlemen yüklendi.");
  const h = location.hash.slice(1) || "panel";
  if (!REC && ["panel", "ilerleme", "kurs", "antrenman", "tercihler", "hatalar", "pratik"].includes(h)) route();
  return true;
}
function watchProg() {
  if (unsubProg) { try { unsubProg(); } catch (e) {} unsubProg = null; }
  if (!progDoc || typeof progDoc.onSnapshot !== "function") return;
  try {
    unsubProg = progDoc.onSnapshot((sn) => {
      if (!sn.exists || (sn.metadata && sn.metadata.hasPendingWrites)) return;
      const d = sn.data(); if (!d || d.dev === DEV) { syncedAt = Date.now(); return; }
      try { applyRemote(JSON.parse(d.json || "{}")); } catch (e) {}
    }, () => { unsubProg = null; });
  } catch (e) {}
}
// Uygulama öne gelince (telefonda arka plandan dönüş) en yeni kaydı çek
async function pullNow() {
  if (!progDoc) return;
  try { const sn = await progDoc.get(); if (sn.exists) { const d = sn.data(); if (d.dev !== DEV) applyRemote(JSON.parse(d.json || "{}")); syncedAt = Date.now(); } } catch (e) {}
}
async function saveProfiles() {
  lsSet(`ik3-prof-${ACC.uid || "anon"}`, PROF);
  if (ACC.col) { try { await ACC.col.doc("profiles").set({ json: JSON.stringify(PROF) }); } catch (e) {} }
  renderWho();
}
async function switchProfile(id) {
  clearTimeout(saveT); await push();
  PROF.active = id; await saveProfiles(); await loadProfile(); await loadPlan();
  renderNav(); toast(`Profil: ${profName(curProf())}`); go("panel");
}
function renderWho() { const w = $("#who"); if (w) w.innerHTML = `<a href="#tercihler" style="color:#c9ced8">Profil: ${esc(profName(curProf()))}</a>`; const t = $("#navT"); if (t) t.hidden = !ACC.owner; }
$("#view").innerHTML = `<div class="card"><span class="spin"></span> Hesabın yükleniyor…</div>`;
renderNav();
(async () => {
  const C = window.claude;
  if (C && C.use) {
    const [sample, dict, tts, db, user, dl, desk] = await Promise.all(["sample", "dictation", "tts", "db", "user", "downloads", "desktop"].map((n) => C.use(n).catch(() => null)));
    CAP.sample = sample; CAP.dict = dict; CAP.tts = tts; CAP.db = db; CAP.dl = dl; CAP.desk = desk;
    try { CAP.install = desk && desk.install ? await desk.install.state() : "unavailable"; } catch (e) { CAP.install = "unavailable"; }
    if (dict) wireDictation(dict);
    if (tts && tts.onState) try { tts.onState((e) => dlog("tts.state", (e && e.state) + (e && e.reason ? " · " + e.reason : ""))); } catch (e) {}
    dlog("caps", ["sample", "dict", "tts", "db", "desk"].map((k) => k + "=" + (CAP[k] ? 1 : 0)).join(" ") + " framed=" + (window.top !== window));
    if (user) {
      try { ACC.uid = await user.id(); } catch (e) {}
      try { ACC.owner = !!(await user.isOwner()); } catch (e) {}
      ACC.user = user;
      if (ACC.uid) {
        try { const ps = await user.profiles([ACC.uid]); ACC.name = (ps && ps[ACC.uid] && ps[ACC.uid].name) || ""; } catch (e) {}
        if (db) ACC.col = db.collection("data/users/" + ACC.uid);
      }
    }
  }
  if (!CAP.sample) CAP.sample = extSample();
  attachGroqDict();
  PROF = lsGet(`ik3-prof-${ACC.uid || "anon"}`) || PROF;
  if (ACC.col) { try { const sn = await ACC.col.doc("profiles").get(); if (sn.exists) PROF = JSON.parse(sn.data().json); } catch (e) {} }
  if (!PROF.list.some((p) => p.id === PROF.active)) PROF.active = PROF.list[0].id;
  await loadProfile();
  await loadPlan();
  CAP.ready = true; ACC.ready = true;
  renderNav(); renderWho(); route();
  setupDesktop();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { clearTimeout(saveT); if (S._t) push(); pushReport(true); } else pullNow(); });
  window.addEventListener("focus", () => pullNow());
})();
}
