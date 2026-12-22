import { z } from "zod";
import { type Version, compareVersions } from "./production-release.mts";

const MS_PER_DAY = 86_400_000;

/** A raise reaches production days after it merges, and a weekly learner has to open the app twice to see it. */
const LEAVING_DAYS = 14;

const versionSchema = z.string().regex(/^\d+\.\d+\.\d+$/u);

const supportSchema = z.strictObject({
  /** The oldest build still protected when `oldest` was raised; those below `oldest` leave after `LEAVING_DAYS`. */
  before: versionSchema.optional(),
  oldest: versionSchema,
  since: z.iso.date(),
});

type Support = z.infer<typeof supportSchema>;

/** What someone read `builds` to handle (`stage=dayAfter`), in which operations, and why it's safe there. */
const handledSchema = z.strictObject({
  builds: z.array(z.string()).min(1),
  change: z.string(),
  operations: z.array(z.string()),
  why: z.string().trim().min(1),
});

export const storeBuildsSchema = z.strictObject({
  android: supportSchema,
  handled: z.array(handledSchema),
  ios: supportSchema,
});

export type StoreBuilds = z.infer<typeof storeBuildsSchema>;

export const PLATFORMS = ["ios", "android"] as const;

export type Platform = (typeof PLATFORMS)[number];

export type Build = { commit: string; platform: Platform; tag: string };

function toVersion(text: string): Version {
  const [major = 0, minor = 0, patch = 0] = text.split(".").map(Number);
  return [major, minor, patch];
}

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / MS_PER_DAY;
}

function protectedFrom({ before, oldest, since }: Support, today: string): string {
  return before && daysBetween(since, today) < LEAVING_DAYS ? before : oldest;
}

export function toBuild(tag: string, commit: string): Build | null {
  const { platform, version } =
    /^(?<platform>ios|android)-v(?<version>\d+\.\d+\.\d+)$/u.exec(tag)?.groups ?? {};

  return version && (platform === "ios" || platform === "android")
    ? { commit, platform, tag }
    : null;
}

/** The builds learners may still have, newest first. Throws when a platform's oldest one has no tag, so none is missed. */
export function supportedBuilds({
  storeBuilds,
  tags,
  today,
}: {
  storeBuilds: StoreBuilds;
  tags: Map<string, string>;
  today: string;
}): Build[] {
  return PLATFORMS.flatMap((platform) => {
    const support = storeBuilds[platform];
    const oldestTag = `${platform}-v${support.oldest}`;

    if (!tags.has(oldestTag)) {
      throw new Error(
        `apps/store-builds.json says the oldest supported build is ${oldestTag}, and there's no such tag, so the builds in the stores can't be checked. Fix "oldest", or push the tag on the release that build was made from.`,
      );
    }

    const from = toVersion(protectedFrom(support, today));

    return [...tags]
      .flatMap(([tag, commit]) => toBuild(tag, commit) ?? [])
      .filter((build) => build.platform === platform)
      .map((build) => ({ build, version: toVersion(build.tag.split("-v").at(-1) ?? "") }))
      .filter(({ version }) => compareVersions(version, from) >= 0)
      .toSorted((left, right) => compareVersions(right.version, left.version))
      .map(({ build }) => build);
  });
}

/** Why this change to a platform's support would drop builds too soon. */
export function raiseProblems({
  main,
  storeBuilds,
  today,
}: {
  main: StoreBuilds;
  storeBuilds: StoreBuilds;
  today: string;
}): string[] {
  return PLATFORMS.flatMap((platform) => {
    const support = storeBuilds[platform];
    const kept = main[platform];

    if (
      JSON.stringify(support) === JSON.stringify(kept) ||
      compareVersions(toVersion(support.oldest), toVersion(kept.oldest)) < 0
    ) {
      return [];
    }

    const before = protectedFrom(kept, today);

    return support.before === before && Math.abs(daysBetween(support.since, today)) <= 1
      ? []
      : [
          `error: apps/store-builds.json changes what "${platform}" supports, so it needs "before": "${before}" and "since": "${today}". Builds below ${support.oldest} stay protected for ${LEAVING_DAYS} days from then, while production starts asking them to update.`,
        ];
  });
}
