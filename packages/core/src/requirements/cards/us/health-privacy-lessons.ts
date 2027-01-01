import { type Requirement } from "../../requirement-contract";

export const healthPrivacyLessons: Requirement["lessons"] = [
  {
    covers: ["what-is-protected"],
    picture: "stethoscope",
    title: { en: "This is health information", es: "Esto es información de salud" },
  },
  {
    covers: ["only-what-is-needed"],
    picture: "eye",
    title: { en: "Only what the task needs", es: "Solo lo que necesita la tarea" },
  },
  {
    covers: ["everyday-care"],
    picture: "ear",
    title: { en: "Hallways, screens and paper", es: "Pasillos, pantallas y papeles" },
  },
  {
    covers: ["patient-rights", "faster-access"],
    picture: "speech bubble",
    title: { en: "When a patient asks", es: "Cuando un paciente pregunta" },
  },
  {
    covers: ["security"],
    picture: "key",
    title: { en: "Your sign-in is yours alone", es: "Tu cuenta es solo tuya" },
  },
  {
    covers: ["breaches", "privacy-policies", "sanctions"],
    picture: "water drop",
    title: { en: "Something got out: tell us now", es: "Algo se filtró: avisa ahora" },
  },
];
