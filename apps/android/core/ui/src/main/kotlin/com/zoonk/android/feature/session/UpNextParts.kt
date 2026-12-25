package com.zoonk.android.feature.session

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StageUnderTitle
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

/**
 * Main's `NextStopScreen` object and words: the stop's tile, its title and one line of facts (how long, how many questions).
 * A practice goes by what it's on, which its mark can't say. It draws on a centered `Stage`; [title] and [line] replace
 * the stop's own words (a limit's), and [content] follows them. A stop that isn't ready shows no facts, a mock excepted.
 */
@Composable
fun UpNextStop(
    next: GoalNextView,
    state: NextStopState = NextStopState.Ready,
    stop: PathStop? = next.next,
    title: String? = null,
    line: String? = null,
    writing: StopWriting? = null,
    content: (@Composable () -> Unit)? = null,
) {
    if (stop == null) return
    val shownTitle = title ?: (next as? GoalNextView.Study)?.block?.title?.takeIf { stop.kind == StopKind.Practice } ?: stopTitle(stop)
    val kind = kindName(stop.kind.learnKind)
    val ready = state == NextStopState.Ready || stop.kind == StopKind.Mock
    StageObject {
        StopTile(
            stop.kind,
            failed = state == NextStopState.Failed,
            label = kind.takeUnless { it == shownTitle },
            writing = writing,
        )
    }
    StageTitle(shownTitle, readOnShow = false)
    StageUnderTitle {
        val words = line ?: stop.summary?.takeIf { stop.kind != StopKind.Lesson && ready && state != NextStopState.Locked }
        words?.let { StageText(it) }
        val facts =
            listOfNotNull(stop.minutes?.let { formatMinutes(it, currentLocale()) }, stopQuestionCount(stop))
                .factsLine()
                .takeIf { it.isNotBlank() && ready && (state != NextStopState.Locked) }
        facts?.let {
            Text(
                it,
                Modifier.padding(top = if (words == null) 32.dp else 12.dp).fillMaxWidth(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data,
                textAlign = TextAlign.Center,
            )
        }
        content?.invoke()
    }
}

/** How far a stop being written got (0 to 1), and what the wait is called. */
data class StopWriting(
    val label: String,
    val share: Float,
)

/**
 * Main's `StopTile`: one activity as a screen's object, its kind's mark large on its hue. While the activity is written
 * ([writing]), the mark sits small inside a ring that fills as it goes, and it turns to a warning when that failed.
 * [label] names the kind where the screen's title doesn't.
 */
@Composable
fun StopTile(
    kind: StopKind,
    modifier: Modifier = Modifier,
    failed: Boolean = false,
    label: String? = null,
    writing: StopWriting? = null,
) {
    if (writing != null && !failed) {
        WritingRing(kind, writing, modifier)
        return
    }
    val short = stageIsShort()
    val learn = kind.learnKind
    val trickster = kind == StopKind.Trickster && !failed
    val tint =
        when {
            failed -> MaterialTheme.zoonk.warning.copy(alpha = FAILED_TINT)
            trickster -> MaterialTheme.colorScheme.surfaceContainerHigh
            else -> learn.color.copy(alpha = KIND_TINT)
        }
    Box(
        modifier
            .size(if (short) 64.dp else 96.dp)
            .background(tint, RoundedCornerShape(18.dp))
            .clearAndSetSemantics {
                label?.let {
                    contentDescription = it
                    role = Role.Image
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        val mark = if (short) 28.dp else 40.dp
        when {
            failed -> Icon(painterResource(R.drawable.ic_error), null, Modifier.size(mark), tint = MaterialTheme.zoonk.warningText)
            trickster -> Trickster(Modifier.size(if (short) 44.dp else 64.dp), face = true)
            else -> Icon(painterResource(learn.icon), null, Modifier.size(mark), tint = learn.color)
        }
    }
}

/**
 * Main's `WritingTile`: a stop being written, its mark smaller inside a ring that fills as the writing goes. It takes the
 * tile's room, so the tile that replaces it stands where it did.
 */
@Composable
private fun WritingRing(
    kind: StopKind,
    writing: StopWriting,
    modifier: Modifier = Modifier,
) {
    val short = stageIsShort()
    val learn = kind.learnKind
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val fill = MaterialTheme.colorScheme.tertiary
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val share by animateFloatAsState(writing.share, label = "writing ring")
    Box(
        modifier
            .size(if (short) 64.dp else 88.dp)
            .drawBehind {
                val stroke = 3.dp.toPx()
                val inset = stroke / 2
                val arc = Size(size.width - stroke, size.height - stroke)
                val start = Offset(inset, inset)
                drawArc(track, 0f, 360f, false, start, arc, style = Stroke(stroke))
                val sweep = 360f * share.coerceIn(0f, 1f)
                drawArc(fill, -90f, if (rtl) -sweep else sweep, false, start, arc, style = Stroke(stroke, cap = StrokeCap.Round))
            }.clearAndSetSemantics {
                contentDescription = writing.label
                progressBarRangeInfo = ProgressBarRangeInfo(writing.share.coerceIn(0f, 1f), 0f..1f)
            },
        contentAlignment = Alignment.Center,
    ) {
        if (kind == StopKind.Trickster) {
            Trickster(Modifier.size(if (short) 36.dp else 48.dp), face = true)
        } else {
            Icon(painterResource(learn.icon), null, Modifier.size(if (short) 24.dp else 32.dp), tint = learn.color)
        }
    }
}

private const val KIND_TINT = 0.15f
private const val FAILED_TINT = 0.12f

@Composable
fun kindName(kind: LearnKind): String =
    stringResource(
        when (kind) {
            LearnKind.Lesson -> R.string.story_kind_lesson
            LearnKind.Review -> R.string.story_kind_review
            LearnKind.Practice -> R.string.story_kind_practice
            LearnKind.Mistakes -> R.string.story_kind_mistakes
            LearnKind.Mock -> R.string.story_kind_mock
            LearnKind.Challenge -> R.string.story_kind_challenge
            LearnKind.Essay -> R.string.story_kind_writing
            LearnKind.Conversation -> R.string.story_kind_call
            LearnKind.MindMap -> R.string.story_kind_mind_maps
            LearnKind.Test -> R.string.session_stop_test
        },
    )
