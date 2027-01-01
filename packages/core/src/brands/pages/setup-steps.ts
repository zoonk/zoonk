export const SETUP_STEPS = ["company", "owner", "lesson"] as const;

export type SetupStep = (typeof SETUP_STEPS)[number];
