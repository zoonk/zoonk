import storeBuilds from "../../../store-builds.json" with { type: "json" };

export const CLIENT_HEADER = "Zoonk-Client";
export const UPDATE_HEADER = "Zoonk-Update";
export const UPDATE_REQUIRED = "required";

type OldestBuilds = Record<"android" | "ios", { oldest: string }>;

const CLIENT = /^(?<platform>android|ios)\/(?<version>\d+\.\d+\.\d+)$/u;

function isOlder({ oldest, version }: { oldest: string; version: string }): boolean {
  const wanted = oldest.split(".").map(Number);
  const parts = version.split(".").map(Number);
  const different = wanted.findIndex((part, index) => part !== parts[index]);

  return different !== -1 && Number(parts[different]) < Number(wanted[different]);
}

export function needsUpdate(client: string | null, oldest: OldestBuilds = storeBuilds): boolean {
  const { platform, version } = CLIENT.exec(client ?? "")?.groups ?? {};

  return (
    version !== undefined &&
    (platform === "android" || platform === "ios") &&
    isOlder({ oldest: oldest[platform].oldest, version })
  );
}
