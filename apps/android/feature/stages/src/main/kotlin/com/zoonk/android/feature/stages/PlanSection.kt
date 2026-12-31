package com.zoonk.android.feature.stages

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.api.models.PlanSteering

enum class PlanSection { Language, Country, Date, Time, Days, Choices, Practice, Audience }

@Composable
internal fun activityName(activity: PlanSteering.SkippedActivities): String {
    return stringResource(
        when (activity) {
            PlanSteering.SkippedActivities.UNKNOWN_DEFAULT_OPEN_API -> return ""
            PlanSteering.SkippedActivities.VOCABULARY -> R.string.plan_activity_vocabulary
            PlanSteering.SkippedActivities.LISTENING -> R.string.plan_activity_listening
            PlanSteering.SkippedActivities.WRITING -> R.string.plan_activity_writing
            PlanSteering.SkippedActivities.SPEAKING -> R.string.plan_activity_speaking
        },
    )
}
