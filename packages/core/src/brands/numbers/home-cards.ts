/** What a company can do beyond its page, in the order its dashboard shows them. */
export const HOME_CARDS = ["lessons", "problems", "ai", "team", "jobs"] as const;

export type HomeCard = (typeof HOME_CARDS)[number];
