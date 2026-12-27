import { type MAX_OPTIONS } from "@zoonk/ai/tasks/items/item-schemas";

/** The answers a question on a screen has at most, and so one written for practice. */
export const MAX_CHOICE_OPTIONS = 5;

/** What a practice question from an exam can have, which is lettered to H. */
export const MAX_PRACTICE_OPTIONS: typeof MAX_OPTIONS = 8;

/** What fits beside each other on a phone, and what a child who hears them keeps in mind. */
export const MAX_HEARD_OPTIONS = 3;
