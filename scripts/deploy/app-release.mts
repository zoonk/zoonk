import { appendFileSync } from "node:fs";
import { requiredEnv } from "./config.mts";

const PART_LIMIT = 1000;

export const STORES = ["ios", "android"] as const;

export type Store = (typeof STORES)[number];

/** The version and build number both apps ship for a release, from its tag: `v2.14.0` is 2.14.0 (2014000). */
export function appRelease(tag: string): { build: number; tags: string[]; version: string } {
  const parts = /^v(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u.exec(tag)?.slice(1).map(Number);

  if (!parts) {
    throw new Error(`${tag} isn't a release tag like v2.14.0. Run this workflow on one.`);
  }

  const [major = 0, minor = 0, patch = 0] = parts;

  if (minor >= PART_LIMIT || patch >= PART_LIMIT) {
    throw new Error(`${tag} has no build number: minor and patch go up to ${PART_LIMIT - 1}.`);
  }

  return {
    build: (major * PART_LIMIT + minor) * PART_LIMIT + patch,
    tags: STORES.map((store) => `${store}-${tag}`),
    version: parts.join("."),
  };
}

if (import.meta.main) {
  if (requiredEnv("GITHUB_REF_TYPE") !== "tag") {
    throw new Error("Run this workflow on a release's tag, such as v2.14.0.");
  }

  const { build, version } = appRelease(requiredEnv("GITHUB_REF_NAME"));
  appendFileSync(requiredEnv("GITHUB_OUTPUT"), `version=${version}\nbuild=${build}\n`);
}
