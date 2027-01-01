/** How many previews agents may make without the owner's word. Only the owner changes them. */
const MAX_PREVIEWS = { a30Days: 10, aPullRequest: 2 } as const;

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** `run-name` in pr-preview.yml gives each run this title, so the list of runs says what was asked. */
const TITLE = /^Preview #(?<pr>\d+): (?<apps>.+?)(?<agreed> \(owner agreed\))?$/u;

export type Preview = {
  agreed: boolean;
  apps: string;
  createdAt: number;
  number: number;
  pr: number;
};

export type PreviewRun = { createdAt: string; displayTitle: string; number: number };

export function readPreviews(runs: readonly PreviewRun[]): Preview[] {
  return runs.flatMap(({ createdAt, displayTitle, number }) => {
    const { agreed, apps, pr } = TITLE.exec(displayTitle)?.groups ?? {};

    return apps
      ? [
          {
            agreed: Boolean(agreed),
            apps,
            createdAt: Date.parse(createdAt),
            number,
            pr: Number(pr),
          },
        ]
      : [];
  });
}

/** The blog's costs almost nothing and every post needs one, and the owner's own aren't the agents'. */
function isCounted({ agreed, apps }: Preview): boolean {
  return !agreed && apps !== "blog";
}

function findLimit(asked: Preview, built: readonly Preview[]): string | null {
  if (!isCounted(asked)) {
    return null;
  }

  const recent = built.filter(
    (preview) => isCounted(preview) && preview.createdAt > asked.createdAt - WINDOW_MS,
  );

  const ofPullRequest = recent.filter(({ pr }) => pr === asked.pr);

  const reached =
    (ofPullRequest.length >= MAX_PREVIEWS.aPullRequest &&
      `#${asked.pr} already had ${ofPullRequest.length} previews`) ||
    (recent.length >= MAX_PREVIEWS.a30Days &&
      `Agents already made ${recent.length} previews in the last 30 days`);

  return reached
    ? `${reached}, which is the limit: every one is billed. Test on this machine with \`pnpm start\`, the same production build. If the owner has to try this on Vercel, ask them, then run \`pnpm preview\` with --owner-said "<their words>".`
    : null;
}

/**
 * Why a preview may not be built, or null. Each one's answer follows from the ones asked before it:
 * a refused one never counts, a canceled one does, since Vercel may have built it, and two asked at
 * the same moment can't both take the last place.
 */
export function refusePreview(asked: Preview, previews: readonly Preview[]): string | null {
  const earlier = previews
    .filter(({ number }) => number < asked.number)
    .toSorted((left, right) => left.number - right.number);

  const built: Preview[] = [];

  for (const preview of earlier) {
    if (!findLimit(preview, built)) {
      built.push(preview);
    }
  }

  return findLimit(asked, built);
}
