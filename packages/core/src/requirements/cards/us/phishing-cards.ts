import { type Requirement, type RequirementCondition } from "../../requirement-contract";
import { CISA_PASSWORDS, CISA_SOCIAL } from "./lesson-texts";
import { MASSACHUSETTS } from "./places";
import {
  CISA_PHISHING,
  FTC_CYBERSECURITY,
  FTC_PERSONAL_INFORMATION,
  FTC_SAFEGUARDS,
  MA_201_CMR_17,
  PCI_AWARENESS,
} from "./texts";

const cisa = (article: string) => ({ article, text: CISA_PHISHING.id });
const ftc = (article: string) => ({ article, text: FTC_PERSONAL_INFORMATION.id });
const basics = (article: string) => ({ article, text: FTC_CYBERSECURITY.id });
const pci = (article: string) => ({ article, text: PCI_AWARENESS.id });

const takesCards: RequirementCondition = { company: "takesCards" };

export const usPhishingCards: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [cisa("Use available training resources"), ftc("Employee Training")],
      id: "spot",
      words: {
        en: "Spotting a message that wants to fool you, even from somebody you know",
        es: "Reconocer un mensaje que quiere engañarte, incluso de alguien que conoces",
      },
    },
    {
      by: "lesson",
      from: [cisa("Unsure if it’s a phishing message?"), ftc("Employee Training")],
      id: "check",
      words: {
        en: "Checking through a contact you already had, never the one in the message",
        es: "Comprobar por un contacto que ya tenías, nunca por el que viene en el mensaje",
      },
    },
    {
      by: "lesson",
      from: [ftc("Employee Training; Authentication")],
      id: "calls",
      words: {
        en: "Calls that ask for a password, an account number or a customer’s details",
        es: "Llamadas que piden una contraseña, un número de cuenta o datos de un cliente",
      },
    },
    {
      by: "lesson",
      from: [basics("Cybersecurity Basics"), ftc("Authentication")],
      id: "passwords",
      words: {
        en: "Long passwords, never used twice or shared, and a second step",
        es: "Contraseñas largas, que no se repiten ni se comparten, y un segundo paso",
      },
    },
    {
      by: "lesson",
      from: [cisa("Build a culture of cybersecurity"), ftc("Employee Training")],
      id: "report",
      words: {
        en: "Reporting it right away, even if you already clicked",
        es: "Avisar de inmediato, incluso si ya hiciste clic",
      },
    },
    {
      by: "lesson",
      for: takesCards,
      from: [pci("section 3.1"), ftc("2. Scale down")],
      id: "card-data",
      words: {
        en: "Card numbers: never keep, write down or send one without a reason",
        es: "Números de tarjeta: nunca guardar, anotar ni enviar uno sin motivo",
      },
    },
    {
      by: "lesson",
      for: takesCards,
      from: [pci("section 3.3.1"), ftc("Physical Security")],
      id: "terminals",
      words: {
        en: "Checking the card reader before each shift, and who’s allowed to swap it",
        es: "Revisar la terminal antes de cada turno, y quién puede cambiarla",
      },
    },
    {
      by: "company",
      from: [ftc("Employee Training"), basics("Cybersecurity Basics")],
      id: "security-rules",
      todo: { en: "Write your security rules", es: "Escribir tus reglas de seguridad" },
      words: {
        en: "Your security rules, and who to tell when something looks wrong",
        es: "Tus reglas de seguridad, y a quién avisar cuando algo se ve mal",
      },
    },
  ],
  basis: "goodPractice",
  check: [],
  id: "us-phishing-cards",
  languages: ["es"],
  lessons: [
    { covers: ["spot"], title: { en: "The message in a hurry", es: "El mensaje que tiene prisa" } },
    {
      covers: ["check"],
      title: { en: "Before you click or pay", es: "Antes de hacer clic o pagar" },
    },
    {
      covers: ["calls"],
      from: [{ article: "caller ID", text: CISA_SOCIAL.id }],
      title: { en: "The caller who knows your name", es: "La llamada que sabe tu nombre" },
    },
    {
      covers: ["passwords"],
      from: [{ article: "16 characters", text: CISA_PASSWORDS.id }],
      title: { en: "Passwords nobody guesses", es: "Contraseñas que nadie adivina" },
    },
    {
      covers: ["card-data", "terminals"],
      title: { en: "When a customer pays by card", es: "Cuando un cliente paga con tarjeta" },
    },
    {
      covers: ["report", "security-rules"],
      title: { en: "Clicked? Tell us now", es: "¿Hiciste clic? Avisa ahora" },
    },
  ],
  name: { en: "Phishing and card payments", es: "Phishing y pagos con tarjeta" },
  needs: [
    {
      id: "reportingChannel",
      words: {
        en: "Who to tell about a strange message or a click",
        es: "A quién avisar de un mensaje raro o de un clic",
      },
    },
    {
      id: "equipment",
      isOptional: true,
      words: {
        en: "The card readers you use, and who may repair or swap them",
        es: "Las terminales que usas, y quién puede repararlas o cambiarlas",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [],
    words: {
      en: "Yes. We found no rule on the format.",
      es: "Sí. No encontramos una regla sobre el formato.",
    },
  },
  orderedFor: [
    {
      for: { work: ["consumerFinance"] },
      from: [{ article: "314.4(e)(1)", text: FTC_SAFEGUARDS.id }],
      words: {
        en: "Companies that lend, prepare taxes, lease cars or do other financial work for people: security training that’s kept up to date",
        es: "Empresas que prestan dinero, preparan impuestos, rentan autos o hacen otro trabajo financiero para personas: capacitación en seguridad que se mantenga al día",
      },
    },
    {
      for: { places: [MASSACHUSETTS] },
      from: [{ article: "17.03(2)(b)(1) and 17.04(8)", text: MA_201_CMR_17.id }],
      words: {
        en: "In Massachusetts, companies that keep people’s names with their card, account or ID numbers: ongoing training on security",
        es: "En Massachusetts, empresas que guardan nombres junto con números de tarjeta, cuenta o identificación: capacitación continua en seguridad",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "We found no rule on it. Keep the date, what was taught and who took it. If you take cards, your bank can ask for it.",
      es: "No encontramos una regla. Guarda la fecha, lo que se enseñó y quién participó. Si aceptas tarjetas, tu banco puede pedirlo.",
    },
  },
  subject: "phishing",
  texts: [
    CISA_PHISHING,
    FTC_PERSONAL_INFORMATION,
    FTC_CYBERSECURITY,
    PCI_AWARENESS,
    FTC_SAFEGUARDS,
    MA_201_CMR_17,
    CISA_SOCIAL,
    CISA_PASSWORDS,
  ],
  time: {
    minimum: [],
    words: { en: "We found no rule on hours.", es: "No encontramos una regla sobre horas." },
  },
  when: {
    again: [{ from: [cisa("Build a culture of cybersecurity")], months: "companySets" }],
    first: [],
    onChange: [
      {
        from: [ftc("Employee Training")],
        words: { en: "A new kind of scam shows up", es: "Aparece un nuevo tipo de estafa" },
      },
    ],
    words: {
      en: "The company decides. The federal agency says once a year isn’t enough.",
      es: "La empresa decide. La agencia federal dice que una vez al año no basta.",
    },
  },
  who: {
    conditions: [],
    from: [ftc("Employee Training"), pci("sections 1 and 3.1")],
    people: {
      en: "Everybody, seasonal and temporary staff too",
      es: "Todo el personal, también el temporal y de temporada",
    },
    words: {
      en: "No federal law orders it for every company, and some have to give it. If you take cards, the PCI card standard asks for security training too: get its current text from your bank or card processor.",
      es: "Ninguna ley federal la exige a todas las empresas, y algunas sí tienen que darla. Si aceptas tarjetas, el estándar PCI también pide capacitación en seguridad: pide el texto vigente a tu banco o procesador de pagos.",
    },
  },
};
