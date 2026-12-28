package com.zoonk.android.feature.onboarding

import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.EventTracker
import com.zoonk.api.models.GoalClarificationAnswer
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.SetupReplacement
import java.util.UUID

/** Main's `sendGoal`: reading the learner's words is one [attempt], counted from the tap and linked to the draft it saved. */
suspend fun OnboardingStore.sendAttempt(
    attempt: AnalyticsEvent.GoalTyped,
    analytics: EventTracker,
    goal: String,
    language: String,
    sourceIds: List<UUID>? = null,
    materialIntent: GoalUnderstandingInput.MaterialIntent? = null,
    replacement: SetupReplacement? = null,
    answering: GoalClarificationAnswer? = null,
    answersFrom: UUID? = null,
): WriteOutcome<PathOnboardingDraft> {
    analytics.track(attempt)
    return sendGoal(goal, language, sourceIds, materialIntent, replacement, answering, answersFrom).also { outcome ->
        if (outcome is WriteOutcome.Done) {
            analytics.track(
                AnalyticsEvent.OnboardingProgressed(
                    "attempt_linked",
                    onboardingId = outcome.value.id.toString(),
                    attemptId = attempt.attemptId,
                ),
            )
        }
    }
}
