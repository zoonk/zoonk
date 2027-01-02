import { type InvitationProof } from "@zoonk/core/schools/invitations/join-school";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";

const KEPT = "zoonk-joining";

const toKey = (proof: InvitationProof) => ("code" in proof ? proof.code : proof.link);

/** They said it's them and had to log in first, so they join when this same tab is back. */
export function keepJoining(proof: InvitationProof): void {
  tabStorage.set(KEPT, toKey(proof));
}

/** Whether this tab is waiting to join with this very invitation. */
export function isJoining(proof: InvitationProof): boolean {
  return tabStorage.get(KEPT) === toKey(proof);
}

/** Only once: a reload or the link alone joins nothing. */
export function forgetJoining(): void {
  tabStorage.remove(KEPT);
}
