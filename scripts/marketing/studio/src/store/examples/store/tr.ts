import { type StoreSample } from "../../store-examples";

export const tr: StoreSample = {
  algebra: {
    goal: "cebir öğrenmek",
    lessons: ["Değişken nedir?", "x değerini bul", "Çözümünü kontrol et"],
    title: "Cebirin temelleri",
  },
  chart: {
    day: "Gün",
    days: ["Cum", "Cmt", "Paz"],
    question: "Cumartesiden pazara bilet satışları yüzde kaç arttı?",
    reason: "Fazladan satılan 100 bilet ÷ cumartesi satılan 400 bilet = %25.",
    subject: "Yüzde değişim",
    topic: "Hafta sonu satışları",
    value: "Satılan bilet",
  },
  earth: {
    goal: "Dünya’nın içini öğrenmek",
    labels: ["Kabuk", "Manto", "Çekirdek", "Atmosfer"],
    prompt: "Dünya’nın katmanlarını adlandır.",
    title: "Dünya’nın içi",
  },
  language: {
    goal: "İngilizce konuşmak",
    lessons: ["Taksi çağır", "Yol tarifi ver", "Ücreti sor"],
    title: "Yolculukta İngilizce",
  },
  music: {
    explanation: "Mi, Mi bemole indi. Do ve Sol aynı kaldı.",
    prompt: "Bir notayı değiştirerek Do majörü Do minör yap.",
    title: "Majör ve minör",
  },
  sql: {
    explanation: "WHERE yalnızca 50 doları aşan siparişleri tutar.",
    prompt: "Hangi siparişler 50 doları aşıyor?",
  },
  turns: [
    {
      answer: "Her çizgi ortak bir elektron çiftini gösterir. **İki çift, çift bağ oluşturur.**",
      question: "Neden iki çizgi var?",
    },
    {
      answer: "Dört. **Her oksijen atomuyla iki bağ kuruyor.**",
      question: "Karbon kaç bağ kuruyor?",
    },
  ],
};
