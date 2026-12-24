import { getTeamsUrl } from "../teams-url";

/** Where a person reads what an AI asked for and says yes: `id` is the proposal's or its lessons' batch. */
export function getProposalUrl({ address, id }: { address: string; id: string }): string {
  return getTeamsUrl(`/c/${address}/approve/${id}`);
}
