import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "IELTS'te iyi puan almak";

export const tr: ExampleSet = {
  career: {
    goal: "veri analisti olmak",
    name: "Veri analisti",
    skipped: "SQL temelleri",
    topics: [
      { lessons: 6, title: "SQL'de JOIN'ler" },
      { lessons: 8, title: "Gruplama ve GROUP BY" },
      { lessons: 20, title: "Veri analizi için Python" },
      { lessons: 10, title: "Power BI ile panolar" },
      { lessons: 6, title: "Portfolyo ve teknik mülakatlar" },
    ],
  },
  exam: {
    goal: "YKS'ye hazırlanmak",
    headline: "YKS'ye hazırlanmak",
    label: "YKS",
    lessons: {
      next: "Olasılık",
      title: "Türev",
      titles: ["Türev neyi ölçer", "Çarpımın türevi", "Zincir kuralı"],
    },
    more: ["KPSS'ye hazırlanmak", WRITING_GOAL],
    topics: [
      "Problemler",
      "Paragraf",
      "Basınç",
      "Üslü sayılar",
      "Türev",
      "Kuvvet ve hareket",
      "Fonksiyonlar",
      "Dil bilgisi",
      "Kimyasal tepkimeler",
      "Hücre",
      "Osmanlı tarihi",
      "İklim",
      "Olasılık",
      "Sözcükte anlam",
    ],
  },
  exams: "YKS, LGS, KPSS, ALES veya okul sınavı",
  goals: {
    anything: "kuantum fiziğini anlamak",
    business: "ilk 10 müşterimi kazanmak",
    language: "Londra'da yaşamak için İngilizce konuşmak",
    school: "lineer cebir sınavımı geçmek",
  },
  move: "london",
  topic: {
    chapters: [
      "Klasik fizik neden yetmedi",
      "Işık dalga mı, parçacık mı?",
      "Bohr atom modeli",
      "Belirsizlik ilkesi",
      "Kuantum dolanıklığı",
    ],
    laterChapters: 7,
    name: "Sıfırdan kuantum fiziği",
    subjects: "Kuantum fiziği, sanat tarihi, borsanın nasıl işlediği",
  },
  writing: {
    goal: WRITING_GOAL,
    lessons: {
      next: "Speaking",
      title: "Writing Task 2",
      titles: ["Soruyu doğru okumak", "Fikirleri düzenlemek", "Puan getiren bağlaçlar"],
    },
  },
};
