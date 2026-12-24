import { type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";
import { type HelpLine } from "./help-lines/help-line";
import { HELP_ANYWHERE, HELP_LINES } from "./help-lines/help-lines";

export type PracticeHelp = {
  /** Who to call when it can't wait. Null where we don't know the number: the page says "your emergency number". */
  emergency: string | null;
  /** The country it's for. Null where we don't know anybody there. */
  country: string | null;
  /** Whether anybody there is listed for this. The page says it plainly when nobody is. */
  isListed: boolean;
  lines: HelpLine[];
};

/** Where somebody in danger gets help, in the country they're in. Nobody is told it was shown. */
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
