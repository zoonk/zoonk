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
        val hasFollowedGoal: Boolean,
    ) : LearnerAccess

    /** No session, as main's visitor: the frame has no tabs, since each would only ask them to log in. */
    val isVisitor: Boolean
        get() = this == Visitor || this == SessionEnded

    fun allows(requirement: Requirement): Boolean {
        if (this == SignedIn) return true

        return when (requirement) {
            Requirement.None -> true
            Requirement.Viewer -> this != Unavailable
            Requirement.ResolvedSession -> this != Restoring && this != Unavailable
            Requirement.Account -> this is Learner
            Requirement.FollowedGoal -> this is Learner && hasFollowedGoal
        }
    }
}
