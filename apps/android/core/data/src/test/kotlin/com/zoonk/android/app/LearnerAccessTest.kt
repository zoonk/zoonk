package com.zoonk.android.app

import com.zoonk.android.data.ANA
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.data.summary
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.LearnerAccess
import com.zoonk.android.navigation.requirement
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathGoalExamCountry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class LearnerAccessTest {
    private val signedIn = SessionState.SignedIn(AuthenticatedSession(ANA, "token", "local"), account(ANA), isGuest = false)
    private val noGoals = summary(readAt = 0, nextChangeAt = 0)

    private fun goal(
        kind: LearnerSummaryGoal.Kind,
        status: LearnerSummaryGoal.Status = LearnerSummaryGoal.Status.ACTIVE,
    ) = LearnerSummaryGoal(
        audience = null,
        company = null,
        courseChapterId = null,
        courseId = null,
        courseLevel = null,
        id = UUID.randomUUID(),
        isActive = status == LearnerSummaryGoal.Status.ACTIVE,
        isSettingUp = false,
        kind = kind,
        language = "en",
        languageFlag = null,
        regionChoices = emptyList(),
        readingScript = null,
        scriptChoices = emptyList(),
        rebuild = LearnerSummaryGoal.Rebuild.NONE,
        contentCountry = null,
        countryDependent = false,
        examCountry = null,
        examplesCountry = null,
        languageCountry = PathGoalExamCountry("US", "United States"),
        suggested = emptyList(),
        status = status,
        examDate = null,
        targetLanguage = null,
        targetRegion = null,
        title = "Goal",
        displayName = "Goal",
    )

    @Test
    fun theSessionDecidesBeforeTheSummaryIsRead() {
        assertEquals(LearnerAccess.Restoring, learnerAccess(SessionState.Restoring, LoadState.Idle))
        assertEquals(LearnerAccess.Unavailable, learnerAccess(SessionState.Unavailable, LoadState.Idle))
        assertEquals(LearnerAccess.Visitor, learnerAccess(SessionState.SignedOut(), LoadState.Idle))
        assertEquals(LearnerAccess.SessionEnded, learnerAccess(SessionState.SignedOut(sessionEnded = true), LoadState.Idle))
        assertEquals(LearnerAccess.SignedIn, learnerAccess(signedIn, LoadState.Loading))
    }

    @Test
    fun historyNeedsOnlyASessionButMocksNeedAFollowedGoal() {
        val explanation = goal(LearnerSummaryGoal.Kind.EXPLAIN)
        val plan = goal(LearnerSummaryGoal.Kind.LEARN)
        val archived = goal(LearnerSummaryGoal.Kind.LEARN, LearnerSummaryGoal.Status.ARCHIVED)
        val explaining = noGoals.copy(activeGoalId = explanation.id, goals = listOf(explanation, archived))
        val studying = noGoals.copy(activeGoalId = plan.id, goals = listOf(plan))
        val history = listOf(AppRoute.Lessons(), AppRoute.Lessons(saved = true), AppRoute.Mistakes)
        val explanationAccess = learnerAccess(signedIn, LoadState.Loaded(explaining))
        val planAccess = learnerAccess(signedIn, LoadState.Loaded(studying))
        val unselected = noGoals.copy(goals = listOf(plan.copy(isActive = false)))
        val noSelection = learnerAccess(signedIn, LoadState.Loaded(unselected))
        val empty = learnerAccess(signedIn, LoadState.Loaded(noGoals))
        val guest = learnerAccess(signedIn.copy(isGuest = true), LoadState.Loaded(noGoals))

        for (route in history) {
            assertFalse(LearnerAccess.Visitor.allows(route.requirement))
            assertTrue(guest.allows(route.requirement))
            assertTrue(explanationAccess.allows(route.requirement))
            assertTrue(planAccess.allows(route.requirement))
            assertTrue(noSelection.allows(route.requirement))
            assertTrue(empty.allows(route.requirement))
        }
        assertFalse(empty.allows(AppRoute.MockChooser.requirement))
        assertFalse(explanationAccess.allows(AppRoute.MockChooser.requirement))
        assertTrue(noSelection.allows(AppRoute.MockChooser.requirement))
        assertTrue(planAccess.allows(AppRoute.MockChooser.requirement))
    }
}
