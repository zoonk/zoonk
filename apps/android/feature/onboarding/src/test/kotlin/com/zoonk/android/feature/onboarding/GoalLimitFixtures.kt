package com.zoonk.android.feature.onboarding

import com.zoonk.android.feature.stages.learnerSummary
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.LearnerSummaryGoal
import java.util.UUID

/** At the goals-at-once limit: three goals studied at once. */
internal val AT_THE_LIMIT: AllowanceResponse =
    ApiJson.decodeFromString(
        """
        {"tier":"free","activeGoals":{"limit":3,"used":3},
         "coveredBy":null,"examPrep":{"includesMockExams":false},"generatedLessons":null,"unfinishedLesson":null,
         "resets":{"day":"2026-10-29T00:00:00Z"},
         "items":[{"kind":"goal","dailyLimit":null,"rollingLimit":3,"totalLimit":null,"usedToday":0,"usedLast30Days":1,
           "usedTotal":1,"fairUseDailyLimit":null,"remaining":null,"availableAt":null}]}
        """.trimIndent(),
    )

internal fun activeGoals(): List<LearnerSummaryGoal> {
    val goal = learnerSummary().goals.single()
    return listOf(
        goal,
        goal.copy(
            id = UUID.fromString("5b2d7e14-8c3a-4f6b-9d0e-1a2b3c4d5e6f"),
            isActive = false,
            title = "Spanish",
            displayName = "Spanish",
            kind = LearnerSummaryGoal.Kind.LANGUAGE,
            targetLanguage = "es",
        ),
        goal.copy(
            id = UUID.fromString("6c3e8f25-9d4b-4a7c-8e1f-2b3c4d5e6f70"),
            isActive = false,
            title = "SAT Math",
            displayName = "SAT Math",
            kind = LearnerSummaryGoal.Kind.EXAM,
        ),
    )
}
