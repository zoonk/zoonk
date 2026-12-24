/** The three made-up people every page is tested with. */
export const PRACTICE_TRAINEES = ["good", "lazy", "rude"] as const;
export type PracticeTrainee = (typeof PRACTICE_TRAINEES)[number];
