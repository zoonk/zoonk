package com.zoonk.android.feature.stages

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.components.studyTrackColor
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.api.models.PathStageEnd

/** Main's `PathStageBar` sizes: on a page under the stage's name, or as a story screen's object. */
enum class PathStageBarSize(
    internal val height: Dp,
    internal val radius: Dp,
    internal val mark: Dp,
) {
    Page(10.dp, 3.dp, 20.dp),
    Story(16.dp, 6.dp, 40.dp),
}

/**
 * Main's `PathStageBar`: a stage of the plan as one part per lesson, ending in what ends it. Done parts are filled, the next
 * one is a ring that fills as far as it's answered ([share]), later ones sit on the track. On a story screen the parts after
 * [before] were just done: they keep a halo and fill in once where the screen celebrates. Hidden from TalkBack, since the
 * words beside it say it as one sentence ([pathStageWords]).
 */
@Composable
fun PathStageBar(
    stage: PathStageView,
    modifier: Modifier = Modifier,
    size: PathStageBarSize = PathStageBarSize.Page,
    share: Float = 0f,
    before: Int? = null,
) {
    val arrives = celebrates()
    val fill = remember { Animatable(if (arrives && before != null) 0f else 1f) }
    LaunchedEffect(arrives) {
        if (arrives && before != null) fill.animateTo(1f, tween(ZoonkMotion.FILL_MILLIS, ZoonkMotion.BEAT_MILLIS, ZoonkMotion.EaseOut))
    }
    val done = MaterialTheme.colorScheme.tertiary
    val halo = done.copy(alpha = HALO_ALPHA)
    val ahead = studyTrackColor()

    Row(
        modifier.fillMaxWidth().clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(MARK_GAP),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.weight(1f).height(size.height)) {
            val count = stage.lessonsTotal.coerceAtLeast(1)
            val gap = PART_GAP.toPx()
            val width = (this.size.width - gap * (count - 1)) / count
            val radius = CornerRadius(size.radius.toPx())
            val ring = RING.toPx()
            val haloWidth = HALO.toPx()
            val rtl = layoutDirection == LayoutDirection.Rtl

            repeat(stage.lessonsTotal) { index ->
                val start = index * (width + gap)
                val left = if (rtl) this.size.width - start - width else start
                val partSize = Size(width, this.size.height)
                val gained = before != null && index < stage.lessonsDone && index >= before
                val filled =
                    when {
                        gained -> fill.value
                        index < stage.lessonsDone -> 1f
                        index == stage.lessonsDone -> share.coerceIn(0f, 1f)
                        else -> 0f
                    }

                if (gained) {
                    drawRoundRect(
                        halo,
                        Offset(left - haloWidth, -haloWidth),
                        Size(width + haloWidth * 2, this.size.height + haloWidth * 2),
                        CornerRadius(radius.x + haloWidth),
                    )
                }
                when {
                    index == stage.lessonsDone && !gained -> {
                        drawRoundRect(
                            done,
                            Offset(left + ring / 2, ring / 2),
                            Size(width - ring, this.size.height - ring),
                            radius,
                            Stroke(ring),
                        )
                    }

                    filled < 1f -> {
                        drawRoundRect(ahead, Offset(left, 0f), partSize, radius)
                    }
                }
                if (filled > 0f) {
                    val fillWidth = width * filled
                    val fillLeft = if (rtl) left + width - fillWidth else left
                    drawRoundRect(done, Offset(fillLeft, 0f), Size(fillWidth, this.size.height), radius)
                }
            }
        }
        stage.end?.let { PathStageEndMark(it, Modifier.size(size.mark)) }
    }
}

/** What ends a stage as it stands: the Trickster's face, the call's or the practice's mark, then a check. */
@Composable
fun PathStageEndMark(
    end: PathStageEnd,
    modifier: Modifier = Modifier,
) {
    when {
        end.state == PathStageEnd.State.DONE -> {
            Icon(
                painterResource(R.drawable.ic_check),
                contentDescription = null,
                modifier = modifier,
                tint = MaterialTheme.colorScheme.tertiary,
            )
        }

        end.kind == PathStageEnd.Kind.TRICKSTER -> {
            Trickster(modifier, face = true)
        }

        else -> {
            val kind = if (end.kind == PathStageEnd.Kind.CALL) LearnKind.Conversation else LearnKind.Practice
            Icon(painterResource(kind.icon), contentDescription = null, modifier = modifier, tint = kind.color)
        }
    }
}

private val PART_GAP = 4.dp
private val MARK_GAP = 12.dp
private val RING = 1.5.dp
private val HALO = 4.dp
private const val HALO_ALPHA = 0.25f
