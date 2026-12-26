import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { NEW_YORK } from "./places";
import { NY_SAFETY_COMMITTEES } from "./texts/new-york-work";

export const usSafetyCommitteesNewYork: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "(5)", text: NY_SAFETY_COMMITTEES.id }],
      id: "course",
      who: { en: "Whoever they go to", es: "A quien acudan" },
      words: {
        en: "What a safety committee does, its rights, and safety and health at work",
        es: "Qué hace un comité de seguridad, sus derechos, y la seguridad y la salud en el trabajo",
      },
    },
    {
      by: "company",
      from: [
        { article: "(5)", text: NY_SAFETY_COMMITTEES.id },
        { article: "(6)", text: NY_SAFETY_COMMITTEES.id },
      ],
      id: "time",
      todo: { en: "Give the committee paid time to go", es: "Dar al comité tiempo pagado para ir" },
      words: {
        en: "Up to 4 hours of paid time for each member to go, and nobody punished for it",
        es: "Hasta 4 horas pagadas para que cada miembro vaya, y nadie sufre un castigo por eso",
      },
    },
  ],
  asksMore: silent(NY_SAFETY_COMMITTEES),
  before: [silent(NY_SAFETY_COMMITTEES)],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(NY_SAFETY_COMMITTEES)],
      first: [silent(NY_SAFETY_COMMITTEES)],
      from: [{ article: "(5)", text: NY_SAFETY_COMMITTEES.id }],
      holds: [NOT_READ],
      id: "members",
      lasts: [silent(NY_SAFETY_COMMITTEES)],
      starts: [silent(NY_SAFETY_COMMITTEES)],
      who: {
        en: "Members of the safety committee, when they want to go",
        es: "Miembros del comité de seguridad, cuando quieran ir",
      },
    },
  ],
  id: "us-safety-committees-new-york",
  languages: ["es"],
  name: {
    en: "Paid time for the safety committee, New York",
    es: "Tiempo pagado para el comité de seguridad, Nueva York",
  },
  online: [silent(NY_SAFETY_COMMITTEES)],
  places: [NEW_YORK],
  proof: { keepFor: [silent(NY_SAFETY_COMMITTEES)], keeps: [silent(NY_SAFETY_COMMITTEES)] },
  subject: "committeeTimeOff",
  texts: [NY_SAFETY_COMMITTEES],
  who: {
    from: [
      { article: "1(a)", text: NY_SAFETY_COMMITTEES.id },
      { article: "(5)", text: NY_SAFETY_COMMITTEES.id },
    ],
    line: [
      {
        words: {
          en: "From 10 people in New York, where they set up a safety committee",
          es: "Desde 10 personas en Nueva York, donde formaron un comité de seguridad",
        },
      },
    ],
    words: {
      en: "Companies with 10 people or more in New York whose people set up a safety committee. You let its members go to a training, and nobody else has to take one.",
      es: "Empresas con 10 personas o más en Nueva York cuyo personal formó un comité de seguridad. Dejas que sus miembros vayan a una capacitación, y nadie más tiene que tomarla.",
    },
  },
});
