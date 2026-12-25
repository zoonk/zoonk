import { readDeviceClaims } from "../../../scripts/dev/agent-device.mts";

export function androidDeviceClaims(environment?: Record<string, string | undefined>): Set<string> {
  const claims = readDeviceClaims({ environment, platform: "android" });
  return new Set(claims.map(({ device }) => device.id.toLowerCase()));
}
