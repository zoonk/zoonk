/** `Concern.why` of what reaches the people the school named to answer, and nobody else. */
export const ASKED = "askedForPerson";
export const WROTE = "wroteSomething";
/** An adult wrote down something serious, such as that they hurt someone. Who cares for them sees it too. */
export const HURT = "hurtSomeone";

export const WHY = [ASKED, WROTE, HURT] as const;
