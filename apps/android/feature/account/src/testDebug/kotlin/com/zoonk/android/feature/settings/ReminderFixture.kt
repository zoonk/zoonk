package com.zoonk.android.feature.settings

import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.summary
import com.zoonk.android.feature.onboarding.planOf
import com.zoonk.android.feature.plan.PlanRead
import com.zoonk.api.models.StudyReminder
import com.zoonk.api.models.StudyReminderEmail
import com.zoonk.api.models.StudyReminderPush
import java.time.ZoneId
import java.util.UUID
import kotlin.time.Clock

internal val PLAN_GOAL: UUID = UUID.fromString("6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01")

/** An email reminder at 19:00, [on] or off, for an exam goal. */
internal fun AppContainer.reminderWithPlan(on: Boolean) {
    reminders.reminder.replace(
        StudyReminder(StudyReminderEmail("ana@zoonk.test", on), StudyReminderPush(false, null), false, "19:00", ZoneId.systemDefault().id),
    )
    val now = Clock.System.now()
    learnerSummary.summary.replace(
        summary(now.toEpochMilliseconds(), now.toEpochMilliseconds() + DAY_MILLIS).copy(activeGoalId = PLAN_GOAL),
    )
    plans.plan[PLAN_GOAL].replace(PlanRead(planOf().copy(goalId = PLAN_GOAL), now))
}

private const val DAY_MILLIS = 86_400_000L
