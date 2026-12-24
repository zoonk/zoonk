import { type Requirement } from "../../requirement-contract";
import {
  AEPD_PRIORITY,
  INCIBE_017,
  LEY_23_2015,
  LO_10_2022,
  LO_3_2007,
  SPAIN_PENAL_CODE,
  TELEFONO_016,
} from "./texts";

const law = (article: string) => ({ article, text: LO_10_2022.id });
const equality = (article: string) => ({ article, text: LO_3_2007.id });

const TRAINING = law("art. 12.2, párrafo tercero");

export const esSexualViolence: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, law("art. 3.1")],
      id: "sexual-violence",
      words: {
        en: "What sexual violence is: any sexual act without consent",
        es: "Qué es la violencia sexual: cualquier acto sexual sin consentimiento",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, law("art. 12.1"), equality("art. 7.1 y 7.4")],
      id: "sexual-harassment",
      words: { en: "Sexual harassment at work", es: "El acoso sexual en el trabajo" },
    },
    {
      by: "lesson",
      from: [TRAINING, law("art. 12.1"), equality("art. 7.2")],
      id: "sex-based-harassment",
      words: { en: "Harassment because of somebody’s sex", es: "El acoso por razón de sexo" },
    },
    {
      by: "lesson",
      from: [TRAINING, law("art. 3.1 y 12.1")],
      id: "digital",
      words: {
        en: "The same on a screen: messages, photos and threats",
        es: "Lo mismo en una pantalla: mensajes, fotos y amenazas",
      },
    },
    {
      by: "lesson",
      from: [law("art. 12.2, párrafo cuarto")],
      id: "job-risks",
      words: {
        en: "The risk of sexual violence in each job held by women, and what the company does about it",
        es: "El riesgo de violencia sexual en cada puesto ocupado por mujeres, y qué hace la empresa",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, law("art. 12.1, párrafo segundo")],
      id: "how-to-report",
      words: {
        en: "How to report it here, and what happens next",
        es: "Cómo denunciarlo aquí, y qué pasa después",
      },
    },
    {
      by: "company",
      from: [law("art. 12.1, párrafo segundo"), equality("art. 48.1")],
      id: "procedure",
      keptAs: "part",
      todo: {
        en: "Write how complaints are handled",
        es: "Escribir cómo se atienden las denuncias",
      },
      words: {
        en: "A procedure to prevent it and to handle complaints, online cases included",
        es: "Un procedimiento para prevenirlo y atender las denuncias, también las del ámbito digital",
      },
    },
    {
      by: "company",
      from: [law("art. 12.2, párrafo cuarto")],
      id: "risk-assessment",
      todo: { en: "Add it to your risk assessment", es: "Incluirla en tu evaluación de riesgos" },
      words: {
        en: "Sexual violence in the risk assessment of the jobs held by women",
        es: "La violencia sexual en la evaluación de riesgos de los puestos ocupados por mujeres",
      },
    },
  ],
  basis: "law",
  check: [],
  id: "es-sexual-violence",
  languages: ["es"],
  lessons: [
    {
      covers: ["sexual-violence"],
      from: [{ article: "art. 178", text: SPAIN_PENAL_CODE.id }],
      title: { en: "Without a yes, it’s violence", es: "Sin un sí, es violencia" },
    },
    {
      covers: ["sexual-harassment"],
      from: [{ article: "art. 184", text: SPAIN_PENAL_CODE.id }],
      title: { en: "It wasn’t “just a joke”", es: "No era “solo una broma”" },
    },
    {
      covers: ["sex-based-harassment"],
      title: { en: "Treated worse because of their sex", es: "Peor trato por ser mujer u hombre" },
    },
    {
      covers: ["digital"],
      from: [
        { article: "art. 197.7", text: SPAIN_PENAL_CODE.id },
        { article: "Canal Prioritario", text: AEPD_PRIORITY.id },
        { article: "017", text: INCIBE_017.id },
      ],
      title: { en: "Messages, photos and groups", es: "Mensajes, fotos y grupos" },
    },
    {
      covers: ["job-risks", "risk-assessment"],
      title: { en: "Where the risk is in each job", es: "Dónde está el riesgo en cada puesto" },
    },
    {
      covers: ["how-to-report", "procedure"],
      from: [
        { article: "arts. 10 y 20.5", text: LEY_23_2015.id },
        { article: "016", text: TELEFONO_016.id },
      ],
      title: { en: "How to report it here", es: "Cómo denunciarlo aquí" },
    },
  ],
  name: {
    en: "Sexual violence and respect at work",
    es: "Violencia sexual y respeto en el trabajo",
  },
  needs: [
    {
      id: "policy",
      words: {
        en: "Your procedure against sexual harassment and harassment because of sex",
        es: "El procedimiento de la empresa contra el acoso sexual y por razón de sexo",
      },
    },
    { id: "reportingChannel", words: { en: "Where to report", es: "Dónde denunciar" } },
    {
      id: "contacts",
      words: {
        en: "Two people anybody can turn to",
        es: "Dos personas a las que cualquiera puede acudir",
      },
    },
    {
      id: "risks",
      words: {
        en: "What your risk assessment says about sexual violence in each job",
        es: "Qué dice la evaluación de riesgos sobre la violencia sexual en cada puesto",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: {
    from: [],
    words: { en: "Yes. The law asks for no format.", es: "Sí. La ley no pide un formato." },
  },
  places: [{ country: "ES" }],
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "The law names no document. Keep the date, what was taught and who took it.",
      es: "La ley no nombra un documento. Conviene guardar la fecha, lo que se enseñó y quién participó.",
    },
  },
  subject: "sexualViolence",
  texts: [
    LO_10_2022,
    LO_3_2007,
    SPAIN_PENAL_CODE,
    AEPD_PRIORITY,
    INCIBE_017,
    LEY_23_2015,
    TELEFONO_016,
  ],
  time: { minimum: [], words: { en: "The law sets no hours.", es: "La ley no fija horas." } },
  when: {
    again: [],
    first: [],
    onChange: [],
    words: {
      en: "The law sets no date and doesn’t say how often.",
      es: "La ley no fija un plazo ni dice cada cuánto.",
    },
  },
  who: {
    conditions: [],
    from: [TRAINING, law("art. 12.2, párrafo segundo")],
    people: { en: "Everybody who works for the company", es: "Todo el personal de la empresa" },
    words: {
      en: "Every company, of any size. It has to offer the training to everybody who works for it, whatever their contract.",
      es: "Toda empresa, de cualquier tamaño. Tiene que ofrecer la formación a todo su personal, sea cual sea su contrato.",
    },
  },
};
