import { type StoreSample } from "../../store-examples";

export const it: StoreSample = {
  algebra: {
    goal: "imparare l’algebra",
    lessons: ["Che cos’è una variabile?", "Isolare la x", "Verificare la soluzione"],
    title: "Le basi dell’algebra",
  },
  chart: {
    day: "Giorno",
    days: ["Ven", "Sab", "Dom"],
    question: "Di quanto sono aumentate in percentuale le vendite da sabato a domenica?",
    reason: "100 biglietti in più ÷ 400 di sabato = 25%.",
    subject: "Variazione percentuale",
    topic: "Vendite del fine settimana",
    value: "Biglietti venduti",
  },
  earth: {
    goal: "studiare la Terra",
    labels: ["Crosta", "Mantello", "Nucleo", "Atmosfera"],
    prompt: "Indica gli strati della Terra.",
    title: "Dentro la Terra",
  },
  language: {
    goal: "parlare inglese",
    lessons: ["Chiamare un taxi", "Dare indicazioni", "Chiedere la tariffa"],
    title: "Muoversi in inglese",
  },
  music: {
    explanation: "Il mi scende a mi bemolle. Do e sol restano uguali.",
    prompt: "Cambia una nota per passare da do maggiore a do minore.",
    title: "Maggiore e minore",
  },
  sql: {
    explanation: "WHERE tiene solo gli ordini sopra i 50 dollari.",
    prompt: "Quali ordini superano i 50 dollari?",
  },
  turns: [
    {
      answer:
        "Ogni linea indica una coppia di elettroni condivisa. **Due coppie formano un doppio legame.**",
      question: "Perché le linee sono doppie?",
    },
    {
      answer: "Quattro. **Due con ciascun atomo di ossigeno.**",
      question: "Quanti legami forma il carbonio?",
    },
  ],
};
