import { type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";
import { type HelpLine } from "./help-lines/help-line";
import { HELP_ANYWHERE, HELP_LINES } from "./help-lines/help-lines";

export type PracticeHelp = {
  emergency: string | null;
  country: string | null;
  isListed: boolean;
  lines: HelpLine[];
};

/** Nobody is told it was shown. */
export function getPracticeHelp({
  country,
  danger,
}: {
  country: string | null;
  danger: PracticeDanger;
}): PracticeHelp {
  const help = country ? HELP_LINES[country] : undefined;

  if (!help) {
    return { country, emergency: null, isListed: false, lines: [HELP_ANYWHERE] };
  }

  return {
    country,
    emergency: danger === "selfHarm" ? help.ambulance : help.police,
    isListed: help.lines[danger].length > 0,
    lines: [...help.lines[danger], HELP_ANYWHERE],
  };
}
