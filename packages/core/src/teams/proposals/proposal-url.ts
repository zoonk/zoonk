import { getTeamsUrl } from "../teams-url";

export function getProposalUrl({ address, id }: { address: string; id: string }): string {
  return getTeamsUrl(`/c/${address}/approve/${id}`);
}
