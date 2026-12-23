/** How a person shows that a company's page is theirs, as its own site takes it. */
export const CLAIM_METHODS = ["dns", "email", "file", "tag"] as const;

export type ClaimMethod = (typeof CLAIM_METHODS)[number];
