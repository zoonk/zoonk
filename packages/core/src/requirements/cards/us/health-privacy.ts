import { type Requirement } from "../../requirement-contract";
import {
  HIPAA_ACCESS_2026,
  HIPAA_BREACH,
  HIPAA_DEFINITIONS,
  HIPAA_PRIVACY,
  HIPAA_SECURITY,
} from "./texts/health";

const privacy = (article: string) => ({ article, text: HIPAA_PRIVACY.id });
const security = (article: string) => ({ article, text: HIPAA_SECURITY.id });
const breach = (article: string) => ({ article, text: HIPAA_BREACH.id });

const healthCare = { schedules: ["care"] };

export const usHealthPrivacy: Requirement = {
  asks: [
    {
      by: "lesson",
      for: healthCare,
      from: [privacy("164.530(b)(1)"), privacy("164.502(a)")],
      id: "what-is-protected",
      words: {
        en: "What health information is protected, and when you may use or share it",
        es: "Qué información de salud está protegida, y cuándo puedes usarla o compartirla",
      },
    },
    {
      by: "lesson",
      for: healthCare,
      from: [privacy("164.502(b)")],
      id: "only-what-is-needed",
      words: {
        en: "Looking at and sharing only what the task needs",
        es: "Ver y compartir solo lo que necesita la tarea",
      },
    },
    {
      by: "lesson",
      for: healthCare,
      from: [privacy("164.524"), privacy("164.526"), privacy("164.530(d)")],
      id: "patient-rights",
      words: {
        en: "What patients can ask for: their records, a correction and a way to complain",
        es: "Lo que pueden pedir los pacientes: su expediente, una corrección y una forma de quejarse",
      },
    },
    {
      by: "lesson",
      for: healthCare,
      from: [privacy("164.530(c)")],
      id: "everyday-care",
      words: {
        en: "Paper, screens and conversations that others can see or hear",
        es: "Papeles, pantallas y conversaciones que otros pueden ver u oír",
      },
    },
    {
      by: "lesson",
      from: [security("164.308(a)(5)")],
      id: "security",
      words: {
        en: "Passwords, sign-ins and harmful files",
        es: "Contraseñas, inicios de sesión y archivos dañinos",
      },
    },
    {
      by: "lesson",
      from: [privacy("164.530(b)(1)"), breach("164.404(a)(2) and 164.410(a)(2)")],
      id: "breaches",
      words: {
        en: "Telling somebody at once when information gets out",
        es: "Avisar de inmediato cuando la información se filtra",
      },
    },
    {
      by: "company",
      for: healthCare,
      from: [privacy("164.530(a)"), privacy("164.530(i)")],
      id: "privacy-policies",
      keptAs: "part",
      todo: { en: "Write your privacy rules", es: "Escribir tus reglas de privacidad" },
      words: {
        en: "Your written privacy rules, somebody in charge of them, and a contact for complaints",
        es: "Tus reglas de privacidad por escrito, alguien a cargo y un contacto para quejas",
      },
    },
    {
      by: "company",
      for: healthCare,
      from: [privacy("164.530(e)")],
      id: "sanctions",
      todo: {
        en: "Say what happens to who breaks them",
        es: "Decir qué pasa si alguien no las cumple",
      },
      words: {
        en: "What happens to somebody who breaks those rules",
        es: "Qué pasa con quien no respeta esas reglas",
      },
    },
    {
      by: "company",
      for: healthCare,
      from: [{ article: "164.524(b)(2), from July 19, 2027", text: HIPAA_ACCESS_2026.id }],
      id: "faster-access",
      since: "2027-07-19",
      todo: {
        en: "Give patients their records in 15 days",
        es: "Entregar los expedientes en 15 días",
      },
      words: {
        en: "From July 19, 2027, patients normally get their records within 15 days instead of 30",
        es: "Desde el 19 de julio de 2027, los pacientes normalmente reciben su expediente en 15 días en lugar de 30",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [{ kind: "notRead" }],
  changes: [
    {
      for: healthCare,
      from: [{ article: "164.524(b)(2), from July 19, 2027", text: HIPAA_ACCESS_2026.id }],
      inLessons: false,
      means: {
        en: "When patients ask for their records, you normally have 15 days to hand them over, not 30.",
        es: "Cuando un paciente pide su expediente, normalmente tienes 15 días para entregarlo, no 30.",
      },
      since: "2027-07-19",
      words: {
        en: "From July 19, 2027, patients get their records sooner",
        es: "Desde el 19 de julio de 2027, los pacientes reciben antes su expediente",
      },
    },
  ],
  check: [],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [HIPAA_PRIVACY.id] }],
      first: [
        {
          countedFrom: "firstDay",
          for: healthCare,
          from: [privacy("164.530(b)(2)(i)(B)")],
          kind: "says",
          limits: [],
          words: {
            en: "Soon after they join. The rule sets no number of days.",
            es: "Poco después de entrar. La norma no define un número de días.",
          },
        },
        { kind: "silent", read: [HIPAA_SECURITY.id] },
      ],
      from: [
        privacy("164.530(b)(1)"),
        security("164.308(a)(5)(i)"),
        { article: "covered entity, business associate and workforce", text: HIPAA_DEFINITIONS.id },
      ],
      holds: [{ kind: "notRead" }],
      id: "everybody",
      isEveryone: true,
      lasts: [{ kind: "silent", read: [HIPAA_PRIVACY.id] }],
      starts: [
        {
          for: healthCare,
          from: [privacy("164.530(b)(2)(i)(C)")],
          kind: "says",
          words: {
            en: "Your privacy rules change in a way that affects the person’s job",
            es: "Tus reglas de privacidad cambian y eso afecta el trabajo de la persona",
          },
        },
        { kind: "notRead" },
      ],
      who: {
        en: "Everybody on the team, volunteers and trainees too",
        es: "Todo el equipo, también voluntarios y personas en formación",
      },
    },
  ],
  id: "us-health-privacy",
  languages: ["es"],
  lessons: [
    {
      covers: ["what-is-protected"],
      title: { en: "This is health information", es: "Esto es información de salud" },
    },
    {
      covers: ["only-what-is-needed"],
      title: { en: "Only what the task needs", es: "Solo lo que necesita la tarea" },
    },
    {
      covers: ["everyday-care"],
      title: { en: "Hallways, screens and paper", es: "Pasillos, pantallas y papeles" },
    },
    {
      covers: ["patient-rights", "faster-access"],
      title: { en: "When a patient asks", es: "Cuando un paciente pregunta" },
    },
    {
      covers: ["security"],
      title: { en: "Your sign-in is yours alone", es: "Tu cuenta es solo tuya" },
    },
    {
      covers: ["breaches", "privacy-policies", "sanctions"],
      title: { en: "Something got out: tell us now", es: "Algo se filtró: avisa ahora" },
    },
  ],
  name: { en: "Health information and privacy", es: "Información de salud y privacidad" },
  needs: [
    {
      id: "policy",
      words: { en: "Your privacy and security rules", es: "Tus reglas de privacidad y seguridad" },
    },
    {
      id: "dataOfficer",
      words: { en: "Who’s in charge of privacy", es: "Quién está a cargo de la privacidad" },
    },
    {
      id: "contacts",
      words: {
        en: "Who to tell when information gets out",
        es: "A quién avisar cuando se filtra información",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [privacy("164.530(b)")],
      kind: "says",
      words: {
        en: "Yes. The rule doesn’t choose a format. It wants your own privacy rules taught, as far as each job needs them.",
        es: "Sí. La norma no elige un formato. Pide que se enseñen tus propias reglas de privacidad, según lo que necesita cada puesto.",
      },
    },
  ],
  places: [{ country: "US" }],
  proof: {
    keepFor: [
      {
        after: "training",
        for: healthCare,
        from: [privacy("164.530(b)(2)(ii) and (j)(2)")],
        kind: "says",
        years: 6,
      },
      { kind: "silent", read: [HIPAA_PRIVACY.id] },
    ],
    keeps: [
      {
        fields: [],
        from: [privacy("164.530(b)(2)(ii) and (j)(2)")],
        kind: "says",
        words: {
          en: "A record that the training was given. The rule doesn’t say what goes in it: keep the date, what was taught and who took it.",
          es: "Un registro de que se dio la capacitación. La norma no dice qué lleva: guarda la fecha, lo que se enseñó y quién participó.",
        },
      },
    ],
  },
  schedules: [
    {
      from: [
        { article: "covered entity, business associate and workforce", text: HIPAA_DEFINITIONS.id },
        { article: "transaction", text: HIPAA_DEFINITIONS.id },
      ],
      id: "care",
      words: {
        en: "Health care or a health plan, dealing with insurers by computer",
        es: "Servicio o seguro de salud que trata con aseguradoras por computadora",
      },
    },
    {
      from: [
        { article: "covered entity, business associate and workforce", text: HIPAA_DEFINITIONS.id },
      ],
      id: "records",
      words: {
        en: "Only handling health records for one of those",
        es: "Solo maneja expedientes para uno de esos",
      },
    },
  ],
  subject: "healthPrivacy",
  texts: [HIPAA_PRIVACY, HIPAA_SECURITY, HIPAA_BREACH, HIPAA_DEFINITIONS, HIPAA_ACCESS_2026],
  who: {
    from: [
      privacy("164.530(b)(1)"),
      security("164.308(a)(5)(i)"),
      { article: "covered entity, business associate and workforce", text: HIPAA_DEFINITIONS.id },
      { article: "transaction", text: HIPAA_DEFINITIONS.id },
    ],
    line: [
      {
        words: {
          en: "Health care that deals with insurers by computer, and whoever handles records for it",
          es: "Servicios de salud que tratan con aseguradoras por computadora, y quien maneja historiales para ellos",
        },
      },
    ],
    words: {
      en: "Clinics, dentists, pharmacies and others that bill health plans by computer, or ask them by computer whether a patient is covered or something is approved, and the health plans. Companies that handle health records for them have to give the security part.",
      es: "Clínicas, dentistas, farmacias y otros que cobran a los seguros de salud por computadora, o les preguntan por computadora si cubren a un paciente o aprueban algo, y los seguros de salud. Las empresas que manejan expedientes por encargo de ellos tienen que dar la parte de seguridad.",
    },
  },
  work: ["healthCare"],
};
