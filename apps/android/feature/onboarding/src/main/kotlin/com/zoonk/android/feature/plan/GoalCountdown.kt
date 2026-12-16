package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R

/**
 * The days left to an exam's date, as the goal menu writes them in its last stretch: "~364 days left" for an
 * estimated date, "The day is here" on it (never on an estimated one), nothing once it has passed.
 */
@Composable
internal fun goalCountdown(
    days: Int?,
    estimated: Boolean,
): PlanDateWords? =
    when {
        days == null || days < 0 -> {
            null
        }

        days == 0 -> {
            val words = stringResource(if (estimated) R.string.exam_date_tag_day_not_set else R.string.plan_day_is_here)
            PlanDateWords(words, words)
        }

        estimated -> {
            PlanDateWords(
                pluralStringResource(R.plurals.plan_days_left_estimate, days, days),
                pluralStringResource(R.plurals.plan_days_left_estimate_spoken, days, days),
            )
        }

        else -> {
            pluralStringResource(R.plurals.plan_days_left, days, days).let { PlanDateWords(it, it) }
        }
    }
