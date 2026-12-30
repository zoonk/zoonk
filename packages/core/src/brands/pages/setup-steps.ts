/** The steps between a company typing its website and its page: who it is, whose it is, its first lesson. */
export const SETUP_STEPS = ["company", "owner", "lesson"] as const;

export type SetupStep = (typeof SETUP_STEPS)[number];
