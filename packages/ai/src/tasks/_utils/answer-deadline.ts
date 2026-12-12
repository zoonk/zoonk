/**
 * An answer ends, saved or failed, long before the platform stops the function, so a stalled
 * provider or tool never leaves the learner on "Thinking…". The SDK stops waiting for a tool that
 * ignores the abort.
 */
export const ANSWER_DEADLINE_MS = 90_000;
