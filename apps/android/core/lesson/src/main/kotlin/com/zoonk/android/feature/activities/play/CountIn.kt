package com.zoonk.android.feature.activities.play

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import com.zoonk.android.feature.activities.music.MusicClock
import com.zoonk.android.ui.theme.ZoonkMotion
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.milliseconds

/**
 * The name to play, pale until its first note is due, over a light for each click of the count: away from the notes that come,
 * which a beginner would play on each click.
 */
@Composable
internal fun CountedName(
    name: String,
    timeline: PlayTimeline?,
    height: Dp,
    width: Dp,
) {
    val counted = rememberCountIn(timeline)
    val strength by animateFloatAsState(if (counted == null) 1f else PALE, tween(ZoonkMotion.QUICK_MILLIS), label = "name")

    Box(contentAlignment = Alignment.BottomCenter) {
        StepName(name, height, width, Modifier.graphicsLayer { alpha = strength })

        if (timeline != null && counted != null) {
            val ink = MaterialTheme.colorScheme.onSurface
            val light = min(LIGHT, height * LIGHT_SHARE)
            // Under the name, where it takes no room from the drawing.
            Row(Modifier.offset(y = light + LIGHTS_UNDER), horizontalArrangement = Arrangement.spacedBy(LIGHTS_GAP)) {
                repeat(timeline.clicks.size) { click ->
                    Box(Modifier.size(light).background(if (click < counted) ink else ink.copy(alpha = UNLIT), CircleShape))
                }
            }
        }
    }
}

/**
 * How many clicks of the count have sounded; null once the first note is due, or with no count. It follows the timeline, since
 * the session doesn't tick while the app sounds the count.
 */
@Composable
private fun rememberCountIn(timeline: PlayTimeline?): Int? {
    var counted by remember(timeline) { mutableStateOf(timeline?.countedAt(MusicClock.now() * MS)) }

    LaunchedEffect(timeline) {
        if (timeline == null) return@LaunchedEffect
        (timeline.clicks + timeline.firstAt).forEach { at ->
            delay((at - MusicClock.now() * MS).milliseconds)
            counted = timeline.countedAt(at)
        }
    }

    return counted
}

private const val MS = 1000.0
private const val PALE = 0.3f
private const val UNLIT = 0.15f
private val LIGHT = 16.dp

/** Of a small name, where the room is low. */
private const val LIGHT_SHARE = 0.4f
private val LIGHTS_GAP = 10.dp
private val LIGHTS_UNDER = 4.dp
