package com.zoonk.android.navigation

/** Who the shell shows screens to, from the session and the learner summary. */
sealed interface LearnerAccess {
    /** Restoring the stored session: gated screens wait, so no gate flashes before it's read. */
    data object Restoring : LearnerAccess

    data object Unavailable : LearnerAccess

    data object Visitor : LearnerAccess

    /** The stored session ended: log in again, since the plan is still there. */
    data object SessionEnded : LearnerAccess

    /** Signed in, the summary not read yet: screens load as for a learner with a goal. */
    data object SignedIn : LearnerAccess

    data class Learner(
        val hasActiveGoal: Boolean,
        val hasFollowedGoal: Boolean,
    ) : LearnerAccess

    fun allows(requirement: Requirement): Boolean {
        if (this == SignedIn) return true

        return when (requirement) {
            Requirement.None -> true
            Requirement.Viewer -> this != Unavailable
            Requirement.ResolvedSession -> this != Restoring && this != Unavailable
            Requirement.Account -> this is Learner
            Requirement.ActiveGoal -> this is Learner && hasActiveGoal
            Requirement.FollowedGoal -> this is Learner && hasFollowedGoal
        }
    }
}
