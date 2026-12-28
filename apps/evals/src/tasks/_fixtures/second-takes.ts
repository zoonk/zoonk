import { type LessonBriefParams } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";

type SecondTakeCase = Omit<
  LessonBriefParams,
  "analytics" | "country" | "libraryInput" | "tools"
> & { country?: string };

/** A Portuguese spelling rule: two conditions, and learners check only one of them. */
export const CRASE_AGAIN: SecondTakeCase = {
  chapterTitle: "Crase",
  courseTitle: "Português para concursos",
  language: "pt",
  lessonCanDo: "Decidir quando usar crase",
  lessonDescription:
    "A crase marca o encontro da preposição a com o artigo a: quando ela aparece e quando não.",
  lessonTitle: "Quando usar crase",
  level: "intermediate",
  secondTake: {
    examples: [
      "A placa da padaria diz “Encomendas a partir das 7h”. Tem crase aí?",
      "Obedecer + a + a lei: as duas letras viram uma só",
      "Vou a pé, vou à feira",
    ],
    facts: [
      "Crase is the fusion of the preposition 'a' with the feminine article 'a' (or 'as').",
      "It needs both: a term before that asks for the preposition 'a', and a feminine noun after that takes the article.",
      "Swapping the feminine noun for a masculine one shows it: when 'ao' comes up, the feminine takes 'à'.",
      "There is no crase before a verb, a masculine noun or the indefinite article 'uma'.",
    ],
    firstLessonMap: {
      ideas: [
        {
          label: "O que é crase",
          text: "Crase é a fusão de duas letras a: a preposição exigida por um termo e o artigo da palavra feminina que vem depois.",
        },
        {
          label: "Quando usar",
          text: "Use crase antes de palavra feminina quando o termo anterior pede a preposição a, como em obedecer à lei.",
        },
        {
          label: "Quando não usar",
          text: "Não há crase antes de verbo, de palavra masculina nem de pronomes como esta e ela.",
        },
        {
          label: "Locuções",
          text: "Locuções femininas como às vezes, à noite e à medida que levam crase.",
        },
      ],
      shape: "hub",
    },
    wrongAnswers: [
      {
        answer: "Ela começou à estudar cedo.",
        question: "Qual frase usa a crase corretamente?",
        reason: "Antes de verbo não há artigo, então não há o que fundir com a preposição.",
      },
      {
        answer: "Entreguei o relatório à uma colega.",
        question: "Em qual frase a crase está certa?",
        reason:
          "Uma é artigo indefinido: com ele não entra o artigo a, então só fica a preposição.",
      },
      {
        answer: "Sem crase: Vou a feira amanhã.",
        question: "A frase 'Vou a feira amanhã' precisa de crase?",
        reason: "Quem vai, vai a algum lugar, e feira pede o artigo a: a + a vira à.",
      },
    ],
  },
  skills: ["Decidir quando usar crase"],
};

/** Why there are seasons, for learners who still think summer is when the Sun is closer. */
export const SEASONS_AGAIN: SecondTakeCase = {
  chapterTitle: "La Tierra en el espacio",
  country: "MX",
  courseTitle: "Ciencias naturales",
  language: "es",
  lessonCanDo: "Explicar por qué hay estaciones del año",
  lessonDescription:
    "La inclinación del eje de la Tierra cambia cómo llega la luz del Sol a lo largo del año.",
  lessonTitle: "Por qué hay estaciones",
  level: "beginner",
  secondTake: {
    examples: [
      "El globo terráqueo inclinado da una vuelta alrededor de una lámpara",
      "En junio, el norte mira hacia el Sol; en diciembre, el sur",
    ],
    facts: [
      "Earth's axis is tilted about 23.5 degrees and points the same way all year.",
      "The hemisphere tilted toward the Sun gets more direct light and longer days: that's its summer.",
      "Earth is closest to the Sun in early January.",
      "The two hemispheres have opposite seasons.",
    ],
    firstLessonMap: {
      ideas: [
        {
          label: "El eje inclinado",
          text: "El eje de la Tierra está inclinado unos 23.5 grados respecto a su órbita.",
        },
        {
          label: "Luz directa",
          text: "En verano, el hemisferio inclinado hacia el Sol recibe la luz más directa y los días son más largos.",
        },
        {
          label: "Hemisferios opuestos",
          text: "Cuando en México es verano, en Argentina es invierno.",
        },
      ],
      shape: "hub",
    },
    wrongAnswers: [
      {
        answer: "Porque en verano la Tierra está más cerca del Sol.",
        question: "¿Por qué hace más calor en verano?",
        reason:
          "La distancia cambia poco y la Tierra está más cerca del Sol a principios de enero, en pleno invierno en México.",
      },
      {
        answer: "Porque el Sol calienta más en ciertos meses.",
        question: "¿Qué causa las estaciones?",
        reason:
          "El Sol da casi la misma energía todo el año; cambia cómo llega esa luz a cada lugar.",
      },
      {
        answer: "Es verano en los dos países.",
        question: "En julio es verano en Monterrey. ¿Qué estación es en Buenos Aires?",
        reason:
          "Si un hemisferio se inclina hacia el Sol, el otro se inclina lejos de él: allá es invierno.",
      },
    ],
  },
  skills: ["Explicar la causa de las estaciones del año"],
};
