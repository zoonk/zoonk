package com.zoonk.android.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.zoonk

/** Main's `TaskSegment`: one screen, question or block of a task. */
enum class TaskSegment {
    Ahead,

    /** A part-right answer. */
    Almost,
    Current,

    /** A block of the day finished, neither right nor wrong. */
    Done,

    /** Read, or not graded right or wrong (a placement question, a statement left blank, a skipped word). */
    Read,

    /** The place a missed question takes when it comes back at the task's end: an outline, as nothing there is answered yet. */
    Returns,
    Right,
    Wrong,
}

/**
 * Main's `TaskHeaderSegments`: a task's progress, one segment per screen, each as wide as its weight when [weights]
 * gives one. [groups] sizes runs of segments in order (a test's reading, listening and check), drawn with a wider gap
 * between them. Hidden from TalkBack unless [contentDescription] names it; with [done] too, TalkBack reads it as a
 * progress bar.
 */
@Composable
fun TaskSegments(
    segments: List<TaskSegment>,
    modifier: Modifier = Modifier,
    weights: List<Float>? = null,
    groups: List<Int> = emptyList(),
    contentDescription: String? = null,
    done: Int? = null,
) {
    val colors = MaterialTheme.colorScheme
    val wrong = MaterialTheme.zoonk.destructive
    val almost = MaterialTheme.zoonk.warning
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val shares = segments.indices.map { weights?.getOrNull(it)?.coerceAtLeast(1f) ?: 1f }
    val groupEnds = groups.runningReduce(Int::plus).filter { it in 1 until segments.size }.toSet()
    val semantics =
        if (contentDescription == null) {
            Modifier.clearAndSetSemantics {}
        } else {
            Modifier.semantics {
                this.contentDescription = contentDescription
                if (done != null) {
                    progressBarRangeInfo = ProgressBarRangeInfo(done.toFloat(), 0f..segments.size.coerceAtLeast(1).toFloat())
                }
            }
        }

    Canvas(modifier.fillMaxWidth().height(SEGMENT_HEIGHT).then(semantics)) {
        val gap = (if (segments.size > DENSE_SEGMENTS) 1.dp else 3.dp).toPx()
        val groupGap = GROUP_GAP.toPx()
        val radius = CornerRadius(2.dp.toPx())
        val gaps = gap * ((segments.size - 1).coerceAtLeast(0) - groupEnds.size) + groupGap * groupEnds.size
        val shared = (size.width - gaps).coerceAtLeast(0f)
        val total = shares.sum()
        var start = 0f

        segments.forEachIndexed { index, segment ->
            val width = if (total > 0f) shared * shares[index] / total else 0f
            val left = if (rtl) size.width - start - width else start

            val color =
                when (segment) {
                    TaskSegment.Ahead -> colors.surfaceContainerHighest
                    TaskSegment.Almost -> almost
                    TaskSegment.Current -> colors.tertiary.copy(alpha = CURRENT_ALPHA)
                    TaskSegment.Done, TaskSegment.Right -> colors.tertiary
                    TaskSegment.Read -> colors.onSurface.copy(alpha = READ_ALPHA)
                    TaskSegment.Returns -> wrong.copy(alpha = RETURNS_ALPHA)
                    TaskSegment.Wrong -> wrong
                }

            if (segment == TaskSegment.Returns || (segment == TaskSegment.Current && segments.size == 1)) {
                val line = RETURNS_LINE.toPx()
                val inset = Offset(left + line / 2, line / 2)
                val outline = Size((width - line).coerceAtLeast(0f), size.height - line)
                drawRoundRect(color, inset, outline, radius, style = Stroke(line))
            } else {
                drawRoundRect(color, Offset(left, 0f), Size(width, size.height), radius)
            }

            start += width + if (index + 1 in groupEnds) groupGap else gap
        }
    }
}

private val SEGMENT_HEIGHT = 4.dp
private val GROUP_GAP = 8.dp
private const val DENSE_SEGMENTS = 40
private const val READ_ALPHA = 0.25f

/** Main's `ring-destructive/60 ring-1 ring-inset`. */
private const val RETURNS_ALPHA = 0.6f
private val RETURNS_LINE = 1.dp

/** Main's `bg-success/40`: the segment under way, tinted. */
private const val CURRENT_ALPHA = 0.4f
