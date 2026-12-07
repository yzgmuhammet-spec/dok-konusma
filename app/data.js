// IELTS Koçu — içerik bankası (özgün metinler)
const VOCAB = [
  { w: "ubiquitous", tr: "her yerde bulunan", ex: "Smartphones have become ubiquitous in modern society.", topic: "Teknoloji" },
  { w: "detrimental", tr: "zararlı", ex: "Excessive screen time can be detrimental to children's health.", topic: "Sağlık" },
  { w: "mitigate", tr: "hafifletmek, azaltmak", ex: "Governments must act to mitigate the effects of climate change.", topic: "Çevre" },
  { w: "unprecedented", tr: "eşi görülmemiş", ex: "The city experienced unprecedented growth in the last decade.", topic: "Genel" },
  { w: "inevitable", tr: "kaçınılmaz", ex: "Some degree of change is inevitable in any organisation.", topic: "Genel" },
  { w: "substantial", tr: "önemli, büyük miktarda", ex: "There was a substantial increase in tourism after 2010.", topic: "Task 1" },
  { w: "fluctuate", tr: "dalgalanmak", ex: "Oil prices fluctuated sharply throughout the year.", topic: "Task 1" },
  { w: "plummet", tr: "hızla düşmek", ex: "Sales plummeted during the economic crisis.", topic: "Task 1" },
  { w: "surge", tr: "ani artış", ex: "There was a surge in demand for electric cars.", topic: "Task 1" },
  { w: "consequently", tr: "sonuç olarak", ex: "Prices rose; consequently, demand fell.", topic: "Bağlaç" },
  { w: "nevertheless", tr: "yine de", ex: "The plan was expensive. Nevertheless, it was approved.", topic: "Bağlaç" },
  { w: "furthermore", tr: "ayrıca, üstelik", ex: "Furthermore, public transport reduces air pollution.", topic: "Bağlaç" },
  { w: "whereas", tr: "oysa, -iken", ex: "Some people prefer cities, whereas others enjoy rural life.", topic: "Bağlaç" },
  { w: "advocate", tr: "savunmak, savunucu", ex: "Many experts advocate a four-day working week.", topic: "Görüş" },
  { w: "controversial", tr: "tartışmalı", ex: "Animal testing remains a controversial issue.", topic: "Görüş" },
  { w: "perspective", tr: "bakış açısı", ex: "Travel gives young people a broader perspective on life.", topic: "Görüş" },
  { w: "sustainable", tr: "sürdürülebilir", ex: "We need more sustainable sources of energy.", topic: "Çevre" },
  { w: "deplete", tr: "tüketmek", ex: "Overfishing has depleted fish stocks in many oceans.", topic: "Çevre" },
  { w: "emission", tr: "salınım, emisyon", ex: "Carbon emissions must be cut by half.", topic: "Çevre" },
  { w: "urbanisation", tr: "kentleşme", ex: "Rapid urbanisation puts pressure on housing.", topic: "Toplum" },
  { w: "affluent", tr: "varlıklı, zengin", ex: "Affluent countries consume most of the world's resources.", topic: "Toplum" },
  { w: "disparity", tr: "eşitsizlik, fark", ex: "There is a growing disparity between rich and poor.", topic: "Toplum" },
  { w: "integral", tr: "ayrılmaz, temel", ex: "Sport is an integral part of school life.", topic: "Eğitim" },
  { w: "curriculum", tr: "müfredat", ex: "Coding should be included in the school curriculum.", topic: "Eğitim" },
  { w: "acquire", tr: "edinmek", ex: "Children acquire languages more easily than adults.", topic: "Eğitim" },
  { w: "compulsory", tr: "zorunlu", ex: "Should university education be compulsory?", topic: "Eğitim" },
  { w: "sedentary", tr: "hareketsiz", ex: "A sedentary lifestyle increases the risk of disease.", topic: "Sağlık" },
  { w: "obesity", tr: "obezite", ex: "Childhood obesity is rising in many countries.", topic: "Sağlık" },
  { w: "innovation", tr: "yenilik", ex: "Innovation drives economic growth.", topic: "Teknoloji" },
  { w: "obsolete", tr: "modası geçmiş, eskimiş", ex: "Many jobs will become obsolete because of automation.", topic: "Teknoloji" },
  { w: "reliance", tr: "bağımlılık, güvenme", ex: "Our reliance on technology is increasing.", topic: "Teknoloji" },
  { w: "phenomenon", tr: "olgu, fenomen", ex: "Remote working is a relatively new phenomenon.", topic: "Genel" },
  { w: "significant", tr: "önemli, kayda değer", ex: "This had a significant impact on the economy.", topic: "Genel" },
  { w: "allocate", tr: "tahsis etmek", ex: "More funding should be allocated to healthcare.", topic: "Toplum" },
  { w: "incentive", tr: "teşvik", ex: "Tax incentives encourage companies to go green.", topic: "Ekonomi" },
  { w: "expenditure", tr: "harcama", ex: "Government expenditure on education doubled.", topic: "Ekonomi" },
  { w: "prosperity", tr: "refah", ex: "Trade has brought prosperity to the region.", topic: "Ekonomi" },
  { w: "hinder", tr: "engellemek", ex: "Poor infrastructure can hinder development.", topic: "Genel" },
  { w: "enhance", tr: "geliştirmek, artırmak", ex: "Reading can enhance your vocabulary.", topic: "Genel" },
  { w: "crucial", tr: "çok önemli, kritik", ex: "Sleep is crucial for memory and learning.", topic: "Genel" },
  { w: "diverse", tr: "çeşitli", ex: "London has a diverse population.", topic: "Toplum" },
  { w: "heritage", tr: "miras", ex: "Governments should protect cultural heritage.", topic: "Kültür" },
  { w: "globalisation", tr: "küreselleşme", ex: "Globalisation has changed local cultures.", topic: "Kültür" },
  { w: "accommodate", tr: "barındırmak, uyum sağlamak", ex: "The stadium can accommodate 50,000 people.", topic: "Genel" },
  { w: "thorough", tr: "titiz, kapsamlı", ex: "A thorough investigation was carried out.", topic: "Telaffuz" },
  { w: "comfortable", tr: "rahat", ex: "I feel comfortable speaking in public now.", topic: "Telaffuz" },
  { w: "vegetable", tr: "sebze", ex: "Fresh vegetables are essential for a healthy diet.", topic: "Telaffuz" },
  { w: "particularly", tr: "özellikle", ex: "I particularly enjoy reading about history.", topic: "Telaffuz" },
];

const PRON = [
  { s: "I think the weather in my hometown is quite pleasant.", tip: "'th' sesi: dilinizi dişlerinizin arasına koyun (think, the, weather)." },
  { s: "Three thousand people thought it was worth it.", tip: "'th' /θ/ sesini 't' veya 's' gibi söylemeyin." },
  { s: "The vegetables were very fresh and very cheap.", tip: "'v' ve 'w' farkı: 'v' için üst dişler alt dudağa değer." },
  { s: "Would you rather work or travel after university?", tip: "'w' için dudaklar yuvarlanır, dişler dudağa değmez." },
  { s: "She sells seashells by the seashore.", tip: "'s' ve 'sh' sesleri arasındaki farka dikkat." },
  { s: "I live in a small village near the sea.", tip: "Kısa /ɪ/ (live) ve uzun /iː/ (leave, sea) farkı." },
  { s: "It was a comfortable and particularly interesting journey.", tip: "Vurgu: COMfortable (3 hece: COMF-ta-ble), parTIcularly." },
  { s: "Technology has had a significant impact on education.", tip: "Kelime vurgusu: tech-NO-lo-gy, sig-NI-fi-cant, IM-pact (isim)." },
  { s: "In my opinion, the government should invest more in public transport.", tip: "'government' kelimesinde ortadaki 'n' genelde zayıf söylenir: GUV-ment." },
  { s: "Although it was raining, we decided to go for a walk.", tip: "'walk' kelimesindeki 'l' okunmaz. 'although' sonundaki 'gh' de okunmaz." },
  { s: "I would like to talk about a memorable trip I took last year.", tip: "Bağlantılı konuşma: 'talk about' → 'tal-kabout'." },
  { s: "The world is changing faster than ever before.", tip: "'world' zor bir kelimedir: /wɜːld/ — 'vörld' değil." },
  { s: "Environmental problems require international cooperation.", tip: "Uzun kelimelerde vurgu: en-vi-ron-MEN-tal, in-ter-NA-tion-al." },
  { s: "Children should be encouraged to read books every day.", tip: "'encouraged' /ɪnˈkʌrɪdʒd/ — sondaki 'ed' sadece /d/ olarak çıkar." },
  { s: "I'd rather stay at home than go out on a cold evening.", tip: "Kısaltmalar (I'd) doğal konuşmanın parçasıdır, akıcılık puanını artırır." },
];

const SPEAKING = {
  p1: [
    "Do you work or are you a student?",
    "What do you like most about your hometown?",
    "How do you usually spend your weekends?",
    "Do you prefer reading books or watching films? Why?",
    "How often do you use your mobile phone?",
    "What kind of music do you enjoy?",
    "Do you like cooking? Why or why not?",
    "Is there anything you would like to learn in the future?",
    "Do you prefer mornings or evenings?",
    "How important is the weather to you?",
  ],
  p2: [
    { t: "Describe a place you visited that you particularly liked.", b: ["where it was", "when you went there", "what you did there", "and explain why you liked it so much"] },
    { t: "Describe a person who has influenced you.", b: ["who this person is", "how you know them", "what they did", "and explain how they influenced you"] },
    { t: "Describe a skill you would like to learn.", b: ["what the skill is", "why you want to learn it", "how you would learn it", "and explain how it would help you"] },
    { t: "Describe a book or film that made you think.", b: ["what it was", "when you read or watched it", "what it was about", "and explain why it made you think"] },
    { t: "Describe a time when you helped someone.", b: ["who you helped", "what the situation was", "how you helped", "and explain how you felt about it"] },
  ],
  p3: [
    "Why do you think people enjoy travelling to other countries?",
    "Do you think technology has made people more or less social?",
    "Should governments spend more money on public transport or on roads?",
    "How has education changed in your country in recent years?",
    "Is it better for children to grow up in the city or the countryside?",
    "What are the advantages and disadvantages of working from home?",
    "Why do some people find it hard to protect the environment in their daily lives?",
    "Do you think older people and young people have different values?",
  ],
};

const WRITING = [
  { task: 2, min: 250, time: 40, p: "Some people believe that university education should be free for everyone, while others think students should pay for their own studies. Discuss both views and give your own opinion." },
  { task: 2, min: 250, time: 40, p: "In many countries, people are spending more time working and less time with their families. What are the causes of this? What can be done to solve this problem?" },
  { task: 2, min: 250, time: 40, p: "Some people think that the best way to reduce crime is to give longer prison sentences. Others believe there are better ways. Discuss both views and give your opinion." },
  { task: 2, min: 250, time: 40, p: "Technology is making communication easier, but people are becoming more isolated. To what extent do you agree or disagree?" },
  { task: 2, min: 250, time: 40, p: "Many people believe that protecting the environment is the responsibility of governments, not individuals. To what extent do you agree or disagree?" },
  { task: 1, min: 150, time: 20, p: "The table below shows the percentage of households with internet access in three countries in 2000, 2010 and 2020. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
    table: [["Ülke", "2000", "2010", "2020"], ["Country A", "15%", "62%", "94%"], ["Country B", "8%", "35%", "71%"], ["Country C", "30%", "78%", "97%"]] },
  { task: 1, min: 150, time: 20, p: "The table below shows how many visitors (in millions) went to four museums in one city between 2015 and 2023. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
    table: [["Müze", "2015", "2019", "2021", "2023"], ["Science Museum", "2.1", "2.8", "0.9", "3.0"], ["Art Gallery", "3.5", "3.9", "1.2", "3.4"], ["History Museum", "1.4", "1.6", "0.6", "2.2"], ["Toy Museum", "0.5", "0.4", "0.2", "0.3"]] },
];

const READING = [
  {
    title: "The Quiet Return of the Urban Forest",
    text: `For much of the twentieth century, city planners regarded trees as decoration: pleasant to look at, but secondary to roads, housing and commerce. When budgets tightened, tree-planting programmes were usually the first to be cut. In recent decades, however, this attitude has shifted dramatically, and the so-called "urban forest" is now viewed as essential infrastructure.

The change has been driven largely by research into the cooling effect of vegetation. During heatwaves, streets lined with mature trees can be several degrees cooler than nearby streets without them. Leaves provide shade, and the water they release into the air absorbs heat. As summers grow hotter, some cities have calculated that planting trees is cheaper than treating the health problems caused by extreme heat.

Trees also help to manage rainwater. In heavily built-up areas, rain falls onto concrete and asphalt and rushes into drains, which can overflow during storms. Tree roots and the soil around them absorb a significant portion of this water, reducing the risk of flooding. Some engineers now design "tree pits" specifically to capture runoff from pavements.

Nevertheless, creating an urban forest is not simply a matter of planting as many trees as possible. Young trees in cities face difficult conditions: compacted soil, limited space for roots, pollution and damage from vehicles. A large proportion die within their first few years. Experts therefore stress that maintenance — watering, pruning and protecting young trees — is as important as planting itself.

There are also questions of fairness. Studies in several countries have found that wealthier neighbourhoods tend to have far more tree cover than poorer ones. As a result, the residents who are most vulnerable to heat often receive the least protection. A growing number of cities have begun to prioritise planting in these under-served areas, arguing that access to green space should not depend on income.`,
    q: [
      { type: "tfng", q: "In the twentieth century, tree-planting was often cut when money was short.", a: "TRUE" },
      { type: "tfng", q: "Trees can make streets cooler by up to fifteen degrees.", a: "NOT GIVEN" },
      { type: "tfng", q: "Tree roots increase the risk of flooding in cities.", a: "FALSE" },
      { type: "tfng", q: "Most young trees planted in cities survive their first few years.", a: "FALSE" },
      { type: "mc", q: "According to experts, what is as important as planting trees?", o: ["Choosing the right species", "Looking after young trees", "Building wider roads", "Reducing pollution"], a: 1 },
      { type: "mc", q: "What problem is described in the final paragraph?", o: ["Trees are too expensive for poor cities", "Rich areas have more trees than poor areas", "Residents do not want trees near their homes", "Trees cause damage to buildings"], a: 1 },
    ],
  },
  {
    title: "Why We Forget — and Why It Matters",
    text: `Forgetting is usually seen as a failure of memory, something to be avoided or corrected. Yet many psychologists now argue that forgetting plays a vital role in how the brain works. If we remembered every detail of every day, they suggest, it would be much harder to make decisions or to recognise general patterns.

One of the earliest scientific studies of forgetting was carried out in the 1880s by the German researcher Hermann Ebbinghaus. Testing himself with lists of meaningless syllables, he found that memory declines very quickly at first and then more slowly. This pattern, known as the "forgetting curve", has been confirmed by many later studies.

Ebbinghaus also discovered that reviewing information at increasing intervals greatly improves long-term retention. This technique, now called spaced repetition, is widely used in language-learning software. Instead of studying a word fifty times in one evening, a learner might see it after one day, then three days, then a week, then a month. Each review comes just as the memory is beginning to fade, which appears to strengthen it.

Sleep is another important factor. During sleep, the brain seems to replay and reorganise the experiences of the day, strengthening some memories and allowing others to weaken. Students who sleep well after studying typically remember more than those who stay up late revising.

Finally, emotion affects what we keep. Events connected to strong feelings, whether positive or negative, are generally remembered more clearly. Teachers who make lessons surprising or personally meaningful may therefore help their students to remember more, not because the content is easier, but because it matters to them.`,
    q: [
      { type: "tfng", q: "Some psychologists believe forgetting is useful for the brain.", a: "TRUE" },
      { type: "tfng", q: "Ebbinghaus tested his memory using words from everyday language.", a: "FALSE" },
      { type: "tfng", q: "Ebbinghaus wrote a book about language teaching.", a: "NOT GIVEN" },
      { type: "mc", q: "In spaced repetition, when is the best time to review a word?", o: ["Immediately after learning it", "Fifty times in one evening", "When the memory is starting to fade", "Only once a month"], a: 2 },
      { type: "mc", q: "What does the writer say about sleep?", o: ["It weakens all memories", "It helps the brain organise memories", "It is less important than revision", "It only matters for children"], a: 1 },
      { type: "tfng", q: "We tend to remember emotional events more clearly.", a: "TRUE" },
    ],
  },
];

const LISTENING = [
  {
    title: "Spor merkezi üyeliği (Section 1 tarzı)",
    text: "Good morning, Riverside Sports Centre. Yes, of course, I can tell you about our memberships. We have three types. The basic membership costs twenty-eight pounds a month and gives you access to the gym and the swimming pool. The premium membership is forty-five pounds a month and also includes all fitness classes. For students, we offer a discount of fifteen percent on both options. The centre is open from six in the morning until ten at night on weekdays, and from eight until eight at weekends. If you'd like to join, you'll need to bring a photo and proof of address. Our address is 52 Mill Lane, that's M-I-L-L Lane. And if you join before the end of this month, you'll get a free towel and a water bottle.",
    q: [
      { q: "Basic membership costs £____ per month.", a: ["28", "twenty-eight", "twenty eight"] },
      { q: "Premium membership includes all fitness ______.", a: ["classes"] },
      { q: "Students get a ____% discount.", a: ["15", "fifteen"] },
      { q: "At weekends the centre closes at ____ pm.", a: ["8", "eight"] },
      { q: "To join, bring a photo and proof of ______.", a: ["address"] },
      { q: "The centre's address: 52 ______ Lane.", a: ["mill"] },
    ],
  },
  {
    title: "Uyku araştırması (Section 4 tarzı)",
    text: "Today I'd like to talk about the relationship between sleep and learning. In a recent study, researchers divided one hundred and twenty university students into two groups. Both groups studied a list of vocabulary in the evening. The first group then slept for a full eight hours, while the second group stayed awake until the early morning. The next day, the students who had slept remembered around thirty percent more words. Interestingly, the difference was even larger one week later. The researchers believe that during deep sleep, the brain transfers information from short-term storage in the hippocampus to longer-term storage in the cortex. They also found that a short nap of around twenty minutes in the afternoon produced a smaller but still noticeable benefit. Their main recommendation for students is simple: avoid studying late into the night before an exam, and protect your sleep instead.",
    q: [
      { q: "The study involved ______ university students.", a: ["120", "one hundred and twenty", "one hundred twenty"] },
      { q: "Students studied a list of ______ in the evening.", a: ["vocabulary", "words"] },
      { q: "Students who slept remembered about ____% more words.", a: ["30", "thirty"] },
      { q: "Information moves from the hippocampus to the ______.", a: ["cortex"] },
      { q: "A nap of about ____ minutes also helped.", a: ["20", "twenty"] },
    ],
  },
];

const LINKERS = ["however", "moreover", "furthermore", "in addition", "therefore", "consequently", "nevertheless", "on the other hand", "whereas", "although", "despite", "in contrast", "for example", "for instance", "as a result", "in conclusion", "to sum up", "firstly", "secondly", "finally", "while", "thus", "hence", "similarly", "in my opinion", "i believe", "overall", "because", "since", "unless", "even though", "not only", "such as"];
const FILLERS = ["um", "uh", "er", "erm", "ah", "like", "you know", "i mean", "sort of", "kind of", "basically", "actually"];

// ===== Seviye testi (A1→C1, artan zorluk) =====
const PLACEMENT = [
  { q: "She ___ to work every day.", o: ["go", "goes", "going", "gone"], a: 1, l: 1 },
  { q: "I ___ TV when you called.", o: ["watched", "was watching", "am watching", "have watched"], a: 1, l: 1 },
  { q: "There isn't ___ milk left.", o: ["some", "many", "any", "a"], a: 2, l: 1 },
  { q: "He's lived here ___ 2015.", o: ["for", "since", "from", "during"], a: 1, l: 2 },
  { q: "If it rains tomorrow, we ___ at home.", o: ["stay", "would stay", "will stay", "stayed"], a: 2, l: 2 },
  { q: "This is the book ___ I told you about.", o: ["who", "what", "which", "whose"], a: 2, l: 2 },
  { q: "The bridge ___ in 1890.", o: ["built", "was built", "has built", "is building"], a: 1, l: 2 },
  { q: "Choose the closest meaning: 'reluctant'", o: ["eager", "unwilling", "tired", "angry"], a: 1, l: 3 },
  { q: "If I ___ more time, I would learn Japanese.", o: ["have", "had", "will have", "would have"], a: 1, l: 3 },
  { q: "By the time we arrived, the film ___.", o: ["started", "has started", "had started", "was starting"], a: 2, l: 3 },
  { q: "She suggested ___ a taxi.", o: ["to take", "taking", "take", "to taking"], a: 1, l: 3 },
  { q: "The number of tourists ___ sharply since 2020.", o: ["has risen", "have risen", "rose up", "has raised"], a: 0, l: 3 },
  { q: "Not only ___ late, but he also forgot the tickets.", o: ["he was", "was he", "he is", "did he"], a: 1, l: 4 },
  { q: "Choose the closest meaning: 'exacerbate'", o: ["improve", "make worse", "explain", "ignore"], a: 1, l: 4 },
  { q: "Had I known about the problem, I ___ it.", o: ["would fix", "will have fixed", "would have fixed", "had fixed"], a: 2, l: 4 },
  { q: "The proposal was rejected, ___ surprised nobody.", o: ["that", "what", "which", "it"], a: 2, l: 4 },
  { q: "Which is the most formal? 'The results ___ that…'", o: ["show", "indicate", "say", "tell"], a: 1, l: 4 },
  { q: "Choose the closest meaning: 'ubiquitous'", o: ["rare", "everywhere", "ancient", "expensive"], a: 1, l: 5 },
  { q: "Scarcely ___ the room when the phone rang.", o: ["I had entered", "had I entered", "I entered", "did I entered"], a: 1, l: 5 },
  { q: "His argument, ___ persuasive at first, collapses under scrutiny.", o: ["despite", "however", "albeit", "whereas"], a: 2, l: 5 },
];
const LEVELS = [
  { id: "A2", band: "4.0–4.5", tr: "Temel seviye" },
  { id: "B1", band: "5.0–5.5", tr: "Orta seviye" },
  { id: "B2", band: "6.0–6.5", tr: "Orta-üstü" },
  { id: "C1", band: "7.0–7.5", tr: "İleri seviye" },
  { id: "C2", band: "8.0+", tr: "Ustalık" },
  { id: "A0", band: "—", tr: "Sıfırdan başlangıç" },
];

// ===== Kurs müfredatı: IELTS'in en sık konuları + her ünitede bir gramer odağı =====
const COURSE = [
  { t: "Education & Learning", g: "Present simple vs present continuous", s: "Part 1 cevaplarını genişletme" },
  { t: "Technology", g: "Present perfect vs past simple", s: "Task 2: Giriş paragrafı yazma" },
  { t: "The Environment", g: "Zero & first conditionals", s: "Reading: True / False / Not Given" },
  { t: "Health & Lifestyle", g: "Modal verbs (should, must, might)", s: "Part 2: 2 dakika konuşma stratejisi" },
  { t: "Work & Careers", g: "Gerunds and infinitives", s: "Listening: Section 1 form doldurma" },
  { t: "Cities & Urbanisation", g: "Comparatives and superlatives", s: "Task 1: Karşılaştırma dili" },
  { t: "Trends & Data", g: "Describing change (rise, fall, fluctuate)", s: "Task 1: Grafik/tablo betimleme" },
  { t: "Crime & Punishment", g: "Passive voice", s: "Task 2: Discuss both views" },
  { t: "Media & Advertising", g: "Relative clauses", s: "Reading: Matching headings" },
  { t: "Globalisation & Culture", g: "Second & third conditionals", s: "Part 3: Görüşü savunma" },
  { t: "Travel & Tourism", g: "Articles (a, an, the, zero)", s: "Listening: Haritalar ve yön tarifi" },
  { t: "Family & Society", g: "Linking words & cohesion", s: "Task 2: Problem–solution" },
  { t: "Science & Research", g: "Reported speech & hedging", s: "Reading: Summary completion" },
  { t: "Arts & Leisure", g: "Adjective order & collocations", s: "Part 2: Deneyim anlatma" },
  { t: "Economy & Money", g: "Complex sentences (although, whereas)", s: "Task 2: Advantages vs disadvantages" },
  { t: "Government & Policy", g: "Inversion & emphasis for Band 7+", s: "Tam deneme sınavı stratejileri" },
];

const GRAMMAR = [
  "Present tenses (simple, continuous, perfect)", "Past tenses (simple, continuous, perfect)", "Future forms (will, going to, present continuous)",
  "Conditionals (0, 1, 2, 3 and mixed)", "Passive voice", "Relative clauses (defining & non-defining)", "Articles (a / an / the / zero)",
  "Countable & uncountable nouns", "Modal verbs of obligation & possibility", "Gerunds vs infinitives", "Reported speech",
  "Comparatives & superlatives", "Prepositions of time and place", "Linking words for IELTS Writing", "Complex sentences for Band 7+",
  "Inversion & cleft sentences", "Subject–verb agreement", "Describing trends (Task 1 grammar)",
];

const MINIMAL = [
  ["ship", "sheep"], ["live", "leave"], ["think", "sink"], ["three", "tree"], ["vest", "west"], ["very", "worry"],
  ["full", "fool"], ["bad", "bed"], ["cat", "cut"], ["walk", "work"], ["light", "right"], ["they", "day"],
];
const SOUND_FOCUS = ["/θ/ ve /ð/ (th sesleri)", "/v/ ve /w/", "/ɪ/ ve /iː/ (ship–sheep)", "/æ/ ve /e/ (bad–bed)", "-ed sonekleri (/t/, /d/, /ɪd/)", "Kelime vurgusu (word stress)", "Schwa /ə/ ve zayıf biçimler", "Bağlantılı konuşma (linking)", "Cümle tonlaması (intonation)"];

const RESOURCES = [
  { g: "BBC Learning English", items: [
    ["BBC Learning English — ana sayfa", "https://www.bbc.co.uk/learningenglish/", "Seviyelere göre kurslar, haftalık yeni içerik."],
    ["6 Minute English", "https://www.bbc.co.uk/learningenglish/english/features/6-minute-english", "Her hafta 6 dakikalık podcast + transkript. Listening ve kelime için ideal; Part 3 konularıyla örtüşür."],
    ["The English We Speak", "https://www.bbc.co.uk/learningenglish/english/features/the-english-we-speak", "Günlük deyimler — Speaking'de doğal dil için."],
    ["Pronunciation", "https://www.bbc.co.uk/learningenglish/english/features/pronunciation", "İngiliz aksanıyla ses ses telaffuz videoları."],
  ] },
  { g: "Resmi IELTS kaynakları", items: [
    ["IELTS.org — hazırlık kaynakları", "https://ielts.org/take-a-test/preparation-resources", "Resmi örnek sorular ve sınav formatı."],
    ["Cambridge English — IELTS hazırlık", "https://www.cambridgeenglish.org/exams-and-tests/ielts/preparation/", "Cambridge'in ücretsiz örnek testleri."],
    ["British Council — Take IELTS", "https://takeielts.britishcouncil.org/", "Ücretsiz deneme testleri ve haftalık ipuçları."],
    ["British Council — LearnEnglish", "https://learnenglish.britishcouncil.org/", "Gramer, kelime ve okuma alıştırmaları."],
  ] },
  { g: "Araçlar", items: [
    ["YouGlish", "https://youglish.com/", "Bir kelimenin gerçek videolarda nasıl söylendiğini dinle."],
    ["Cambridge Dictionary", "https://dictionary.cambridge.org/", "UK/US telaffuz, IPA ve örnek cümleler."],
    ["IELTS Liz", "https://ieltsliz.com/", "Eski bir sınav görevlisinden strateji ve örnek cevaplar."],
  ] },
];
