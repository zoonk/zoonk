/**
 * A job that re-plans many learners refreshes this many plans at once: each refresh holds a
 * transaction, and learners' own requests share the same small database pool.
 */
export const PLAN_REFRESHES_AT_ONCE = 4;
