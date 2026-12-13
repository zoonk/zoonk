import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "sacar buena nota en el TOEFL";

export const es: ExampleSet = {
  career: {
    goal: "convertirme en analista de datos",
    name: "Analista de datos",
    skipped: "SQL básico",
    topics: [
      { lessons: 6, title: "JOINs en SQL" },
      { lessons: 8, title: "Agregaciones y GROUP BY" },
      { lessons: 20, title: "Python para análisis de datos" },
      { lessons: 10, title: "Dashboards en Power BI" },
      { lessons: 6, title: "Portafolio y entrevistas técnicas" },
    ],
  },
  exam: {
    goal: "estudiar para el EXANI-II",
    headline: "Pasar el EXANI-II",
    label: "EXANI-II",
    lessons: {
      next: "Porcentajes",
      title: "Proporciones",
      titles: ["Qué es una razón", "Regla de tres directa", "Regla de tres inversa"],
    },
    more: [WRITING_GOAL, "aprobar las oposiciones a maestro"],
    topics: [
      "Ecuaciones",
      "Inferencias",
      "Proporciones",
      "Concordancia",
      "Estequiometría",
      "Fracciones",
      "Probabilidad",
      "Sinónimos",
      "Funciones",
      "Ortografía",
      "Porcentajes",
      "Sucesiones",
      "Idea principal",
      "Geometría",
    ],
  },
  exams: "el EXANI-II, el examen de la UNAM, el del IPN, el EGEL o un examen de la escuela",
  goals: {
    anything: "entender la física cuántica",
    business: "conseguir mis primeros 10 clientes",
    language: "hablar inglés para vivir en Londres",
    school: "aprobar el examen de álgebra lineal",
  },
  move: "london",
  topic: {
    chapters: [
      "Por qué la física clásica no alcanzó",
      "¿La luz es onda o partícula?",
      "El átomo de Bohr",
      "El principio de incertidumbre",
      "El entrelazamiento cuántico",
    ],
    laterChapters: 7,
    name: "Física cuántica desde cero",
    subjects: "Física cuántica, historia del arte, cómo funciona la bolsa de valores",
  },
  writing: {
    goal: WRITING_GOAL,
    lessons: {
      next: "Speaking",
      title: "Writing del TOEFL",
      titles: ["Cómo leer la consigna", "Ordenar tus ideas", "Conectores que suman puntos"],
    },
  },
};
