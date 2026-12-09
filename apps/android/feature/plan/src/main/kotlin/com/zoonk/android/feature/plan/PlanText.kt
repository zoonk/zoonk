package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import com.zoonk.api.models.ShortExamFocus
import kotlinx.datetime.toJavaLocalDate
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
    phase: PlanPhase,
    byPlace: Boolean = false,
): String {
    val number = (phase.index + 1).toInt()
    return when {
        byPlace -> stringResource(R.string.plan_phase_number, number)
        phase.name.isNotEmpty() -> phase.name
        else -> phaseKindName(phase.kind, number)
    }
}

/**
 * Main's `usePhaseRowName`: a phase with a milestone is named by what the learner can do once it's done, on its band,
 * its row and its sheet alike, so a screen never shows a phase under two names.
 */
@Composable
fun phaseRowName(
    phase: PlanPhase,
    byPlace: Boolean = false,
): String = phase.milestone?.takeIf { it.isNotBlank() } ?: phaseName(phase, byPlace)

@Composable
fun phaseKindName(
    kind: PlanPhase.Kind,
    number: Int,
): String =
    when (kind) {
        PlanPhase.Kind.FOUNDATIONS -> stringResource(R.string.plan_phase_foundations)

        PlanPhase.Kind.GAPS -> stringResource(R.string.plan_phase_gaps)

        PlanPhase.Kind.PRACTICE -> stringResource(R.string.plan_phase_practice)

        PlanPhase.Kind.LEARN -> stringResource(R.string.plan_phase_number, number)

        // A path's phases are only these; the spec still lists the calendar's own kinds.
        else -> ""
    }

/** Core leaves the title empty for lessons being written in the goal's own course. */
@Composable
fun chapterTitle(chapter: PlanPhaseChaptersInner): String =
    when {
        chapter.skills.isNotEmpty() -> pluralStringResource(R.plurals.plan_skills_you_know, chapter.skills.size, chapter.skills.size)
        chapter.title.isNotEmpty() -> chapter.title
        else -> stringResource(R.string.plan_more_lessons)
    }

@Composable
fun chapterLine(chapter: PlanPhaseChaptersInner): String? =
    when {
        chapter.writing && chapter.far -> farTopicLine(chapter.lessonsTotal.toInt())
        chapter.writing -> stringResource(R.string.plan_lessons_on_the_way)
        chapter.testedOut && chapter.skills.isEmpty() -> stringResource(R.string.plan_skipped_known)
        chapter.deeper -> stringResource(R.string.plan_going_deeper)
        else -> null
    }

/** Main's far topic line: about how many lessons it holds. */
@Composable
fun farTopicLine(lessons: Int?): String? = lessons?.let { pluralStringResource(R.plurals.plan_far_lessons, it, it) }

@Composable
fun lessonsDoneSpoken(
    done: Long,
    total: Long,
): String = pluralStringResource(R.plurals.plan_lessons_done_of, total.toInt(), done.toInt(), total.toInt())
