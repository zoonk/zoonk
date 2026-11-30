package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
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
)

/**
 * Where the learner's plan has a lesson: [Planned] and [SetAside] count in it, a set-aside one without a day, so Today
 * won't bring it; [NotPlanned] is one the plan leaves out, which the learner can still study.
 */
enum class LessonPlan { Planned, SetAside, NotPlanned }

/** Main's `getPlanLessons`: the lessons the plan counts, which the page's counts, time and meter describe; all of them when it counts none. */
fun <T> planLessons(
    lessons: List<T>,
    plan: (T) -> LessonPlan,
): List<T> = lessons.filter { plan(it) != LessonPlan.NotPlanned }.ifEmpty { lessons }

fun List<ListedLesson>.planLessons(): List<ListedLesson> = planLessons(this) { it.plan }

/**
 * Main's `LessonList`: the plan's lessons, then the ones it leaves out folded under them, each keeping its number in
 * the chapter. The next lesson is marked only when [upNext]: its chapter is the plan's current one. Rows reach the
 * list's edges and inset their own content, so place it without the page's side padding.
 */
@Composable
fun LessonList(
    lessons: List<ListedLesson>,
    upNext: Boolean,
    onOpen: (UUID) -> Unit,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val shown = lessons.planLessons()
    val numbered = lessons.mapIndexed { index, lesson -> index + 1 to lesson }
    val listed = numbered.filter { (_, lesson) -> lesson in shown }
    val left = numbered.filter { (_, lesson) -> lesson !in shown }
    val title =
        when {
            lessons.none { it.plan == LessonPlan.NotPlanned } -> R.string.lessons_title
            lessons.any { it.plan != LessonPlan.NotPlanned } -> R.string.lessons_in_your_plan
            else -> R.string.plan_not_in_your_plan
        }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(
            stringResource(title),
            modifier = Modifier.padding(horizontal = LIST_ITEM_INSET),
            detail =
                stringResource(
                    R.string.lessons_done_count,
                    formatNumber(shown.count { it.done }.toDouble(), locale),
                    formatNumber(shown.size.toDouble(), locale),
                ),
        )
        Column {
            LessonRows(listed, upNext, onOpen)
            if (left.isNotEmpty()) {
                ListDivider()
                LeftOutLessons(left, onOpen)
            }
        }
    }
}

@Composable
private fun LessonRows(
    lessons: List<Pair<Int, ListedLesson>>,
    upNext: Boolean,
    onOpen: (UUID) -> Unit,
    indent: Dp = 0.dp,
) {
    val numberWidth = numberWidth(lessons.maxOfOrNull { it.first } ?: 0)
    lessons.forEachIndexed { index, (position, lesson) ->
        if (index > 0 && !(upNext && (lesson.next || lessons[index - 1].second.next))) ListDivider(Modifier.padding(start = indent))
        LessonRow(lesson, position, numberWidth, isNext = upNext && lesson.next, indent = indent, onOpen = { onOpen(lesson.id) })
    }
}

/** How wide the list's widest number is, so every title starts on one edge once a list reaches 10. */
@Composable
private fun numberWidth(highest: Int): Dp {
    val label = stringResource(R.string.lessons_position, formatNumber(highest.toDouble(), currentLocale()))
    val style = MaterialTheme.zoonkType.data
    val measurer = rememberTextMeasurer()
    val width = remember(label, style, measurer) { measurer.measure(label, style, maxLines = 1).size.width }
    return with(LocalDensity.current) { width.toDp() }
}

/** Main's `LeftOutLessons`: the lessons the plan leaves out, folded under one row, open once the learner finished one. */
@Composable
private fun LeftOutLessons(
    lessons: List<Pair<Int, ListedLesson>>,
    onOpen: (UUID) -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(lessons.any { (_, lesson) -> lesson.done }) }

    ListRow(
        headline = { Text(stringResource(R.string.plan_not_in_your_plan)) },
        onClick = { open = !open },
        expanded = open,
        leading = { MarkIcon(R.drawable.ic_playlist_add) },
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
    position: Int,
    numberWidth: Dp,
    isNext: Boolean,
    indent: Dp,
    onOpen: () -> Unit,
) {
    val locale = currentLocale()
    val (status, label) =
        when {
            lesson.done -> MarkStatus.Done to stringResource(R.string.lessons_done)
            isNext -> MarkStatus.Next to stringResource(R.string.lessons_up_next)
            else -> MarkStatus.Todo to stringResource(R.string.lessons_coming_up)
        }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    ListRow(
        headline = {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    stringResource(R.string.lessons_position, formatNumber(position.toDouble(), locale)),
                    Modifier.alignByBaseline().widthIn(min = numberWidth),
                    color = muted,
                    textAlign = TextAlign.End,
                    style = MaterialTheme.zoonkType.data,
                )
                Text(lesson.title, Modifier.alignByBaseline(), color = if (lesson.done) muted else Color.Unspecified)
            }
        },
        onClick = onOpen,
        highlighted = isNext,
        indent = indent,
        leading = { StatusMark(status, contentDescription = label) },
        meta =
            when {
                lesson.plan == LessonPlan.SetAside && !lesson.done -> {
                    { Text(stringResource(R.string.lessons_not_scheduled)) }
                }

                lesson.minutes > 0 -> {
                    { Text(formatMinutes(lesson.minutes, locale)) }
                }

                else -> {
                    null
                }
            },
    )
}

@Composable
fun LessonProgress(
    lessons: List<ListedLesson>,
    modifier: Modifier = Modifier,
) {
    val done = MaterialTheme.colorScheme.tertiary
    MeterParts(lessons.map { MeterPart(if (it.done) MeterPart.Fill.Solid(done) else MeterPart.Fill.Track) }, modifier)
}
