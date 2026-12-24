/** What a company can do beyond its academy, in the order its dashboard shows them. */
export const HOME_CARDS = ["problems", "ai", "lessons", "team", "jobs"] as const;

export type HomeCard = (typeof HOME_CARDS)[number];
