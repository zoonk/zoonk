/**
 * The steps between a company typing its website and its academy: who the company is, whose it is,
 * what else we read and the academy being written.
 */
export const SETUP_STEPS = ["company", "owner", "sources", "academy"] as const;

export type SetupStep = (typeof SETUP_STEPS)[number];
