import { TEAMS_URL } from "@zoonk/utils/url";

/** Where a person reads what an AI asked for and says yes: `id` is the proposal's or its lessons' batch. */
export function getProposalUrl({
  id,
  organizationId,
}: {
  id: string;
  organizationId: string;
}): string {
  const base = process.env.TEAMS_APP_URL ?? TEAMS_URL;
  return new URL(`/c/${organizationId}/approve/${id}`, base).toString();
}
