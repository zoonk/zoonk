package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType
import java.util.UUID

@Immutable
data class ListedLesson(
    val id: UUID,
    val title: String,
    val minutes: Int,
    val done: Boolean,
    val next: Boolean,
    val plan: LessonPlan = LessonPlan.Planned,
    /** On a goal that asks one narrow question: what this lesson's skill settles in it, under its title. */
    val goalConnection: String? = null,
)

/** Where the learner's plan has a lesson: [NotPlanned] is one the plan leaves out, which the learner can still study. */
enum class LessonPlan { Planned, NotPlanned }

/** Main's `getPlanLessons`: the lessons the plan counts, which the list's "done of total" and the meter describe; all of them when it counts none. */
fun List<ListedLesson>.planLessons(): List<ListedLesson> = filter { it.plan != LessonPlan.NotPlanned }.ifEmpty { this }

/**
 * Main's `LessonList`: the plan's lessons, then the ones it leaves out folded under them. The rows' marks say how far
 * the learner is, so the list names itself only when it isn't every lesson of the chapter. The next lesson is marked
 * only when [upNext]: its chapter is the plan's current one. Rows reach the list's edges and inset their own content,
 * so place it without the page's side padding.
 */
@Composable
fun LessonList(
    lessons: List<ListedLesson>,
    upNext: Boolean,
    onOpen: (UUID) -> Unit,
    modifier: Modifier = Modifier,
    /** Rows that follow a lesson on the plan's path, such as the practice that closes its block. */
    after: (UUID) -> List<@Composable () -> Unit> = { emptyList() },
) {
    val shown = lessons.planLessons()
    val left = lessons.filter { it !in shown }
    val title =
        when {
            lessons.none { it.plan == LessonPlan.NotPlanned } -> null
            lessons.any { it.plan != LessonPlan.NotPlanned } -> R.string.lessons_in_your_plan
            else -> R.string.plan_not_in_your_plan
        }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        title?.let { SectionHeader(stringResource(it), modifier = Modifier.padding(horizontal = LIST_ITEM_INSET)) }
        Column {
            LessonRows(shown, upNext, onOpen, after = after)
            if (left.isNotEmpty()) LeftOutLessons(left, onOpen)
        }
    }
}

@Composable
private fun LessonRows(
    lessons: List<ListedLesson>,
    upNext: Boolean,
    onOpen: (UUID) -> Unit,
    indent: Dp = 0.dp,
    after: (UUID) -> List<@Composable () -> Unit> = { emptyList() },
) {
    lessons.forEachIndexed { index, lesson ->
        val previousNext = index > 0 && lessons[index - 1].next && after(lessons[index - 1].id).isEmpty()
        if (index > 0 && !(upNext && (lesson.next || previousNext))) ListDivider(Modifier.padding(start = indent))
        LessonRow(lesson, isNext = upNext && lesson.next, indent = indent, onOpen = { onOpen(lesson.id) })
        after(lesson.id).forEach { row ->
            ListDivider(Modifier.padding(start = indent), besideHighlight = upNext && lesson.next)
            row()
        }
    }
}

/** Main's `LeftOutLessons`: the lessons the plan leaves out, folded under one row, open once the learner finished one. */
@Composable
private fun LeftOutLessons(
    lessons: List<ListedLesson>,
    onOpen: (UUID) -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(lessons.any { it.done }) }

    ListRow(
        headline = { Text(stringResource(R.string.plan_not_in_your_plan)) },
        onClick = { open = !open },
        expanded = open,
        leading = { KindMark(LearnKind.Lesson) },
        meta = { Text(formatNumber(lessons.size.toDouble(), currentLocale())) },
    )
    if (open) {
        Column(Modifier.padding(bottom = 8.dp)) {
            LessonRows(lessons, upNext = false, onOpen = onOpen, indent = listRowWordsStart() - LIST_ITEM_INSET)
        }
    }
}

@Composable
private fun LessonRow(
    lesson: ListedLesson,
    isNext: Boolean,
    indent: Dp,
    onOpen: () -> Unit,
) {
    val (status, label) =
        when {
            lesson.done -> MarkStatus.Done to stringResource(R.string.lessons_done)
            isNext -> MarkStatus.Next to stringResource(R.string.lessons_up_next)
            else -> MarkStatus.Todo to stringResource(R.string.lessons_coming_up)
        }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    ListRow(
        headline = { Text(lesson.title, color = if (lesson.done) muted else Color.Unspecified) },
        onClick = onOpen,
        highlighted = isNext,
        indent = indent,
        leading = { StatusMark(status, contentDescription = label) },
        supporting = listRowDescription(lesson.goalConnection),
    )
}

fun List<ListedLesson>.everyLessonDone(): Boolean = planLessons().let { counted -> counted.isNotEmpty() && counted.all { it.done } }

/**
 * Main's `LessonsMeter`: a chapter's or a unit's lessons as a part each, the [place] it holds on the left with its
 * [chip], and its minutes on the right. Once every lesson is done the place turns to a check.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LessonsMeter(
    lessons: List<ListedLesson>,
    place: String?,
    modifier: Modifier = Modifier,
    chip: (@Composable () -> Unit)? = null,
) {
    val locale = currentLocale()
    val counted = lessons.planLessons()
    val minutes = counted.sumOf { it.minutes }
    val done = counted.count { it.done }
    val finished = lessons.everyLessonDone()
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val style = MaterialTheme.zoonkType.data
    val doneWord = stringResource(R.string.lessons_done)

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        LessonProgress(
            counted,
            contentDescription = pluralStringResource(R.plurals.plan_lessons_done_of, counted.size, done, counted.size),
        )
        Row(
            Modifier.heightIn(min = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            FlowRow(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                if (place != null || finished) {
                    Row(
                        Modifier.semantics(mergeDescendants = true) { if (finished) stateDescription = doneWord },
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (finished) DoneMark()
                        place?.let { Text(it, color = if (finished) MaterialTheme.colorScheme.tertiary else muted, style = style) }
                    }
                }
                chip?.invoke()
            }
            if (minutes > 0) Text(formatMinutes(minutes, locale), color = muted, style = style)
        }
    }
}

/** One part per lesson: done ones filled, the next one ringed as the learner's place, the rest ahead. */
@Composable
fun LessonProgress(
    lessons: List<ListedLesson>,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
) {
    val ahead = studyTrackColor()
    val done = MaterialTheme.colorScheme.tertiary
    MeterParts(
        lessons.map {
            MeterPart(
                when {
                    it.done -> MeterPart.Fill.Solid(done)
                    it.next -> MeterPart.Fill.Place()
                    else -> MeterPart.Fill.Solid(ahead)
                },
            )
        },
        modifier,
        contentDescription = contentDescription,
    )
}
