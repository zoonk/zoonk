import { type InvitationProof } from "@zoonk/core/schools/invitations/join-school";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";

const KEPT = "zoonk-joining";

const toKey = (proof: InvitationProof) => ("code" in proof ? proof.code : proof.link);

/** They said it's them and had to log in first, so they join when this same tab is back. */
export function keepJoining(proof: InvitationProof): void {
  tabStorage.set(KEPT, toKey(proof));
}

/** Whether this tab was waiting to join with this very invitation. Only the first to ask is told. */
export function takeJoining(proof: InvitationProof): boolean {
  const kept = tabStorage.get(KEPT);
  tabStorage.remove(KEPT);
  return kept === toKey(proof);
}
