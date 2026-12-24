import { type Requirement } from "../../requirement-contract";
import { DOL_AI, NIST_AI } from "./texts";

const labor = (article: string) => ({ article, text: DOL_AI.id });

export const usAiAtWork: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [labor("Section 1, 1. Understand AI Principles")],
      id: "limits",
      words: {
        en: "What AI can and can’t do, and why it sounds sure when it’s wrong",
        es: "Lo que la IA puede y no puede hacer, y por qué suena segura cuando se equivoca",
      },
    },
    {
      by: "lesson",
      from: [labor("Section 1, 2. Explore AI Uses; 3. Direct AI Effectively")],
      id: "ask-well",
      words: {
        en: "Where it helps in your job, and how to ask it for something",
        es: "Dónde ayuda en tu trabajo, y cómo pedirle algo",
      },
    },
    {
      by: "lesson",
      from: [labor("Section 1, 4. Evaluate AI Outputs")],
      id: "review",
      words: {
        en: "Checking facts, gaps and logic before you use an answer",
        es: "Revisar datos, omisiones y lógica antes de usar una respuesta",
      },
    },
    {
      by: "lesson",
      from: [labor("Section 1, 5. Use AI Responsibly")],
      id: "data",
      words: {
        en: "What never goes into an AI tool",
        es: "Lo que nunca va en una herramienta de IA",
      },
    },
    {
      by: "lesson",
      from: [labor("Section 1, 5. Use AI Responsibly")],
      id: "accountable",
      words: {
        en: "The result is yours, and some decisions need more care",
        es: "El resultado es tuyo, y algunas decisiones piden más cuidado",
      },
    },
    {
      by: "company",
      from: [
        labor("Section 1, 5. Use AI Responsibly"),
        { article: "Govern 2.2", text: NIST_AI.id },
      ],
      id: "ai-rules",
      keptAs: "part",
      todo: {
        en: "Say which AI tools people may use",
        es: "Decir qué herramientas de IA se pueden usar",
      },
      words: {
        en: "Your rules: which AI tools people may use, and what for",
        es: "Tus reglas: qué herramientas de IA puede usar la gente, y para qué",
      },
    },
  ],
  basis: "goodPractice",
  check: [],
  id: "us-ai-at-work",
  languages: ["es"],
  lessons: [
    {
      covers: ["limits"],
      title: { en: "Sure of itself, and wrong", es: "Segura de sí, y equivocada" },
    },
    {
      covers: ["ask-well"],
      title: { en: "Ask it like a coworker", es: "Pídeselo como a un colega" },
    },
    {
      covers: ["data", "ai-rules"],
      title: { en: "What stays out of the prompt", es: "Lo que no va en el mensaje" },
    },
    { covers: ["review"], title: { en: "Check before you send", es: "Revisa antes de enviar" } },
    {
      covers: ["accountable"],
      title: { en: "When a person has to decide", es: "Cuando tiene que decidir una persona" },
    },
  ],
  name: { en: "AI at work", es: "IA en el trabajo" },
  needs: [
    {
      id: "aiTools",
      words: {
        en: "The AI tools your people may use, and what for",
        es: "Las herramientas de IA que puede usar tu gente, y para qué",
      },
    },
    {
      id: "contacts",
      words: {
        en: "Who to ask before using a new one",
        es: "A quién preguntar antes de usar una nueva",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [labor("Section 2, 1. Enable Experiential Learning")],
    words: {
      en: "Yes. The Department of Labor suggests practicing with real tasks.",
      es: "Sí. El Departamento de Trabajo sugiere practicar con tareas reales.",
    },
  },
  places: [{ country: "US" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "We found no rule on it. Keep the date, what was taught and who took it.",
      es: "No encontramos una regla. Guarda la fecha, lo que se enseñó y quién participó.",
    },
  },
  subject: "aiAtWork",
  texts: [DOL_AI, NIST_AI],
  time: {
    minimum: [],
    words: { en: "We found no rule on hours.", es: "No encontramos una regla sobre horas." },
  },
  when: {
    again: [],
    first: [],
    onChange: [],
    words: {
      en: "The company decides. We found no rule with a date.",
      es: "La empresa decide. No encontramos una regla con plazo.",
    },
  },
  who: {
    conditions: [],
    from: [labor("Attachment I, introduction"), { article: "Govern 2.2", text: NIST_AI.id }],
    people: { en: "Whoever uses AI at work", es: "Quien usa IA en el trabajo" },
    words: {
      en: "We found no federal or state law that orders private companies to give it. The Department of Labor published a voluntary guide in 2026 on what to teach.",
      es: "No encontramos una ley federal o estatal que obligue a las empresas privadas a darla. El Departamento de Trabajo publicó en 2026 una guía voluntaria sobre qué enseñar.",
    },
  },
};
