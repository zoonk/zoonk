import { type PreviewApp } from "./preview-apps.mts";

/** How many previews agents may make without the owner's word. Only the owner changes them. */
const MAX_PREVIEWS = { a30Days: 10, aPullRequest: 2 } as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export type PreviewRun = { conclusion: string | null; displayTitle: string };

/** `run-name` in pr-preview.yml gives a run this title, which is what the next request counts. */
export function getPreviewTitle({ apps, pr }: { apps: readonly PreviewApp[]; pr: number }): string {
  return `Preview #${pr}: ${apps.join(", ")}`;
}

export function getCountStart(now: Date): string {
  return new Date(now.getTime() - 30 * DAY_MS).toISOString().slice(0, 10);
}

function isOnlyTheBlog(apps: readonly string[]): boolean {
  return apps.every((app) => app === "blog");
}

/**
 * A preview builds each app on a machine Vercel bills by the core, whatever it's for. The blog's
 * costs almost nothing and every post needs one, so it isn't counted.
 */
export function refusePreview({
  apps,
  pr,
  runs,
}: {
  apps: readonly PreviewApp[];
  pr: number;
  runs: readonly PreviewRun[];
}): string | null {
  if (isOnlyTheBlog(apps)) {
    return null;
  }

  const counted = runs.filter(
    ({ conclusion, displayTitle }) =>
      conclusion !== "cancelled" && !isOnlyTheBlog((displayTitle.split(": ")[1] ?? "").split(", ")),
  );

  const ofPullRequest = counted.filter(({ displayTitle }) =>
    displayTitle.startsWith(`Preview #${pr}:`),
  );

  const reached =
    (ofPullRequest.length >= MAX_PREVIEWS.aPullRequest &&
      `#${pr} already had ${ofPullRequest.length} previews`) ||
    (counted.length >= MAX_PREVIEWS.a30Days &&
      `Agents already made ${counted.length} previews in the last 30 days`);

  return reached
    ? `${reached}, which is the limit: every one is billed. Test on this machine with \`pnpm start\`, the same production build. If the owner has to try this on Vercel, ask them, then add --owner-said "<their words>".`
    : null;
}
