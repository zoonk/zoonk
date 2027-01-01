import { type LawGroup, type Requirement } from "../../requirement-contract";
import { NOT_READ, silent } from "../unsaid";
import { LEY_15_2022, LEY_4_2023, RD_1026_2024 } from "./texts";

const decree = (article: string) => ({ article, text: RD_1026_2024.id });
const law = (article: string) => ({ article, text: LEY_4_2023.id });

const TRAINING = decree("anexo I, cuarto");

const COUNTED = [
  decree("art. 2.1 y 2.2"),
  decree("art. 3.1"),
  decree("art. 3.2"),
  decree("art. 3.3"),
];

const shared = {
  again: [silent(RD_1026_2024)],
  first: [silent(RD_1026_2024)],
  holds: [silent(RD_1026_2024)],
  lasts: [silent(RD_1026_2024)],
  starts: [silent(RD_1026_2024)],
} satisfies Partial<LawGroup>;

export const esLgbtiEquality: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, law("art. 3")],
      id: "basic-ideas",
      words: {
        en: "The basic ideas: sexual orientation, sexual identity, gender expression and diverse families",
        es: "Las ideas básicas: orientación sexual, identidad sexual, expresión de género y familias diversas",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "rights",
      words: {
        en: "LGBTI people’s rights at work: equal treatment and no discrimination",
        es: "Los derechos de las personas LGTBI en el trabajo: igualdad de trato y no discriminación",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "our-measures",
      words: {
        en: "What your company’s measures are, and who they’re for",
        es: "Qué medidas tiene la empresa, y para quién son",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "trans-support",
      words: {
        en: "How the company supports trans people at work, if it has a protocol for it",
        es: "Cómo acompaña la empresa a las personas trans, si tiene un protocolo para ello",
      },
    },
    {
      by: "lesson",
      from: [TRAINING, decree("anexo II")],
      id: "harassment-protocol",
      words: {
        en: "The protocol against harassment: how to spot it, prevent it and report it",
        es: "El protocolo contra el acoso: cómo detectarlo, prevenirlo y denunciarlo",
      },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "language",
      words: { en: "Respectful words", es: "Un lenguaje respetuoso" },
    },
    {
      by: "lesson",
      for: { groups: ["recruiters"] },
      from: [decree("anexo I, segundo")],
      id: "hiring",
      words: {
        en: "Choosing people without stereotypes, for whoever takes part in hiring",
        es: "Elegir sin estereotipos, para quien participa en la selección",
      },
    },
    {
      by: "company",
      from: [law("art. 15.1"), decree("art. 4, 5 y 8.3"), decree("art. 5.3")],
      id: "agreed-measures",
      todo: { en: "Set your LGBTI measures", es: "Fijar tus medidas LGTBI" },
      words: {
        en: "Measures on hiring, promotion, leave and discipline too, from your collective agreement or agreed with your staff’s side. With an agreement or staff representatives, talks start within three months of passing 50 people. With no deal three months later, or an agreement that leaves them out, the decree’s own apply",
        es: "Medidas también sobre contratación, ascensos, permisos y sanciones, las de tu convenio o las acordadas con la parte social. Con convenio o representantes, la negociación empieza dentro de los tres meses desde que se superan las 50 personas. Sin acuerdo tres meses después, o si el convenio no las incluye, se aplican las del decreto",
      },
    },
    {
      by: "company",
      from: [law("art. 15.1"), decree("art. 8.4 y anexo II"), decree("anexo II")],
      id: "protocol",
      keptAs: "part",
      todo: {
        en: "Write a protocol against harassment",
        es: "Escribir un protocolo frente al acoso",
      },
      words: {
        en: "A protocol against harassment and violence, on its own or inside the general one, for job applicants, agency workers, suppliers and visitors too",
        es: "Un protocolo frente al acoso y la violencia, propio o dentro del general, también para quien pide un puesto, el personal cedido, proveedores y visitas",
      },
    },
    {
      by: "company",
      from: [TRAINING],
      id: "training-plan",
      todo: {
        en: "Put this training in your training plan",
        es: "Incluirla en tu plan de formación",
      },
      words: {
        en: "This training inside the company’s training plan",
        es: "Esta formación dentro del plan de formación de la empresa",
      },
    },
  ],
  asksMore: NOT_READ,
  basis: "law",
  before: [
    {
      from: [TRAINING],
      kind: "says",
      need: "policy",
      words: {
        en: "Your measures and your protocol against harassment, since the training explains them",
        es: "Tus medidas y tu protocolo frente al acoso, porque la formación los explica",
      },
    },
  ],
  check: [],
  cost: [NOT_READ],
  groups: [
    {
      ...shared,
      from: [law("art. 15.1"), TRAINING],
      id: "everybody",
      isEveryone: true,
      who: {
        en: "Everybody, managers and leadership included",
        es: "Toda la plantilla, también mandos y dirección",
      },
    },
    {
      ...shared,
      from: [decree("anexo I, segundo")],
      id: "recruiters",
      who: { en: "Whoever takes part in hiring", es: "Quien participa en la contratación" },
    },
  ],
  id: "es-lgbti-equality",
  languages: ["es"],
  lessons: [
    {
      covers: ["basic-ideas"],
      picture: "open book",
      title: { en: "What each word means", es: "Qué significa cada palabra" },
    },
    {
      covers: ["rights", "our-measures", "agreed-measures", "training-plan"],
      from: [{ article: "art. 9", text: LEY_15_2022.id }],
      picture: "balance scale",
      title: { en: "The same rights, every day", es: "Los mismos derechos, cada día" },
    },
    {
      covers: ["language", "trans-support"],
      picture: "speech bubble",
      title: { en: "Say it with respect", es: "Dilo con respeto" },
    },
    {
      covers: ["harassment-protocol", "protocol"],
      picture: "hand",
      title: { en: "When it’s harassment", es: "Cuando es acoso" },
    },
    {
      covers: ["hiring"],
      picture: "application form",
      title: { en: "Choosing for the job, nothing else", es: "Elegir por el puesto, y nada más" },
    },
  ],
  name: { en: "LGBTI equality at work", es: "Igualdad LGTBI en el trabajo" },
  needs: [
    {
      id: "policy",
      words: {
        en: "Your LGBTI measures, your protocol against harassment and, if you have one, the one to support trans people",
        es: "Las medidas LGTBI de la empresa, el protocolo frente al acoso y, si lo hay, el de acompañamiento a personas trans",
      },
    },
    {
      id: "reportingChannel",
      words: {
        en: "Where to report, and who looks into it",
        es: "Dónde denunciar, y quién lo investiga",
      },
    },
  ],
  notice: [],
  offeredIn: [],
  online: [silent(RD_1026_2024)],
  places: [{ country: "ES" }],
  proof: { keepFor: [silent(RD_1026_2024)], keeps: [silent(RD_1026_2024)] },
  subject: "lgbtiEquality",
  texts: [RD_1026_2024, LEY_4_2023, LEY_15_2022],
  who: {
    from: [law("art. 15.1"), ...COUNTED, decree("art. 2.3")],
    line: [
      { words: { en: "From 51 people in the company", es: "Desde 51 personas en la empresa" } },
    ],
    words: {
      en: "Companies with more than 50 people, counting every workplace and every kind of contract on the last day of June and of December. Somebody part-time counts as one, and so does each 100 days, or part of 100, worked under fixed-term contracts that ended in the last six months. Once talks have begun, dropping to 50 doesn’t end it. People an agency lends you get your measures while they work with you.",
      es: "Empresas de más de 50 personas, sumando todos los centros y todos los tipos de contrato el último día de junio y de diciembre. Quien trabaja a tiempo parcial cuenta como una persona, y también cada 100 días, o fracción, trabajados con contratos temporales que terminaron en los últimos seis meses. Una vez empezada la negociación, bajar a 50 no la termina. A quien te cede una empresa de trabajo temporal se le aplican tus medidas mientras trabaja contigo.",
    },
  },
};
