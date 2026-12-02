package com.zoonk.android.feature.questions

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LessonSummaryIdeas
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.glyphInk
import com.zoonk.android.ui.components.isWideLayout
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.zoonk

/** What a drill asks of the learner, in one line; null when it plays like any question. */
@Composable
fun drillLine(drill: Drill): String? =
    when (drill.kind) {
        Drill.Kind.Reteach, Drill.Kind.ReadCarefully, Drill.Kind.Retry -> {
            null
        }

        Drill.Kind.SpotTheTrap -> {
            stringResource(R.string.questions_drill_spot_the_trap)
        }

        Drill.Kind.NoGuessing -> {
            stringResource(R.string.questions_drill_no_guessing)
        }
    }

/**
 * A content gap's idea on a screen of its own before its questions (main's `DrillIdeas`): how many it brings back, the
 * lesson's title, then the idea in large text, a list when the lesson has several. The host pins [DrillLessonLink] and
 * [DrillStartButton] in its action bar.
 */
@Composable
fun DrillIdeas(
    drill: Drill,
    count: Int,
    modifier: Modifier = Modifier,
) {
    val lesson = drill.lesson ?: return
    val idea = lesson.ideas.singleOrNull()

    Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        if (count > 0) RedoCount(count)
        Text(text = lesson.title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge)
        if (idea != null) {
            RichInlineText(text = idea, style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Normal))
        } else {
            LessonSummaryIdeas(lesson.ideas)
        }
    }
}

/** The questions an idea brings back: one ✕ each while they fit on a line, and their count. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RedoCount(count: Int) {
    val amount = formatNumber(count.toDouble(), currentLocale())
    val colors = MaterialTheme.colorScheme

    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        if (count <= MOST_MARKS) {
            Row(Modifier.clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                repeat(count) {
                    Box(
                        Modifier
                            .size(MARK_SIZE)
                            .background(colors.errorContainer, MARK_SHAPE)
                            .border(1.dp, MaterialTheme.zoonk.destructive.copy(alpha = MARK_RING_ALPHA), MARK_SHAPE),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(painterResource(R.drawable.ic_close), contentDescription = null, Modifier.size(16.dp), tint = colors.error)
                    }
                }
            }
        }
        Readout(pluralStringResource(R.plurals.questions_drill_redo, count, amount), strong = amount)
    }
}

/** In the bar beside [DrillStartButton] (main's `DrillLessonLink`): the lesson a content gap's idea comes from. */
@Composable
fun DrillLessonLink(
    drill: Drill,
    onOpenLesson: (lessonId: String) -> Unit,
) {
    val lesson = drill.lesson.takeIf { drill.kind == Drill.Kind.Reteach } ?: return
    OutlinedButton(onClick = { onOpenLesson(lesson.id) }, leadingIcon = { ButtonIcon(R.drawable.ic_menu_book) }) {
        Text(stringResource(R.string.questions_drill_open_lesson), maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun DrillStartButton(
    onStart: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Button(onClick = onStart, modifier = modifier) { Text(stringResource(R.string.questions_drill_start)) }
}

/** A drill's line over its question (main's `DrillNote`): what it asks until it's answered, or the lesson behind a content gap. */
@Composable
fun DrillNote(
    drill: Drill,
    onOpenLesson: ((lessonId: String) -> Unit)?,
    modifier: Modifier = Modifier,
    answered: Boolean = false,
) {
    val lesson = drill.lesson.takeIf { drill.kind == Drill.Kind.Reteach }
    if (lesson != null && onOpenLesson != null) {
        LessonLink(lesson, onOpenLesson, modifier)
        return
    }
    val line = (if (answered) null else drillLine(drill)) ?: return

    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        NoteIcon(drill.kind.icon)
        Text(
            text = line,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.Medium,
        )
    }
}

/** Whether [DrillAnswerNotes] has anything to say: praise for a no-guessing drill's "I'm not sure", or the answer's trap. */
fun hasDrillAnswerNotes(
    drill: Drill?,
    notSure: Boolean,
    trap: String?,
): Boolean = (notSure && drill?.kind == Drill.Kind.NoGuessing) || trap != null

/** What a drill says once answered: a good "not sure", the trap it hid. */
@Composable
fun DrillAnswerNotes(
    drill: Drill?,
    notSure: Boolean,
    trap: String?,
) {
    if (notSure && drill?.kind == Drill.Kind.NoGuessing) {
        NoteRow(R.drawable.ic_back_hand) {
            Text(stringResource(R.string.questions_drill_not_sure_praise), style = MaterialTheme.typography.bodyMedium)
        }
    }

    if (trap != null) {
        val label = stringResource(R.string.questions_drill_trap)
        NoteRow(R.drawable.ic_warning) {
            RichInlineText(
                text = "**$label** $trap",
                style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
            )
        }
    }
}

/**
 * A no-guessing drill's "I'm not sure", or "I don't know yet" elsewhere (main's `QuestionDontKnow`): words alone, with a
 * phone's tighter sides, so it's the quieter of a question's two answers and the main action beside it keeps the larger
 * part of the bar's row. [label] replaces the words where the question has its own.
 */
@Composable
fun NotSureButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    busy: Boolean = false,
    focusableWhenDisabled: Boolean = false,
    dontKnowYet: Boolean = false,
    label: String = stringResource(if (dontKnowYet) R.string.questions_dont_know_yet else R.string.questions_drill_not_sure),
    /** Every label it can change to, so it keeps the widest one's width and the main action beside it never moves. */
    labels: List<String> = emptyList(),
) {
    OutlinedButton(
        busy = busy,
        onClick = onClick,
        modifier = modifier,
        enabled = enabled,
        focusableWhenDisabled = focusableWhenDisabled,
        contentPadding = PaddingValues(horizontal = if (isWideLayout()) 16.dp else 12.dp, vertical = 8.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            labels.forEach { Text(it, Modifier.reservesRoom()) }
            Text(label)
        }
    }
}

@Composable
private fun LessonLink(
    lesson: Drill.Lesson,
    onOpenLesson: (lessonId: String) -> Unit,
    modifier: Modifier = Modifier,
) {
    OutlinedButton(onClick = { onOpenLesson(lesson.id) }, modifier = modifier) {
        Text(stringResource(R.string.questions_drill_open_lesson))
    }
}

/** A quiet line with its symbol beside it, as main's `Callout`. */
@Composable
fun NoteRow(
    @DrawableRes icon: Int,
    text: @Composable () -> Unit,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        NoteIcon(icon)
        text()
    }
}

@Composable
private fun NoteIcon(
    @DrawableRes icon: Int,
) {
    val size = MaterialTheme.typography.bodyMedium.lineHeightDp()
    Icon(
        painterResource(icon),
        contentDescription = null,
        modifier = Modifier.glyphInk(icon).size(size),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

private const val MOST_MARKS = 5
private val MARK_SIZE = 44.dp
private val MARK_SHAPE = RoundedCornerShape(12.dp)
private const val MARK_RING_ALPHA = 0.4f

@get:DrawableRes
private val Drill.Kind.icon: Int
    get() =
        when (this) {
            Drill.Kind.NoGuessing -> R.drawable.ic_back_hand
            Drill.Kind.ReadCarefully -> R.drawable.ic_visibility
            Drill.Kind.Reteach -> R.drawable.ic_lightbulb
            Drill.Kind.Retry -> R.drawable.ic_replay
            Drill.Kind.SpotTheTrap -> R.drawable.ic_warning
        }
