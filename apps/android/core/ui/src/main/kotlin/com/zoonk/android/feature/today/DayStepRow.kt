package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.R
import com.zoonk.android.feature.plan.optionalStudyLabel
import com.zoonk.android.feature.session.BlockMark
import com.zoonk.android.feature.session.DayStep
import com.zoonk.android.feature.session.DayView
import com.zoonk.android.feature.session.StepOpenFailed
import com.zoonk.android.feature.session.WritingRow
import com.zoonk.android.feature.session.alreadyFixed
import com.zoonk.android.feature.session.blockDetail
import com.zoonk.android.feature.session.blockSituation
import com.zoonk.android.feature.session.blockTitle
import com.zoonk.android.feature.session.remedialLine
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowSentence
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SubjectLabel
import com.zoonk.android.ui.components.isBlankWords
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.LessonGenerationStatus
import com.zoonk.api.models.StudyBlock

/**
 * Main's `BlockRow`: one line per block, its kind's mark, its title, its minutes and "⋯". The next block grows: its
 * title a size up, what a narrow goal's lesson settles in the learner's question under it, then its subject and its
 * test on a line of their own. Why a lesson is back and a saved draft are marks
 * beside the title, their words for TalkBack. A [locked] block (past the free lessons, or writing whose grade comes
 * back first) shows a lock in place of its minutes, and a finished one no minutes: they were the plan's estimate.
 */
@Composable
fun DayStepRow(
    day: DayView,
    step: DayStep,
    isNext: Boolean,
    examDocument: ExamDocument,
    modifier: Modifier = Modifier,
    onOpen: (() -> Unit)? = null,
    busy: Boolean = false,
    openFailed: Boolean = false,
    locked: Boolean = false,
    onTestOut: (() -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    divider: Boolean = true,
) {
    val finished = step.isFinished
    val locked = locked || step.writing == WritingRow.Tomorrow
    val connection = step.nextConnection?.takeIf { isNext && !finished }
    val line = if (isNext && !finished) nextLine(day, step, examDocument, onTestOut) else null
    val reason = remedialLine(step)
    val draft = step.writing == WritingRow.DraftSaved
    val state =
        listOfNotNull(
            stringResource(R.string.today_step_being_written).takeIf { step.isGettingReady && !finished },
            stringResource(R.string.today_step_draft_saved).takeIf { draft },
            reason,
            when {
                step.status == StudyBlock.Status.COMPLETED -> stringResource(R.string.today_step_done)
                step.status == StudyBlock.Status.SKIPPED -> stringResource(R.string.today_step_skipped)
                locked -> stringResource(R.string.today_step_locked)
                isNext -> stringResource(R.string.today_step_next)
                else -> null
            },
        ).joinToString(", ").ifEmpty { null }

    DayQueueRow(
        isNext = isNext,
        busy = busy,
        onClick = onOpen.takeUnless { locked },
        modifier = modifier,
        divider = divider,
        stateDescription = state,
        leading = {
            if (step.isGettingReady && !finished) {
                CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                BlockMark(step)
            }
        },
        trailing = trailing,
        headlineStyle = if (isNext) MaterialTheme.typography.titleLarge else MaterialTheme.typography.titleSmall,
        supporting = if (openFailed) ({ StepOpenFailed() }) else null,
        footer =
            if (!openFailed && (connection != null || line != null)) {
                {
                    connection?.let { ListRowSentence(it) }
                    line?.invoke()
                }
            } else {
                null
            },
        meta =
            if (finished && !step.extra) {
                null
            } else {
                {
                    if (step.extra) Eyebrow(stringResource(R.string.today_step_extra))
                    when {
                        finished -> {}

                        locked -> {
                            Icon(painterResource(R.drawable.ic_lock), contentDescription = null, Modifier.size(16.dp))
                        }

                        !step.alreadyFixed -> {
                            DayMinutes(step.estimatedMinutes)
                        }
                    }
                }
            },
    ) {
        RowTitle(blockTitle(step), blockSituation(step), isNext, muted = finished || locked, back = reason != null, draft = draft)
    }
}

/** The title, a unit call's situation beside it, and its marks inline, so they follow its last word when it wraps. */
@Composable
private fun RowTitle(
    title: String,
    situation: String?,
    isNext: Boolean,
    muted: Boolean,
    back: Boolean,
    draft: Boolean,
) {
    val marks = listOfNotNull(BACK_MARK.takeIf { back }, DRAFT_MARK.takeIf { draft })
    val tint = MaterialTheme.colorScheme.onSurfaceVariant
    val text =
        buildAnnotatedString {
            append(title)
            situation?.let {
                // The title's own weight, in its quiet ink: it says where, after who.
                withStyle(SpanStyle(color = tint, fontWeight = FontWeight.Normal)) { append("$FACT_SEPARATOR$it") }
            }
            marks.forEach {
                append(" ")
                appendInlineContent(it, " ")
            }
        }
    val inline =
        mapOf(
            BACK_MARK to R.drawable.ic_repeat,
            DRAFT_MARK to R.drawable.ic_description,
        ).mapValues { (_, icon) ->
            InlineTextContent(Placeholder(1.15.em, 1.em, PlaceholderVerticalAlign.TextCenter)) {
                Icon(painterResource(icon), contentDescription = null, Modifier.fillMaxSize(), tint = tint)
            }
        }

    Text(
        text = text,
        inlineContent = inline,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
        style = if (isNext) MaterialTheme.typography.titleLarge else LocalTextStyle.current,
        color = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
    )
}

private const val BACK_MARK = "back-again"
private const val DRAFT_MARK = "draft"

/** What the bar's Continue opens, for TalkBack: the block's title and whether its draft is saved. */
@Composable
fun stepDescription(step: DayStep): String =
    listOfNotNull(
        blockTitle(step),
        stringResource(R.string.today_step_draft_saved).takeIf { step.writing == WritingRow.DraftSaved },
    ).joinToString(", ")

/**
 * Main's `NextConnection`: a narrow goal's next lesson says what it settles in the learner's question before they start
 * it, since the lesson itself was written for everyone who needs that skill.
 */
private val DayStep.nextConnection: String?
    get() = goalConnection?.takeUnless { kind != StudyBlock.Kind.LEARN || reinforcement || isGettingReady || isBlankWords(it) }

/** Main's `showSubject`: a row names its subject only on a day that mixes subjects. */
private val DayView.mixesSubjects: Boolean
    get() = steps.mapNotNull { it.subject ?: it.subjectExtra?.value }.distinct().size > 1

/** Main's `NextLine`: the next block's subject where the day mixes them, why its writing waits, and its test. */
@OptIn(ExperimentalLayoutApi::class)
private fun nextLine(
    day: DayView,
    step: DayStep,
    examDocument: ExamDocument,
    onTestOut: (() -> Unit)?,
): (@Composable () -> Unit)? {
    val extra = step.subjectExtra
    val subject = step.subject.takeIf { day.mixesSubjects || extra != null }
    val refuses = step.writing == WritingRow.Tomorrow
    if (subject == null && extra == null && !refuses && onTestOut == null) return null

    return {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            val name = if (extra != null) optionalStudyLabel(extra == StudyBlock.SubjectExtra.NOTICE, examDocument) else subject
            name?.let { SubjectLabel(it) }
            if (refuses) blockDetail(step)?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
            if (onTestOut != null) {
                // Main's `ms-auto`: the test ends the line, or the next one when it wraps, whole.
                Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
                    OutlinedButton(
                        onClick = onTestOut,
                        modifier = Modifier.width(IntrinsicSize.Max),
                        size = ButtonSize.Small,
                        leadingIcon = { Icon(painterResource(R.drawable.ic_fast_forward), contentDescription = null) },
                        colors =
                            ButtonDefaults.outlinedButtonColors(
                                containerColor = MaterialTheme.colorScheme.background,
                                contentColor = MaterialTheme.colorScheme.onSurface,
                            ),
                    ) { Text(stringResource(R.string.today_take_the_test)) }
                }
            }
        }
    }
}

/**
 * A row of the day on main's `ListRow`: the next block on `muted`, the others over a hairline,
 * except right above the next block.
 */
@Composable
fun DayQueueRow(
    onClick: (() -> Unit)?,
    modifier: Modifier,
    leading: @Composable () -> Unit,
    isNext: Boolean = false,
    busy: Boolean = false,
    waiting: Boolean = false,
    divider: Boolean = true,
    stateDescription: String? = null,
    supporting: (@Composable () -> Unit)? = null,
    footer: (@Composable () -> Unit)? = null,
    headlineStyle: TextStyle = MaterialTheme.typography.titleSmall,
    meta: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    headline: @Composable () -> Unit,
) {
    Column(modifier) {
        ListRow(
            headline = headline,
            onClick = onClick,
            enabled = !waiting,
            focusableWhenDisabled = waiting,
            busy = busy,
            highlighted = isNext,
            stateDescription = stateDescription,
            leading = leading,
            supporting = supporting,
            footer = footer,
            headlineStyle = headlineStyle,
            meta = meta,
            trailing = trailing,
            chevron = false,
        )
        if (!isNext && divider) HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))
    }
}

@Composable
fun DayMinutes(minutes: Long) {
    DayMinutes(minutes.toDouble())
}

@Composable
fun DayMinutes(minutes: Double) {
    Text(
        text = formatMinutes(minutes, currentLocale()),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.zoonkType.data,
    )
}

/**
 * Only a lesson the day's read says is being written claims to be: one nobody has started is
 * written when the learner opens it, and one whose writing stopped reads as failed.
 */
val DayStep.isBeingWritten: Boolean
    get() = kind == StudyBlock.Kind.LEARN && lesson?.status == LessonGenerationStatus.GENERATING

val DayStep.isGettingReady: Boolean
    get() = preparing || isBeingWritten
