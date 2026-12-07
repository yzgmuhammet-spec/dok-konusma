// Kişiselleştirme verileri: seviye testi gramer etiketleri, 2. test seti, seviyeye göre kelime ve başlangıç ünitesi
// g = GRAMMAR dizisindeki konu (−1 = kelime bilgisi)
[0, 1, 7, 0, 3, 5, 4, -1, 3, 1, 9, 16, 15, -1, 3, 5, -1, -1, 15, 14].forEach((g, i) => { if (PLACEMENT[i]) PLACEMENT[i].g = g; });

const PLACEMENT2 = [
  { q: "My brother ___ in a bank.", o: ["work", "works", "is work", "working"], a: 1, l: 1, g: 0 },
  { q: "We ___ to Antalya last summer.", o: ["go", "have gone", "went", "were go"], a: 2, l: 1, g: 1 },
  { q: "How ___ people came to the party?", o: ["much", "many", "lot", "few of"], a: 1, l: 1, g: 7 },
  { q: "I'm ___ my sister.", o: ["taller than", "more tall than", "tallest than", "tall as"], a: 0, l: 1, g: 11 },
  { q: "Look at those clouds! It ___ rain.", o: ["will", "is going to", "rains", "is raining to"], a: 1, l: 2, g: 2 },
  { q: "You ___ wear a seatbelt. It's the law.", o: ["should", "might", "have to", "could"], a: 2, l: 2, g: 8 },
  { q: "I'm looking forward ___ you.", o: ["to see", "seeing", "to seeing", "see"], a: 2, l: 2, g: 9 },
  { q: "The meeting is ___ Monday ___ 10 am.", o: ["in / at", "on / at", "at / on", "on / in"], a: 1, l: 2, g: 12 },
  { q: "Choose the closest meaning: 'essential'", o: ["optional", "very important", "expensive", "difficult"], a: 1, l: 2, g: -1 },
  { q: "She said she ___ tired.", o: ["is", "was", "be", "has"], a: 1, l: 3, g: 10 },
  { q: "If I were you, I ___ apply for that job.", o: ["will", "would", "am", "had"], a: 1, l: 3, g: 3 },
  { q: "___ the weather was bad, we went hiking.", o: ["Despite", "Although", "However", "Because"], a: 1, l: 3, g: 13 },
  { q: "Choose the closest meaning: 'decline' (noun)", o: ["growth", "decrease", "decision", "delay"], a: 1, l: 3, g: 17 },
  { q: "The report ___ by the end of next week.", o: ["will finish", "will be finished", "finishes", "is finish"], a: 1, l: 3, g: 4 },
  { q: "He ___ the keys — the door is still locked.", o: ["must take", "can't have taken", "must have took", "should take"], a: 1, l: 4, g: 8 },
  { q: "The government should invest more ___ public transport.", o: ["on", "at", "in", "for"], a: 2, l: 4, g: 12 },
  { q: "Choose the most academic word: 'a big increase'", o: ["a huge rise", "a substantial increase", "a lot more", "a giant growth"], a: 1, l: 4, g: -1 },
  { q: "___ having little money, they were very happy.", o: ["Although", "Despite", "Even", "However"], a: 1, l: 4, g: 13 },
  { q: "Little ___ that his life was about to change.", o: ["he knew", "did he know", "he did know", "knew he"], a: 1, l: 5, g: 15 },
  { q: "It is the lack of funding ___ is the main obstacle.", o: ["what", "that", "where", "who"], a: 1, l: 5, g: 15 },
];

// Seviyeye göre kelime kategorileri (günün kelimeleri, kilit ekranı)
const LEVEL_CATS = {
  A2: ["expr", "phrasal", "slang"],
  B1: ["expr", "phrasal", "slang", "idiom"],
  B2: ["idiom", "phrasal", "acad", "proverb"],
  C1: ["acad", "idiom", "proverb"],
  C2: ["acad", "idiom", "proverb"],
};
// Seviyeye göre önerilen başlangıç ünitesi (0 tabanlı)
const START_UNIT = { A0: 0, A2: 0, B1: 0, B2: 4, C1: 8, C2: 12 };
// Seviyeye göre ünitelerin zorluk etiketi (COURSE sırasıyla)
const UNIT_LEVEL = ["B1", "B1", "B1", "B1", "B1", "B1", "B2", "B2", "B2", "B2", "B1", "B2", "B2", "B2", "B2", "C1", "B1", "B1", "B2", "B2", "B1", "B1", "B2", "B2"];
const PLACEMENT1 = PLACEMENT;
