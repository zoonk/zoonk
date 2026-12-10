export const MAX_GOAL_PROMPT_LENGTH = 2000;

/** What a learner types as a goal's name. */
export const MAX_GOAL_TITLE_LENGTH = 120;

/** What saving a goal's name or title takes: room past what a learner types for one a model wrote, which is never cut. */
export const MAX_SAVED_GOAL_TITLE_LENGTH = 500;

/** Files, links or pasted texts a learner sends with one goal. */
export const MAX_GOAL_SOURCES = 5;

/** Several times what onboarding writes, since every AI call that builds the goal reads them. */
export const MAX_GOAL_DETAILS_LENGTH = 8000;

/** A paste this long, or one that would take a goal past its limit, is attached as material instead. */
export const PASTE_AS_MATERIAL_LENGTH = 1000;
