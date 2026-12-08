import { z } from "zod";

const stableVersion = z.string().regex(/^\d+\.\d+\.\d+$/u);
const versionResponse = z.object({ version: stableVersion });

const githubReleaseResponse = z.object({
  draft: z.literal(false),
  prerelease: z.literal(false),
  tag_name: z.string(),
});

const SWIFT_RELEASE_TAG = /^swift-(?<series>\d+\.\d+)(?:\.(?<patch>\d+))?-RELEASE$/u;

function readGitHubVersion(response: unknown) {
  const { tag_name: tag } = githubReleaseResponse.parse(response);
  const swift = SWIFT_RELEASE_TAG.exec(tag)?.groups;

  return swift
    ? `${swift.series}.${swift.patch ?? "0"}`
    : stableVersion.parse(tag.replace(/^v/u, ""));
}

export function readReleaseVersion({
  format,
  release,
}: {
  format: "github" | "version";
  release: unknown;
}) {
  return format === "github" ? readGitHubVersion(release) : versionResponse.parse(release).version;
}

export function isToolchainOutdated({ pinned, latest }: { pinned: string; latest: string }) {
  return pinned.localeCompare(latest, "en", { numeric: true }) < 0;
}
