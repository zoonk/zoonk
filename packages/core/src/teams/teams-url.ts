import { TEAMS_URL } from "@zoonk/utils/url";

/** The address of a page of Teams, for a link somebody opens from outside it: an email, an AI's answer. */
export function getTeamsUrl(path: string): string {
  return new URL(path, process.env.TEAMS_APP_URL ?? TEAMS_URL).toString();
}
