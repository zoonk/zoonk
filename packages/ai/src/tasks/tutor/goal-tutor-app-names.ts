import { selectTutorLanguage } from "./goal-tutor-language";
import systemPrompt from "./goal-tutor.prompt.md";

const NAMES_LINE = "- Call what the app shows by the names it shows them";

/**
 * The buddy's line on the app's own names ("O Pegadinha", "caderno de erros"), as a learner in
 * `language` gets it, so an eval judge holds answers to the names the screen shows without seeing
 * the rest of the prompt.
 */
export function getGoalTutorAppNames(language: string): string {
  const line = systemPrompt.split("\n").find((text) => text.startsWith(NAMES_LINE));

  if (!line) {
    throw new Error(`The goal tutor prompt has no line starting "${NAMES_LINE}"`);
  }

  return selectTutorLanguage({ language, template: line, variety: false }).slice(2);
}
