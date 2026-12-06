// D.Ö.K Konuşma — Claude dışında çalışan, doğrudan mikrofonlu konuşma sayfası.
// Ses tanıma: tarayıcının kendi tanıması (iPhone'da Safari/Apple, Android'de Chrome/Google).
// Ses çıkışı: cihazın kendi sesi (speechSynthesis).
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// ---------- Kayıt (bu cihazda) ----------
let P = {};
try { P = JSON.parse(localStorage.getItem("dok-konus") || "{}"); } catch (e) {}
P.days ||= {}; P.done ||= {}; P.dlg ||= {}; P.pos ||= {};
const save = () => { try { localStorage.setItem("dok-konus", JSON.stringify(P)); } catch (e) {} };
const mark = (k) => { P.done[k] = (P.done[k] || 0) + 1; P.days[today()] = (P.days[today()] || 0) + 1; save(); const c = document.getElementById("cnt"); if (c) c.textContent = cntText(); };
const cntText = () => `Bugün ${P.days[today()] || 0} alıştırma · seri ${streak()} gün`;
const streak = () => { let n = 0; const d = new Date(); for (;;) { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; if (!P.days[k]) break; n++; d.setDate(d.getDate() - 1); } return n; };

// ---------- Ses çıkışı ----------
let VOX = [];
const loadVox = () => { VOX = window.speechSynthesis ? speechSynthesis.getVoices() : []; };
if (window.speechSynthesis) { loadVox(); speechSynthesis.onvoiceschanged = loadVox; }
function pickVoice(lang) {
  const L = lang.toLowerCase(), v = VOX.filter((x) => x.lang.toLowerCase().replace("_", "-").startsWith(L.slice(0, 2)));
  if (L === "en-gb") return v.find((x) => /en-gb/i.test(x.lang) && /Daniel|Serena|Kate|Arthur|Google UK/i.test(x.name)) || v.find((x) => /en-gb/i.test(x.lang)) || v.find((x) => /en-us/i.test(x.lang)) || v[0];
  return v.find((x) => /Kyoko|Otoya|Google/i.test(x.name)) || v[0];
}
function say(text, lang = "en-GB", rate = 1) {
  return new Promise((res) => {
    if (!window.speechSynthesis) { toast("Bu tarayıcıda ses çıkışı yok."); return res(); }
    stopRec(); speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang); if (v) u.voice = v; else if (VOX.length) toast(lang.startsWith("ja") ? "Cihazında Japonca ses yok: Ayarlar → Erişilebilirlik → Seslendirilen İçerik → Sesler → Japonca." : "Cihazında İngilizce ses yok.");
    u.lang = lang; u.rate = rate; u.onend = u.onerror = () => res();
    speechSynthesis.speak(u);
  });
}

// ---------- Mikrofon (doğrudan) ----------
let REC = null;
function stopRec() { if (REC) { const r = REC; r.on = false; try { r.sr.stop(); } catch (e) {} } }
// btn: mikrofon düğmesi; o: {lang, long, onPart(final, interim), onEnd(final, seconds), max}
function micButton(btn, o) {
  const idle = btn.innerHTML;
  btn.onclick = () => {
    if (REC && REC.btn === btn) { stopRec(); return; }
    stopRec();
    if (!SR) { micHelp("nosr"); return; }
    try { speechSynthesis.cancel(); } catch (e) {}
    const r = { btn, on: true, final: "", t0: Date.now(), done: false };
    const finish = () => {
      if (r.done) return; r.done = true; if (REC === r) REC = null; clearTimeout(r.cap);
      btn.classList.remove("rec"); btn.innerHTML = idle;
      o.onEnd && o.onEnd(r.final.trim(), (Date.now() - r.t0) / 1000);
    };
    const boot = () => {
      const s = new SR(); r.sr = s;
      s.lang = o.lang || "en-GB"; s.interimResults = true; s.continuous = !!o.long; s.maxAlternatives = 1;
      s.onresult = (e) => {
        let im = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) r.final += e.results[i][0].transcript.trim() + " ";
          else im += e.results[i][0].transcript;
        }
        o.onPart && o.onPart(r.final, im);
      };
      s.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return;
        r.on = false;
        if (e.error === "not-allowed" || e.error === "service-not-allowed") micHelp("perm");
        else if (e.error === "audio-capture") micHelp("nomic");
        else if (e.error === "network") micHelp("net");
      };
      s.onend = () => { if (r.on && o.long) { try { boot(); } catch (e) { finish(); } } else finish(); };
      s.start();
    };
    try { boot(); } catch (e) { micHelp("perm"); return; }
    REC = r; btn.classList.add("rec"); btn.innerHTML = "■ Bitir";
    if (o.max) r.cap = setTimeout(stopRec, o.max * 1000);
    o.onStart && o.onStart();
  };
}
function micHelp(kind) {
  const msg = {
    nosr: "Bu tarayıcıda ses tanıma yok. iPhone'da <b>Safari</b>, Android'de <b>Chrome</b> ile aç.",
    perm: isIOS
      ? "Mikrofon ya da ses tanıma izni kapalı. <b>Ayarlar → Safari → Mikrofon → İzin Ver</b> yap ve <b>Ayarlar → Genel → Klavye → Dikteyi Etkinleştir</b>'i aç (Safari'nin ses tanıması buna bağlı). Sonra sayfayı yenile."
      : "Mikrofon izni kapalı. Adres çubuğundaki kilit simgesi → <b>İzinler → Mikrofon → İzin ver</b>, sonra sayfayı yenile.",
    nomic: "Mikrofon bulunamadı ya da başka bir uygulama kullanıyor.",
    net: "Ses tanıma için internet bağlantısı gerekiyor. Bağlantını kontrol edip tekrar dene.",
  }[kind];
  toast(msg, 9000);
}
let toastT;
function toast(html, ms = 3500) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:9;background:#2b3038;color:#fff;border-radius:14px;padding:12px 14px;font-size:15px;box-shadow:0 8px 30px rgba(0,0,0,.4)"; document.body.appendChild(t); t.onclick = () => (t.hidden = true); }
  t.innerHTML = html; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms);
}

// ---------- Karşılaştırma ----------
const words = (s) => String(s).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
function lcsMask(a, b) { // a: hedef, b: duyulan → a'nın hangi öğeleri eşleşti
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const hit = new Array(n).fill(false); let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { hit[i] = true; i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
  return hit;
}
function scoreEN(target, heard) {
  const raw = target.split(/\s+/), tw = raw.map((w) => words(w)[0] || ""), hw = words(heard);
  const hit = lcsMask(tw, hw), n = tw.filter(Boolean).length || 1, ok = hit.filter((h, i) => h && tw[i]).length;
  return { pct: Math.round((ok / n) * 100), html: raw.map((w, i) => `<span class="${!tw[i] || hit[i] ? "w-ok" : "w-bad"}">${esc(w)}</span>`).join(" "), miss: raw.filter((w, i) => tw[i] && !hit[i]) };
}
const kana = (s) => String(s).replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[^぀-ヿ一-龯a-z0-9]/gi, "");
function scoreJA(target, heard) {
  const a = [...kana(target)], b = [...kana(heard)], hit = lcsMask(a, b);
  return Math.round((hit.filter(Boolean).length / (a.length || 1)) * 100);
}
const resBox = (pct, extra = "") => `<div class="res ${pct >= 80 ? "ok" : pct < 50 ? "bad" : ""}"><div class="row" style="justify-content:space-between"><span class="score">${pct}%</span><span>${pct >= 90 ? "Harika! 🎉" : pct >= 75 ? "Çok iyi, bir tur daha." : pct >= 50 ? "Fena değil; altı çizili kelimelere dikkat." : "Bir daha dinle, yavaş ve net söyle."}</span></div>${extra}</div>`;

// ---------- Görünümler ----------
const V = {};
const TABS = [["telaffuz", "🗣️", "Telaffuz"], ["diyalog", "💬", "Diyalog"], ["speaking", "🎤", "Speaking"], ["japonca", "🇯🇵", "Japonca"]];
let cur = P.tab || "telaffuz";
function go(t) { stopRec(); try { speechSynthesis.cancel(); } catch (e) {} cur = t; P.tab = t; save(); render(); window.scrollTo(0, 0); }
function render() {
  $("#tabs").innerHTML = TABS.map(([k, i, n]) => `<button class="${k === cur ? "on" : ""}" data-t="${k}"><span>${i}</span>${n}</button>`).join("");
  $$("#tabs button").forEach((b) => (b.onclick = () => go(b.dataset.t)));
  V[cur]($("#view"));
}
const top = () => `${!SR ? `<div class="warn">Bu tarayıcıda ses tanıma yok. iPhone'da <b>Safari</b>, Android'de <b>Chrome</b> ile aç.</div>` : ""}<p class="lbl" id="cnt">${cntText()}</p>`;

// Telaffuz: cümleler + ses odakları + minimal çiftler
const PRON_ALL = [
  ...PRON.map((x) => ({ s: x.s, tip: x.tip, g: "Genel" })),
  ...SOUND_SETS.flatMap((set, i) => set.s.map((x) => ({ s: x.s, tip: x.tip, g: SOUND_FOCUS[i] || "Ses odağı", ex: set.explain_tr }))),
];
const GROUPS = ["Genel", ...new Set(SOUND_SETS.map((_, i) => SOUND_FOCUS[i] || "Ses odağı"))];
V.telaffuz = (el) => {
  const g = P.pos.pg || "Genel", list = PRON_ALL.filter((x) => x.g === g);
  let i = Math.min(P.pos.p || 0, list.length - 1); const it = list[i];
  el.innerHTML = `${top()}
    <div class="chips" id="grp">${GROUPS.map((x) => `<button class="btn sm ${x === g ? "p" : ""}" data-g="${esc(x)}">${esc(x)}</button>`).join("")}<button class="btn sm ${g === "min" ? "p" : ""}" data-g="min">Ship / sheep</button></div>
    ${g === "min" ? `<div id="mp"></div>` : `<div class="card"><div class="lbl">${i + 1} / ${list.length}${it.ex ? ` · ${esc(it.g)}` : ""}</div>
      <div class="big">${esc(it.s)}</div><div class="lbl">💡 ${esc(it.tip)}</div>
      <div class="row" style="margin-top:10px"><button class="btn" id="ls">▶ Dinle</button><button class="btn" id="sl">🐢 Yavaş</button></div>
      <button class="mic" id="mic">🎤 Söyle</button><div class="tx" id="tx"></div><div id="rs"></div>
      <div class="row" style="justify-content:space-between;margin-top:14px"><button class="btn" id="pv">← Önceki</button><button class="btn" id="nx">Sonraki →</button></div></div>`}`;
  $$("#grp [data-g]").forEach((b) => (b.onclick = () => { P.pos.pg = b.dataset.g; P.pos.p = 0; save(); render(); }));
  if (g === "min") return minimal($("#mp"));
  $("#ls").onclick = () => say(it.s); $("#sl").onclick = () => say(it.s, "en-GB", 0.7);
  $("#pv").onclick = () => { P.pos.p = (i - 1 + list.length) % list.length; save(); render(); };
  $("#nx").onclick = () => { P.pos.p = (i + 1) % list.length; save(); render(); };
  micButton($("#mic"), {
    onStart: () => { $("#tx").innerHTML = "<i>Dinliyorum…</i>"; $("#rs").innerHTML = ""; },
    onPart: (f, im) => ($("#tx").innerHTML = esc(f) + `<i>${esc(im)}</i>`),
    onEnd: (f) => {
      if (!f) { $("#tx").innerHTML = "<i>Ses duyulmadı, tekrar dene.</i>"; return; }
      const r = scoreEN(it.s, f); mark("pron");
      $("#tx").innerHTML = `<span class="lbl">Duyulan:</span> ${esc(f)}`;
      $("#rs").innerHTML = resBox(r.pct, `<div style="margin-top:8px;font-size:18px">${r.html}</div>${r.miss.length ? `<div class="row" style="margin-top:8px">${r.miss.slice(0, 6).map((w) => `<button class="btn sm" data-w="${esc(w)}">▶ ${esc(w)}</button>`).join("")}</div>` : ""}`);
      $$("#rs [data-w]").forEach((b) => (b.onclick = () => say(b.dataset.w, "en-GB", 0.8)));
    },
  });
};
function minimal(el) {
  let pair = MINIMAL[Math.floor(Math.random() * MINIMAL.length)], k = Math.random() < 0.5 ? 0 : 1, tries = 0;
  el.innerHTML = `<div class="card"><h3>Hangisini duydun?</h3><p class="lbl">Dinle, doğru kelimeye dokun. Sonra ikisini de söyle.</p>
    <div class="row"><button class="btn" id="ml">▶ Dinle</button><button class="btn" id="mn">Yeni çift</button></div>
    <div class="row" style="margin-top:12px">${pair.map((w, j) => `<button class="btn" style="flex:1;font-size:20px" data-j="${j}">${esc(w)}</button>`).join("")}</div><div id="mr"></div>
    <hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><div class="big" style="text-align:center">${esc(pair[0])} · ${esc(pair[1])}</div>
    <button class="mic" id="mic">🎤 İkisini sırayla söyle</button><div class="tx" id="tx"></div></div>`;
  $("#ml").onclick = () => say(pair[k], "en-GB", 0.85); $("#mn").onclick = () => minimal(el);
  $$("[data-j]", el).forEach((b) => (b.onclick = () => { tries++; const ok = +b.dataset.j === k; $("#mr").innerHTML = `<div class="res ${ok ? "ok" : "bad"}">${ok ? "Doğru! 🎉" : `Duyduğun: <b>${esc(pair[k])}</b>`}</div>`; if (ok) mark("min"); }));
  micButton($("#mic"), {
    onPart: (f, im) => ($("#tx").innerHTML = esc(f) + `<i>${esc(im)}</i>`),
    onEnd: (f) => { const h = words(f), got = pair.map((w) => h.includes(w.toLowerCase())); $("#tx").innerHTML = `<span class="lbl">Duyulan:</span> ${esc(f || "—")}<br>${pair.map((w, j) => `<span class="${got[j] ? "w-ok" : "w-bad"}">${got[j] ? "✓" : "✗"} ${esc(w)}</span>`).join(" &nbsp; ")}`; if (got.every(Boolean)) mark("min"); },
  });
  setTimeout(() => say(pair[k], "en-GB", 0.85), 300);
}

// Diyalog: karşı taraf konuşur, sen cevaplarsın; önerilen cevap zamanla gizlenir
V.diyalog = (el) => {
  const id = P.pos.d;
  const D = DIALOGS.find((x) => x.id === id);
  if (!D) {
    el.innerHTML = `${top()}<h2>Diyaloglar</h2><p class="lbl">Karşındaki konuşur, sen sesli cevap verirsin. İlk iki seferde örnek cevap görünür, sonra kendi cümleni kurarsın.</p>
      ${DIALOGS.map((d) => `<div class="card" style="cursor:pointer" data-d="${d.id}"><div class="row" style="justify-content:space-between"><b>${esc(d.title)}</b><span class="lbl">${esc(d.lvl)} · ${P.dlg[d.id] || 0} kez</span></div><div class="lbl">${esc(d.tr)}</div></div>`).join("")}`;
    $$("[data-d]", el).forEach((c) => (c.onclick = () => { P.pos.d = c.dataset.d; save(); render(); }));
    return;
  }
  const runs = P.dlg[D.id] || 0, showSample = runs < 2, hideHint = runs >= 4;
  let t = 0;
  el.innerHTML = `<div class="row" style="justify-content:space-between"><button class="btn sm" id="bk">← Diyaloglar</button><span class="lbl">${esc(D.who)} · ${esc(D.lvl)}</span></div>
    <h2 style="margin:12px 0 4px">${esc(D.title)}</h2><p class="lbl">${showSample ? "Örnek cevaplar açık (ilk iki tur)." : hideHint ? "Artık ipucu yok: tamamen kendi cümlen." : "Örnek cevap gizli; sadece Türkçe ipucu var."}</p>
    <div id="chat"></div><div class="card" id="turn"></div>`;
  $("#bk").onclick = () => { P.pos.d = ""; save(); render(); };
  const chat = $("#chat");
  const addB = (txt, me) => { chat.insertAdjacentHTML("beforeend", `<div class="bubble ${me ? "me" : "them"}">${esc(txt)}</div>`); };
  const step = async () => {
    const T = D.turns[t], box = $("#turn");
    if (!T) {
      addB(D.end, false); P.dlg[D.id] = runs + 1; mark("dlg"); save();
      box.innerHTML = `<h3>Bitti! 🎉</h3><p>Bu diyaloğu ${runs + 1}. kez tamamladın.</p><div class="row"><button class="btn p" id="ag">Tekrar</button><button class="btn" id="bk2">Başka diyalog</button></div>`;
      $("#ag").onclick = () => render(); $("#bk2").onclick = () => { P.pos.d = ""; save(); render(); };
      say(D.end); return;
    }
    addB(T.p, false);
    const keys = String(T.k || "").split("/").map((x) => x.trim().toLowerCase()).filter(Boolean);
    box.innerHTML = `<div class="lbl">Sıra sende · ${t + 1}/${D.turns.length}</div>
      ${hideHint ? "" : `<p style="margin:6px 0">🇹🇷 ${esc(T.h)}</p>`}
      ${showSample ? `<p class="lbl">Örnek: <i>${esc(T.s[0])}</i></p>` : ""}
      ${keys.length && !hideHint ? `<p class="lbl">Kullan: ${keys.map((k) => `<b>${esc(k)}</b>`).join(", ")}</p>` : ""}
      <div class="row"><button class="btn sm" id="rp">▶ Tekrar dinle</button>${showSample ? "" : `<button class="btn sm" id="sh">Örnek göster</button>`}<button class="btn sm" id="sk">Atla</button></div>
      <button class="mic" id="mic">🎤 Cevap ver</button><div class="tx" id="tx"></div>`;
    $("#rp").onclick = () => say(T.p);
    if ($("#sh")) $("#sh").onclick = (e) => { e.target.outerHTML = `<span class="lbl">Örnek: <i>${esc(T.s[0])}</i> · <i>${esc(T.s[1] || "")}</i></span>`; };
    $("#sk").onclick = () => { t++; step(); };
    micButton($("#mic"), {
      onPart: (f, im) => ($("#tx").innerHTML = esc(f) + `<i>${esc(im)}</i>`),
      onEnd: (f) => {
        if (!f) { $("#tx").innerHTML = "<i>Ses duyulmadı, tekrar dene.</i>"; return; }
        const low = " " + words(f).join(" ") + " ", used = keys.filter((k) => low.includes(" " + words(k).join(" ") + " "));
        addB(f, true); $("#tx").innerHTML = keys.length ? (used.length ? `<span class="w-ok">✓ ${used.map(esc).join(", ")} kullandın.</span>` : `<span class="lbl">İpucu: “${esc(keys[0])}” kalıbını da dene.</span>`) : "";
        t++; setTimeout(step, 900);
      },
    });
    await say(T.p);
  };
  step();
};

// Speaking: soru sorulur, serbest cevap verirsin; sayılar ve öneriler
const SPK = { p1: [...SPEAKING.p1, ...SPEAKING_EXTRA.p1], p2: [...SPEAKING.p2, ...SPEAKING_EXTRA.p2], p3: [...SPEAKING.p3, ...SPEAKING_EXTRA.p3] };
V.speaking = (el) => {
  const part = P.pos.sp || "p1", list = SPK[part];
  let i = (P.pos["s" + part] || 0) % list.length; const q = list[i], isP2 = part === "p2";
  const qText = isP2 ? q.t : q;
  el.innerHTML = `${top()}<div class="chips" id="pt">${[["p1", "Part 1"], ["p2", "Part 2 · Cue card"], ["p3", "Part 3"]].map(([k, n]) => `<button class="btn sm ${k === part ? "p" : ""}" data-p="${k}">${n}</button>`).join("")}</div>
    <div class="card"><div class="lbl">${{ p1: "Kısa ve doğal: 2–4 cümle", p2: "1 dk hazırlan, 1–2 dk konuş", p3: "Fikir + neden + örnek" }[part]}</div>
      <div class="big">${esc(qText)}</div>
      ${isP2 ? `<div class="lbl">You should say:</div><ul class="tips">${q.b.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
      <div class="row" style="margin-top:10px"><button class="btn" id="ls">▶ Soruyu dinle</button>${isP2 ? `<button class="btn" id="prep">⏱ 1 dk hazırlan</button><span class="timer" id="tm"></span>` : ""}<button class="btn" id="nx">Başka soru</button></div>
      <button class="mic" id="mic">🎤 Cevapla</button><div class="tx" id="tx"></div><div id="rs"></div></div>`;
  $$("#pt [data-p]").forEach((b) => (b.onclick = () => { P.pos.sp = b.dataset.p; save(); render(); }));
  $("#ls").onclick = () => say(qText);
  $("#nx").onclick = () => { P.pos["s" + part] = i + 1; save(); render(); };
  let tmr;
  if (isP2) $("#prep").onclick = () => { let s = 60; clearInterval(tmr); const tick = () => { $("#tm").textContent = s > 0 ? `0:${String(s).padStart(2, "0")}` : "Konuş!"; if (s-- <= 0) { clearInterval(tmr); $("#mic").click(); } }; tick(); tmr = setInterval(tick, 1000); };
  micButton($("#mic"), {
    long: true, max: isP2 ? 130 : 90,
    onStart: () => { clearInterval(tmr); $("#rs").innerHTML = ""; $("#tx").innerHTML = "<i>Dinliyorum… bitince “Bitir”e bas.</i>"; },
    onPart: (f, im) => ($("#tx").innerHTML = esc(f) + `<i>${esc(im)}</i>`),
    onEnd: (f, sec) => {
      if (!f) { $("#tx").innerHTML = "<i>Ses duyulmadı, tekrar dene.</i>"; return; }
      mark("spk"); $("#tx").innerHTML = esc(f);
      $("#rs").innerHTML = analyse(f, sec, part);
    },
  });
};
function analyse(text, sec, part) {
  const w = words(text), n = w.length, wpm = Math.round(n / Math.max(sec, 5) * 60);
  const low = " " + w.join(" ") + " ";
  const FILL = ["um", "uh", "er", "erm", "ah", "hmm", "you know", "i mean", "sort of", "kind of"];
  const fill = FILL.reduce((a, f) => a + (low.split(" " + f + " ").length - 1), 0);
  const link = [...new Set(LINKERS.filter((l) => low.includes(" " + l + " ")))];
  const uniq = Math.round((new Set(w).size / (n || 1)) * 100);
  const want = { p1: [25, 70], p2: [130, 300], p3: [50, 140] }[part];
  const tips = [];
  if (n < want[0]) tips.push(`Cevabın kısa (${n} kelime). ${part === "p2" ? "Part 2'de 2 dakikayı doldurmaya çalış: her madde için 2–3 cümle." : "Bir neden ve bir örnek ekle."}`);
  if (wpm < 90) tips.push("Biraz yavaş konuşuyorsun; hazır kalıplar akıcılığı artırır (I'd say…, The main reason is…).");
  if (wpm > 180) tips.push("Çok hızlısın; cümle aralarında kısa duraklar ver.");
  if (fill > 2) tips.push(`${fill} dolgu sözcüğü (um, like, you know…). Duraksarken “Let me think…” de.`);
  if (!link.length) tips.push("Bağlaç yok: however, for example, on the other hand, as a result gibi bağlaçlar ekle.");
  if (uniq < 55 && n > 30) tips.push("Aynı kelimeleri çok tekrar ediyorsun; eş anlamlılar kullan.");
  if (!tips.length) tips.push("Uzunluk, hız ve bağlaç kullanımı iyi. Şimdi daha az bilinen kelimelerle zenginleştir.");
  return `<div class="stats"><div class="stat"><b>${n}</b>kelime</div><div class="stat"><b>${Math.round(sec)} sn</b>süre</div><div class="stat"><b>${wpm}</b>kelime/dk</div><div class="stat"><b>${fill}</b>dolgu</div><div class="stat"><b>${link.length}</b>bağlaç</div><div class="stat"><b>%${uniq}</b>çeşitlilik</div></div>
    ${link.length ? `<p class="lbl">Kullandığın bağlaçlar: ${link.map(esc).join(", ")}</p>` : ""}<div class="res"><b>Öneriler</b><ul class="tips">${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
    <p class="lbl">Claude'dan band puanı ve örnek cevap istersen bu cevabı ana uygulamada Speaking bölümüne yapıştırabilirsin.</p>`;
}

// Japonca shadowing
V.japonca = (el) => {
  let i = (P.pos.j || 0) % JA_SHADOW.length; const [ja, ro, tr] = JA_SHADOW[i];
  el.innerHTML = `${top()}<h2>Shadowing</h2><p class="lbl">Dinle, aynı ritimle tekrar et. Önce yavaş, sonra normal hızda.</p>
    <div class="card"><div class="lbl">${i + 1} / ${JA_SHADOW.length}</div><div class="big jp" style="font-family:'Noto Sans JP',sans-serif">${esc(ja)}</div>
      <div class="lbl" id="ro" ${P.noRo ? "hidden" : ""}>${esc(ro)}</div><div class="lbl">🇹🇷 ${esc(tr)}</div>
      <div class="row" style="margin-top:10px"><button class="btn" id="ls">▶ Dinle</button><button class="btn" id="sl">🐢 Yavaş</button><button class="btn sm" id="rt">${P.noRo ? "Romaji göster" : "Romaji gizle"}</button></div>
      <button class="mic" id="mic">🎤 Tekrar et</button><div class="tx jp" id="tx"></div><div id="rs"></div>
      <div class="row" style="justify-content:space-between;margin-top:14px"><button class="btn" id="pv">← Önceki</button><button class="btn" id="nx">Sonraki →</button></div></div>`;
  $("#ls").onclick = () => say(ja, "ja-JP", 0.95); $("#sl").onclick = () => say(ja, "ja-JP", 0.7);
  $("#rt").onclick = () => { P.noRo = !P.noRo; save(); render(); };
  $("#pv").onclick = () => { P.pos.j = (i - 1 + JA_SHADOW.length) % JA_SHADOW.length; save(); render(); };
  $("#nx").onclick = () => { P.pos.j = i + 1; save(); render(); };
  micButton($("#mic"), {
    lang: "ja-JP",
    onStart: () => { $("#tx").innerHTML = "<i>聞いています…</i>"; $("#rs").innerHTML = ""; },
    onPart: (f, im) => ($("#tx").innerHTML = esc(f) + `<i>${esc(im)}</i>`),
    onEnd: (f) => {
      if (!f) { $("#tx").innerHTML = "<i>Ses duyulmadı, tekrar dene.</i>"; return; }
      mark("ja"); $("#tx").innerHTML = `<span class="lbl">Duyulan:</span> ${esc(f)}`;
      $("#rs").innerHTML = resBox(scoreJA(ja, f), `<p class="lbl" style="margin:6px 0 0">Tanıma kanji ile yazabilir; puan yaklaşık bir ölçüdür.</p>`);
    },
  });
};

render();
}
