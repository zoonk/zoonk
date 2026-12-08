package com.zoonk.android.feature.settings

import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.summary
import com.zoonk.android.feature.onboarding.DAILY_TIMES
import com.zoonk.android.feature.plan.PlanRead
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Plan
import com.zoonk.api.models.StudyReminder
import com.zoonk.api.models.StudyReminderEmail
import com.zoonk.api.models.StudyReminderPush
import java.time.ZoneId
import java.util.UUID
import kotlin.time.Clock

internal val PLAN_GOAL: UUID = UUID.fromString("6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01")

/** An email reminder at 19:00, [on] or off, for a goal whose plan studies Monday to Friday. */
internal fun AppContainer.reminderWithPlan(on: Boolean) {
    reminders.reminder.replace(
        StudyReminder(StudyReminderEmail("ana@zoonk.test", on), StudyReminderPush(false, null), false, "19:00", ZoneId.systemDefault().id),
    )
    val now = Clock.System.now()
    learnerSummary.summary.replace(
        summary(now.toEpochMilliseconds(), now.toEpochMilliseconds() + DAY_MILLIS).copy(activeGoalId = PLAN_GOAL),
    )
    plans.plan[PLAN_GOAL].replace(PlanRead(ApiJson.decodeFromString<Plan>(PLAN), now))
}

private const val DAY_MILLIS = 86_400_000L

private val PLAN =
    """
    {"access":{"mocksRequirePlus":false},"areas":[],"changes":[],
     "estimate":{"remainingHours":10,"totalHours":12},"examChoices":[],"examDocument":"guide",
     "fundedMocks":[],"goalId":"$PLAN_GOAL","phases":[],"planId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a02","ready":true,
     "schedule":{"dailyMinutes":20,"dailyTimes":$DAILY_TIMES,"fullCourse":false,"lightWeeks":[],"studyDays":5,
      "targetDateEarlierNotice":false,"targetDateEstimated":false,"targetDateNamedMonth":false,"shape":{"canDiffer":false,"weekdayDays":[1,2,3,4,5],"weekdays":20,"weekend":null,"weekendDays":[]},"weekdayMinutes":[0,20,20,20,20,20,0]},
     "steering":{"difficultyBias":"standard","lessonsStudied":0,"practiceBias":"balanced","skippedActivities":[]},
     "tools":[],"languageAim":null,"week":{"days":[],"endDate":"2026-11-01","startDate":"2026-10-26"},
     "weekTime":{"studiedMinutes":0,"targetMinutes":100}}
    """.trimIndent()
