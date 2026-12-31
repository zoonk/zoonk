export const HOME_CARDS = ["lessons", "problems", "ai", "team", "jobs"] as const;

export type HomeCard = (typeof HOME_CARDS)[number];
