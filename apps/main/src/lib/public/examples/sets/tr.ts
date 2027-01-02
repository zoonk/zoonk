import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "IELTS'te iyi puan almak";

export const tr: ExampleSet = {
  career: { goal: "veri analisti olmak", topics: ["SQL'de JOIN'ler", "Veri analizi için Python"] },
  currency: "try",
  exam: {
    goal: "YKS'ye hazırlanmak",
    label: "YKS",
    lessons: {
      next: "Olasılık",
      title: "Türev",
      titles: ["Türev neyi ölçer", "Çarpımın türevi", "Zincir kuralı"],
    },
    more: ["KPSS'ye hazırlanmak", WRITING_GOAL],
  },
  exams: "YKS, LGS, KPSS, ALES veya okul sınavı",
  goals: {
    anything: "kuantum fiziğini anlamak",
    business: "ilk 10 müşterimi bulmak",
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
    name: "Sıfırdan kuantum fiziği",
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
