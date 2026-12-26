export const PRACTICE_TRAINEES = ["good", "lazy", "rude"] as const;
export type PracticeTrainee = (typeof PRACTICE_TRAINEES)[number];
