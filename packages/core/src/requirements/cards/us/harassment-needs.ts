import { type LawCard } from "../../requirement-contract";

type Need = LawCard["needs"][number];

export const COMPLAINTS_POLICY = {
  id: "policy",
  words: { en: "Your policy on sexual harassment", es: "Tu política sobre acoso sexual" },
} satisfies Need;

export const HOW_TO_COMPLAIN = {
  id: "reportingChannel",
  words: { en: "How people complain", es: "Cómo se denuncia" },
} satisfies Need;

export const WHO_TO_TURN_TO = {
  id: "contacts",
  words: {
    en: "Two people anybody can turn to",
    es: "Dos personas a las que cualquiera puede acudir",
  },
} satisfies Need;

export const WHERE_THEY_WORK = {
  id: "workplaces",
  words: { en: "Where your people work", es: "Dónde trabaja tu gente" },
} satisfies Need;
