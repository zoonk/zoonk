package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.PlanTopReadouts
import com.zoonk.android.feature.plan.planReadoutStyle
import com.zoonk.android.feature.plan.studyDaysWords
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.Goal
import com.zoonk.api.models.Plan

/** Main's `RevealReadouts`: what the plan asks a day and when it ends, over its phases: the Plan's own top. */
@Composable
internal fun RevealReadouts(
    plan: Plan,
    goal: Goal,
    end: (@Composable () -> Unit)? = null,
) {
    PlanTopReadouts(plan, isExam = goal.kind == Goal.Kind.EXAM, end = end) { TimeReadout(plan) }
}

/** The time a day, big; a week that isn't the same every day says which days or the weekend's time under it. */
@Composable
private fun TimeReadout(plan: Plan) {
    val locale = currentLocale()
    val shape = plan.schedule.shape
    val weekend = shape.weekend
    val weekdayMinutes = plan.schedule.weekdayMinutes.map { it.toInt() }
    val time = formatMinutes(shape.weekdays.toInt(), locale)

    if (weekend == null && weekdayMinutes.all { it > 0 }) {
        Readout(stringResource(R.string.plan_time_per_day, time), style = planReadoutStyle())
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Readout(time, style = planReadoutStyle())
        Text(
            if (weekend == null) {
                studyDaysWords(weekdayMinutes, locale)
            } else {
                stringResource(R.string.onboarding_reveal_weekends, formatMinutes(weekend.toInt(), locale))
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}
