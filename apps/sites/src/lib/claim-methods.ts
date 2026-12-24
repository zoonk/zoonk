/** How a person shows that a company's page is theirs, as its own site takes it. */
export const CLAIM_METHODS = ["dns", "email", "file", "tag"] as const;

export type ClaimMethod = (typeof CLAIM_METHODS)[number];

/** The way they had picked, when this page still takes it. */
export function getFirstMethod({
  chosen,
  emailAllowed,
}: {
  chosen: ClaimMethod | null;
  emailAllowed: boolean;
}): ClaimMethod {
  if (chosen && (emailAllowed || chosen !== "email")) {
    return chosen;
  }

  return emailAllowed ? "email" : "dns";
}
