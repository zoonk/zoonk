import "server-only";
import { validateActivity } from "../activities/validate-activity";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { type DrawnScreenToSave } from "./to-drawn-screens";

function unfitIn({ content, kind }: DrawnScreenToSave): { message: string; path: string }[] {
  if (kind === "activity") {
    const checked = validateActivity(content);
    return checked.ok ? [] : checked.issues;
  }

  const issues = safeParseStepContent(kind, content).error?.issues ?? [];
  return issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
}

/** What would leave a screen no app can read, which a player drops without a word. */
export function screenProblems(screens: readonly DrawnScreenToSave[]): string[] {
  return screens.flatMap((screen, index) =>
    unfitIn(screen).map(({ message, path }) => `screen ${String(index + 1)}, ${path}: ${message}`),
  );
}
