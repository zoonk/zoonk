import { type StoreSample } from "../../store-examples";

export const pt: StoreSample = {
  algebra: {
    goal: "aprender álgebra",
    lessons: ["O que é uma variável?", "Como isolar o x", "Conferir a solução"],
    title: "Álgebra básica",
  },
  chart: {
    day: "Dia",
    days: ["Sex", "Sáb", "Dom"],
    question: "De sábado para domingo, as vendas aumentaram quantos por cento?",
    reason: "100 bilhetes a mais ÷ 400 de sábado = 25%.",
    subject: "Variação percentual",
    topic: "Vendas no fim de semana",
    value: "Bilhetes vendidos",
  },
  earth: {
    goal: "estudar a Terra",
    labels: ["Crosta", "Manto", "Núcleo", "Atmosfera"],
    prompt: "Identifique as camadas da Terra.",
    title: "Por dentro da Terra",
  },
  language: {
    goal: "falar inglês",
    lessons: ["Chamar um táxi", "Indicar o caminho", "Perguntar o preço"],
    title: "Inglês para se locomover",
  },
  music: {
    explanation: "O mi desceu para mi bemol. Dó e sol não mudaram.",
    prompt: "Mude uma nota para passar de dó maior a dó menor.",
    title: "Maior e menor",
  },
  sql: {
    explanation: "WHERE mantém só os pedidos acima de 50 dólares.",
    prompt: "Quais pedidos passam de 50 dólares?",
  },
  turns: [
    {
      answer:
        "Cada linha representa um par de elétrons compartilhado. **Dois pares formam uma ligação dupla.**",
      question: "Por que são duas linhas?",
    },
    {
      answer: "Quatro. **Duas com cada átomo de oxigênio.**",
      question: "Quantas ligações o carbono faz?",
    },
  ],
};
