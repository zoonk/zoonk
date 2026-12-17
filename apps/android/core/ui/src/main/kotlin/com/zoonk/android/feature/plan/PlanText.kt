package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.PathPhase
import java.time.LocalDate

/**
 * A day of the plan as written ("Nov 3") and as read aloud, which says "about" for an estimate. Words
 * in a date's place ("Won", "Day 3") aren't [date], so they keep the text face. [line] is how a phase's
 * end reads under the roadmap's bar, where nothing else says it's the end: "Ends ~Jan".
 */
data class PlanDateWords(
    val text: String,
    val spoken: String,
    val date: Boolean = false,
    val line: String = text,
)

@Composable
fun planDate(
    date: LocalDate,
    today: LocalDate,
    estimate: Boolean = false,
    month: Boolean = false,
    year: Boolean = false,
): PlanDateWords {
    val formatted = formatPlanDate(date, today, currentLocale(), month, year = year)
    val spoken =
        when {
            !estimate -> formatted
            year -> stringResource(R.string.plan_year_estimate_spoken, formatted)
            month -> stringResource(R.string.plan_month_estimate_spoken, formatted)
            else -> stringResource(R.string.plan_date_estimate_spoken, formatted)
        }
    return PlanDateWords(formatted, spoken, date = true)
}

/** Main's `NearPlanDate`: a day the plan holds soon, "Today" and "Tomorrow" in words, its date after that. */
@Composable
fun nearPlanDate(
    date: LocalDate,
    today: LocalDate,
): PlanDateWords =
    when {
        date <= today -> stringResource(R.string.plan_today).let { PlanDateWords(it, it) }
        date == today.plusDays(1) -> stringResource(R.string.session_summary_tomorrow).let { PlanDateWords(it, it) }
        else -> planDate(date, today)
    }

/** Main's `usePhaseName`: exam phases have no name, so they're named by kind. */
@Composable
fun phaseName(
    phase: PathPhase,
    byPlace: Boolean = false,
): String {
    val number = (phase.index + 1).toInt()
    return when {
        byPlace -> stringResource(R.string.plan_phase_number, number)
        !phase.name.isNullOrEmpty() -> phase.name.orEmpty()
        else -> phaseKindName(phase.kind, number)
    }
}

/**
 * Main's `usePhaseRowName`: a phase with a milestone is named by what the learner can do once it's done, on its band,
 * its row and its sheet alike, so a screen never shows a phase under two names.
 */
@Composable
fun phaseRowName(
    phase: PathPhase,
    byPlace: Boolean = false,
): String = phase.milestone?.takeIf { it.isNotBlank() } ?: phaseName(phase, byPlace)

@Composable
fun phaseKindName(
    kind: PathPhase.Kind,
    number: Int,
): String =
    when (kind) {
        PathPhase.Kind.FOUNDATIONS -> stringResource(R.string.plan_phase_foundations)

        PathPhase.Kind.GAPS -> stringResource(R.string.plan_phase_gaps)

        PathPhase.Kind.PRACTICE -> stringResource(R.string.plan_phase_practice)

        PathPhase.Kind.LEARN -> stringResource(R.string.plan_phase_number, number)

        // A path's phases are only these; the spec still lists the calendar's own kinds.
        else -> ""
    }
