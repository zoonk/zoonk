import { type CaptureItem, buildOf } from "./media.mts";
import { commitIncludes, latestScreenChange } from "./provenance.mts";

export type History = {
  includes: (commit: string, ancestor: string) => Promise<boolean>;
  lastAndroidChange: (commit: string) => Promise<Date>;
};

export function historyOf(repository: string): History {
  return {
    includes: async (commit, ancestor) => commitIncludes({ ancestor, commit, repository }),
    lastAndroidChange: async (commit) => latestScreenChange({ app: "android", commit, repository }),
  };
}

/**
 * Whether the build a picture shows has the commit `fix`. An emulator's app names no commit, so it
 * has the fix when the checkout does and the app was installed after the fix's last Android change.
 */
export async function buildHas({
  fix,
  history,
  item,
}: {
  fix: string;
  history: History;
  item: CaptureItem;
}): Promise<boolean> {
  const { commit, id } = buildOf(item);

  if (item.platform !== "android" || !item.device || commit !== "unknown") {
    return history.includes(commit, fix);
  }

  const timestamp = /^installed (?<at>\S+), app \S/u.exec(id)?.groups?.at ?? "";
  const installedAt = new Date(timestamp);

  if (installedAt.toJSON() !== timestamp || !(await history.includes("HEAD", fix))) {
    return false;
  }

  return installedAt >= (await history.lastAndroidChange(fix));
}
