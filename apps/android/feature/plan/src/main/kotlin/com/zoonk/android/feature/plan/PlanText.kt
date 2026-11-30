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
    return if (estimate) {
        PlanDateWords(
            stringResource(R.string.plan_date_estimate, formatted),
            stringResource(R.string.plan_date_estimate_spoken, formatted),
            date = true,
        )
    } else {
        PlanDateWords(formatted, formatted, date = true)
    }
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
    mocksRequirePlus: Boolean,
    byPlace: Boolean = false,
): String {
    val number = (phase.index + 1).toInt()
    val short = phase.short
    return when {
        byPlace -> stringResource(R.string.plan_phase_number, number)
        phase.name.isNotEmpty() -> phase.name
        short != null -> shortFocusName(short.focus, mocksRequirePlus)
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
    mocksRequirePlus: Boolean,
    byPlace: Boolean = false,
): String = phase.milestone?.takeIf { it.isNotBlank() } ?: phaseName(phase, mocksRequirePlus, byPlace)

@Composable
fun phaseKindName(
    kind: PlanPhase.Kind,
    number: Int,
): String =
    when (kind) {
        PlanPhase.Kind.UNKNOWN_DEFAULT_OPEN_API -> ""
        PlanPhase.Kind.FOUNDATIONS -> stringResource(R.string.plan_phase_foundations)
        PlanPhase.Kind.GAPS -> stringResource(R.string.plan_phase_gaps)
        PlanPhase.Kind.PRACTICE -> stringResource(R.string.plan_phase_practice)
        PlanPhase.Kind.FINAL_STRETCH -> stringResource(R.string.plan_phase_final_stretch)
        PlanPhase.Kind.AFTER_EXAM -> stringResource(R.string.plan_phase_after_exam)
        PlanPhase.Kind.LEARN -> stringResource(R.string.plan_phase_number, number)
    }

@Composable
fun shortFocusName(
    focus: ShortExamFocus,
    mocksRequirePlus: Boolean,
): String =
    when (focus) {
        ShortExamFocus.UNKNOWN_DEFAULT_OPEN_API -> {
            ""
        }

        ShortExamFocus.MAP_AND_GAPS -> {
            stringResource(R.string.plan_short_map_and_gaps)
        }

        ShortExamFocus.PRACTICE -> {
            stringResource(R.string.plan_phase_practice)
        }

        ShortExamFocus.MOCK_AND_PRACTICE -> {
            stringResource(if (mocksRequirePlus) R.string.plan_short_full_review_and_practice else R.string.plan_short_mock_and_practice)
        }

        ShortExamFocus.MOCK_AND_REVIEW -> {
            stringResource(if (mocksRequirePlus) R.string.plan_short_full_review else R.string.plan_short_mock)
        }

        ShortExamFocus.LIGHT_REVIEW -> {
            stringResource(R.string.plan_short_light_review)
        }
    }

@Composable
fun shortDays(
    plan: Plan,
    phase: PlanPhase,
): String? {
    val short = phase.short ?: return null
    val days = plan.shortPlan?.days?.toInt() ?: return null
    return shortDayRange(days, short.firstDay.toInt(), short.lastDay.toInt())
}

@Composable
fun shortDayRange(
    days: Int,
    first: Int,
    last: Int = first,
): String =
    if (first == last) {
        stringResource(R.string.plan_short_day, first, days)
    } else {
        stringResource(R.string.plan_short_days, first, last, days)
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
        chapter.writing && chapter.far -> farTopicLine(chapter.plannedLessons?.toInt(), chapter.nextDate?.toJavaLocalDate())
        chapter.writing -> stringResource(R.string.plan_lessons_on_the_way)
        chapter.testedOut && chapter.skills.isEmpty() -> stringResource(R.string.plan_skipped_known)
        chapter.deeper -> stringResource(R.string.plan_going_deeper)
        else -> null
    }

/** Main's `useFarTopicLine`: how many lessons, and when they start (the day this month, else the month). */
@Composable
fun farTopicLine(
    lessons: Int?,
    nextDate: LocalDate?,
    today: LocalDate = LocalDate.now(),
): String? {
    val month = nextDate != null && (isInAnotherYear(nextDate, today) || nextDate.month != today.month)
    val start =
        nextDate?.let {
            val locale = currentLocale()
            when {
                !month -> formatDay(it, "MMMd", locale)
                isInAnotherYear(it, today) -> formatDay(it, "yMMMM", locale)
                else -> formatDay(it, "MMMM", locale)
            }
        }
    if (lessons == null) return start?.let { stringResource(if (month) R.string.plan_far_from_month else R.string.plan_far_from, it) }
    val count = pluralStringResource(R.plurals.plan_far_lessons, lessons, lessons)
    return start?.let { stringResource(if (month) R.string.plan_far_count_from_month else R.string.plan_far_count_from, count, it) }
        ?: count
}

@Composable
fun lessonsDoneSpoken(
    done: Long,
    total: Long,
): String = pluralStringResource(R.plurals.plan_lessons_done_of, total.toInt(), done.toInt(), total.toInt())

/** A date standing alone as a value takes the data face; inside words ("Next Dec 13") it takes theirs, so a phrase keeps one face. */
internal fun dateValue(date: String): AnnotatedString = withData(date, date)

/** Main's values: the dates and times in [text] ([data]) in mono, the words around them in the text face. */
internal fun withData(
    text: String,
    vararg data: String,
): AnnotatedString =
    buildAnnotatedString {
        append(text)
        data.filter { it.isNotEmpty() }.forEach { piece ->
            var at = text.indexOf(piece)
            while (at >= 0) {
                addStyle(SpanStyle(fontFamily = GeistMono), at, at + piece.length)
                at = text.indexOf(piece, at + piece.length)
            }
        }
    }
