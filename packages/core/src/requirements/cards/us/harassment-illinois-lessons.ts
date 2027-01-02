import { type Requirement } from "../../requirement-contract";

export const illinoisHarassmentLessons: Requirement["lessons"] = [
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
    covers: ["restaurants"],
    picture: "beer mug",
    title: { en: "Behind the bar and at the table", es: "Detrás de la barra y en la mesa" },
  },
  {
    covers: ["laws", "company-duties"],
    picture: "shield",
    title: {
      en: "The law, and what your company owes you",
      es: "La ley, y lo que te debe tu empresa",
    },
  },
  {
    covers: ["get-help", "policy", "restaurant-policy", "chicago-policy"],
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
