package com.zoonk.android.feature.activities

import androidx.compose.animation.core.DeferredTargetAnimation
import androidx.compose.animation.core.VectorConverter
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.LookaheadScope
import androidx.compose.ui.layout.approachLayout
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.round
import com.zoonk.android.ui.theme.ZoonkMotion

/**
 * Main's `SlideIntoPlace`: a piece that takes a new arrangement in [board] (a keyed piece that stays the same piece) glides from
 * where it was to its new place, main's base duration on the ease-out, while its size takes the new place's at once: only its
 * place moves. With animations off, or while it doesn't [slide] (a drag already showed the move), it's there at once.
 */
@Composable
fun Modifier.slideToPlace(
    board: LookaheadScope,
    slide: Boolean = true,
): Modifier {
    val spec = if (slide) SLIDE else snap()
    val place = remember { DeferredTargetAnimation(IntOffset.VectorConverter) }
    val scope = rememberCoroutineScope()
    return with(board) {
        this@slideToPlace.approachLayout(
            isMeasurementApproachInProgress = { false },
            isPlacementApproachInProgress = { coordinates ->
                place.updateTarget(lookaheadScopeCoordinates.localLookaheadPositionOf(coordinates).round(), scope, spec)
                !place.isIdle
            },
        ) { measurable, constraints ->
            val piece = measurable.measure(constraints)
            layout(piece.width, piece.height) {
                val coordinates = coordinates ?: return@layout piece.place(0, 0)
                val shown = place.updateTarget(lookaheadScopeCoordinates.localLookaheadPositionOf(coordinates).round(), scope, spec)
                piece.place(shown - lookaheadScopeCoordinates.localPositionOf(coordinates, Offset.Zero).round())
            }
        }
    }
}

private val SLIDE = tween<IntOffset>(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut)
