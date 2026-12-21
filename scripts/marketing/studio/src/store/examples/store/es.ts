import { type StoreSample } from "../../store-examples";

export const es: StoreSample = {
  algebra: {
    goal: "aprender álgebra",
    lessons: ["¿Qué es una variable?", "Despejar la x", "Comprobar la solución"],
    title: "Álgebra básica",
  },
  chart: {
    day: "Día",
    days: ["Vie", "Sáb", "Dom"],
    question: "¿Qué porcentaje aumentó la venta de entradas del sábado al domingo?",
    reason: "100 entradas más ÷ 400 del sábado = 25 %.",
    subject: "Cambio porcentual",
    topic: "Ventas del fin de semana",
    value: "Entradas vendidas",
  },
  earth: {
    goal: "estudiar la Tierra",
    labels: ["Corteza", "Manto", "Núcleo", "Atmósfera"],
    prompt: "Identifica las capas de la Tierra.",
    title: "El interior de la Tierra",
  },
  language: {
    goal: "hablar inglés",
    lessons: ["Pedir un taxi", "Indicar el camino", "Preguntar por la tarifa"],
    title: "Moverse en inglés",
  },
  music: {
    explanation: "Mi baja a mi bemol. Do y sol se quedan igual.",
    prompt: "Cambia una nota para pasar de do mayor a do menor.",
    title: "Mayor y menor",
  },
  sql: {
    explanation: "WHERE deja solo los pedidos de más de 50 dólares.",
    prompt: "¿Qué pedidos superan los 50 dólares?",
  },
  turns: [
    {
      answer:
        "Cada línea representa un par de electrones compartidos. **Dos pares forman un enlace doble.**",
      question: "¿Por qué hay dos líneas?",
    },
    {
      answer: "Cuatro. **Dos con cada átomo de oxígeno.**",
      question: "¿Cuántos enlaces forma el carbono?",
    },
  ],
};
