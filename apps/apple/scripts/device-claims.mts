import { existsSync } from "node:fs";
import { type DeviceClaim, readDeviceClaims } from "../../../scripts/dev/agent-device.mts";

export type DeviceClaimDetail = { description: string; workspaceGone: boolean };

export function deviceClaimDetails(): Map<string, DeviceClaimDetail> {
  return new Map(
    readDeviceClaims({ platform: "ios" }).map((claim) => [
      claim.device.id.toUpperCase(),
      {
        description: describeClaim(claim),
        workspaceGone: Boolean(claim.owner?.workspace && !existsSync(claim.owner.workspace)),
      },
    ]),
  );
}

export function deviceClaims(): Map<string, string> {
  return new Map([...deviceClaimDetails()].map(([udid, detail]) => [udid, detail.description]));
}

function describeClaim({ blockedBy, owner }: DeviceClaim) {
  const description = ["agent-device", blockedBy, owner?.workspace, owner?.session, owner?.pid]
    .filter(Boolean)
    .join(" / ");

  const gone =
    owner?.workspace && !existsSync(owner.workspace) ? " (its workspace no longer exists)" : "";

  const state = owner?.stateDir ? `; state ${owner.stateDir}` : "";

  return `${description}${gone}${state}`;
}

export const DEVICE_CLAIM_HELP =
  "An agent-device session keeps its device until it is closed, even after its thread ends. " +
  "When the thread that owns one has finished, ask the user to close that session; never close another agent's session yourself. " +
  "With their go-ahead, `AGENT_DEVICE_STATE_DIR=<state> agent-device close --session <session>` closes it.";

export function assertDeviceUnclaimed(udid: string) {
  const claim = deviceClaims().get(udid);

  if (claim) {
    throw new Error(`Simulator ${udid} is in use: ${claim}. ${DEVICE_CLAIM_HELP}`);
  }
}
