import { type Requirement } from "../../requirement-contract";
import { EEOC_TIME_LIMITS, NYC_COMPLAINTS, NY_REPORT } from "./lesson-texts";

export const newYorkHarassmentLessons: Requirement["lessons"] = [
  {
    covers: ["what-it-is"],
    picture: "magnifying glass",
    title: { en: "What harassment is, and what it isn’t", es: "Qué es acoso y qué no lo es" },
  },
  {
    covers: ["examples"],
    picture: "smartphone",
    title: {
      en: "Jokes, messages and after-work drinks",
      es: "Bromas, mensajes y salidas después del trabajo",
    },
  },
  {
    covers: ["laws", "retaliation"],
    picture: "shield",
    title: { en: "The law is on your side", es: "La ley está de tu lado" },
  },
  {
    covers: ["where-to-complain", "complain-here", "policy", "written-notice"],
    from: [
      { article: "phone and deadline", text: NY_REPORT.id },
      { article: "how to report", text: NYC_COMPLAINTS.id },
      { article: "300 days", text: EEOC_TIME_LIMITS.id },
    ],
    picture: "lifebuoy",
    title: { en: "Where to go for help", es: "Dónde pedir ayuda" },
  },
  {
    covers: ["bystanders"],
    picture: "eye",
    title: { en: "When you see it happen", es: "Cuando ves que pasa" },
  },
  {
    covers: ["managers"],
    picture: "compass rose",
    title: { en: "If you lead people", es: "Si tienes gente a cargo" },
  },
];
