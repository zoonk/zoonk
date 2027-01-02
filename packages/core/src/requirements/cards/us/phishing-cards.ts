import { type Requirement } from "../../requirement-contract";
import { CISA_PASSWORDS, CISA_SOCIAL } from "./lesson-texts";
import { MA_201_CMR_17 } from "./texts/east";
import {
  CISA_PHISHING,
  FTC_CYBERSECURITY,
  FTC_PERSONAL_INFORMATION,
  FTC_SAFEGUARDS,
  PCI_AWARENESS,
} from "./texts/federal";

const cisa = (article: string) => ({ article, text: CISA_PHISHING.id });
const ftc = (article: string) => ({ article, text: FTC_PERSONAL_INFORMATION.id });
const basics = (article: string) => ({ article, text: FTC_CYBERSECURITY.id });
const pci = (article: string) => ({ article, text: PCI_AWARENESS.id });

const TAKING_CARDS = { en: "If you take cards", es: "Si aceptas tarjetas" };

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
      from: [pci("section 3.1"), ftc("2. Scale down")],
      id: "card-data",
      when: TAKING_CARDS,
      words: {
        en: "Card numbers: never keep, write down or send one without a reason",
        es: "Números de tarjeta: nunca guardar, anotar ni enviar uno sin motivo",
      },
    },
    {
      by: "lesson",
      from: [pci("section 3.3.1"), ftc("Physical Security")],
      id: "terminals",
      when: TAKING_CARDS,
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
  asksMore: { kind: "notRead" },
  basis: "goodPractice",
  before: [{ kind: "notRead" }],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        { from: [cisa("Build a culture of cybersecurity")], kind: "says", months: "companySets" },
      ],
      first: [{ kind: "silent", read: [CISA_PHISHING.id] }],
      from: [ftc("Employee Training"), pci("sections 1 and 3.1")],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [CISA_PHISHING.id] }],
      starts: [
        {
          from: [ftc("Employee Training")],
          kind: "says",
          words: { en: "A new kind of scam shows up", es: "Aparece un nuevo tipo de estafa" },
        },
      ],
      who: {
        en: "Everybody, seasonal and temporary staff too",
        es: "Todo el personal, también el temporal y de temporada",
      },
    },
  ],
  id: "us-phishing-cards",
  languages: ["es"],
  lessons: [
    {
      covers: ["spot"],
      picture: "stopwatch",
      title: { en: "The message in a hurry", es: "El mensaje que tiene prisa" },
    },
    {
      covers: ["check"],
      picture: "hand cursor",
      title: { en: "Before you click or pay", es: "Antes de hacer clic o pagar" },
    },
    {
      covers: ["calls"],
      from: [{ article: "caller ID", text: CISA_SOCIAL.id }],
      picture: "telephone",
      title: { en: "The caller who knows your name", es: "La llamada que sabe tu nombre" },
    },
    {
      covers: ["passwords"],
      from: [{ article: "16 characters", text: CISA_PASSWORDS.id }],
      picture: "key",
      title: { en: "Passwords nobody guesses", es: "Contraseñas que nadie adivina" },
    },
    {
      covers: ["card-data", "terminals"],
      picture: "payment terminal",
      title: { en: "When a customer pays by card", es: "Cuando un cliente paga con tarjeta" },
    },
    {
      covers: ["report", "security-rules"],
      picture: "megaphone",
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
  online: [{ kind: "silent", read: [CISA_PHISHING.id] }],
  orderedFor: [
    {
      from: [{ article: "314.4(e)(1)", text: FTC_SAFEGUARDS.id }],
      words: {
        en: "Companies that lend, prepare taxes, lease cars or do other financial work for people: security training that’s kept up to date",
        es: "Empresas que prestan dinero, preparan impuestos, rentan autos o hacen otro trabajo financiero para personas: capacitación en seguridad que se mantenga al día",
      },
    },
    {
      from: [
        { article: "17.03(2)(b)(1) and 17.04(8)", text: MA_201_CMR_17.id },
        { article: "17.02, personal information", text: MA_201_CMR_17.id },
        { article: "17.02, public information", text: MA_201_CMR_17.id },
      ],
      words: {
        en: "Companies anywhere that keep or handle the names of people in Massachusetts with card, account or ID numbers that aren’t public: ongoing training on security",
        es: "Empresas de cualquier lugar que guardan o manejan nombres de personas de Massachusetts junto con números de tarjeta, cuenta o identificación que no son públicos: capacitación continua en seguridad",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keepFor: [{ kind: "silent", read: [CISA_PHISHING.id] }],
    keeps: [{ kind: "silent", read: [CISA_PHISHING.id] }],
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
  who: {
    from: [ftc("Employee Training"), pci("sections 1 and 3.1")],
    line: [
      {
        words: {
          en: "By law, whoever lends or prepares taxes, and some with data on people in Massachusetts",
          es: "Por ley, quien presta dinero o prepara impuestos, y a veces quien guarda datos de gente de Massachusetts",
        },
      },
    ],
    words: {
      en: "No federal law orders it for every company, and some have to give it. If you take cards, the PCI card standard asks for security training too: get its current text from your bank or card processor.",
      es: "Ninguna ley federal la exige a todas las empresas, y algunas sí tienen que darla. Si aceptas tarjetas, el estándar PCI también pide capacitación en seguridad: pide el texto vigente a tu banco o procesador de pagos.",
    },
  },
};
