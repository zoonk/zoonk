package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import java.time.LocalDate

/**
 * A day of the plan as written ("Nov 3") and as read aloud, which says "about" for an estimate. Words
 * in a date's place ("Won", "Day 3") aren't [date], so they keep the text face. [line] is how a part's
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

/** Main's `usePathStageName`: a stage by its number. */
@Composable
fun stageName(number: Long): String = stringResource(R.string.plan_stage_number, number)
