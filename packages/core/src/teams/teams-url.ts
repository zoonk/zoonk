import { TEAMS_URL } from "@zoonk/utils/url";

export function getTeamsUrl(path: string): string {
  return new URL(path, process.env.TEAMS_APP_URL ?? TEAMS_URL).toString();
}
