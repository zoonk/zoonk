package com.zoonk.android.feature.story

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.isShortForText
import com.zoonk.android.ui.components.markColor
import com.zoonk.android.ui.theme.ZoonkMotion

enum class DuelBeat { Hit, Block }

enum class MeterSize { Band, Header }

@Composable
private fun MeterSize.plate(): Dp =
    when (this) {
        MeterSize.Band -> if (isShortForText()) 12.dp else 20.dp
        MeterSize.Header -> 8.dp
    }

@Composable
fun ShieldPlates(
    broken: Int,
    segments: Int,
    modifier: Modifier = Modifier,
    size: MeterSize = MeterSize.Header,
    beat: DuelBeat? = null,
    spoken: Boolean = true,
) {
    val cracked = minOf(broken, segments)
    val shield = stringResource(R.string.checkpoint_shield)
    val value = pluralStringResource(R.plurals.checkpoint_shield_value, segments, cracked, segments)
    val said =
        if (spoken) {
            Modifier.semantics {
                contentDescription = "$shield, $value"
                progressBarRangeInfo = ProgressBarRangeInfo(cracked.toFloat(), 0f..segments.toFloat())
            }
        } else {
            Modifier.clearAndSetSemantics {}
        }
    val shape = RoundedCornerShape(if (size == MeterSize.Band) 4.dp else 2.dp)
    val gap = if (size == MeterSize.Band) 4.dp else 3.dp

    Row(modifier.height(size.plate()).then(said), horizontalArrangement = Arrangement.spacedBy(gap)) {
        repeat(segments) { index ->
            Box(
                Modifier
                    .weight(1f)
                    .fillMaxSize()
                    .clip(shape)
                    .border(1.dp, MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = RING_ALPHA), shape),
            ) {
                if (index < cracked) {
                    Box(
                        Modifier
                            .fillMaxSize()
                            .lands(beat == DuelBeat.Hit && index == cracked - 1, from = SLAM_FROM)
                            .background(FeedbackTone.Right.markColor(), shape),
                    )
                }
            }
        }
    }
}

@Composable
fun ShieldRings(
    chances: Int,
    misses: Int,
    modifier: Modifier = Modifier,
    size: MeterSize = MeterSize.Header,
    beat: DuelBeat? = null,
    spoken: Boolean = true,
) {
    val spent = minOf(misses, chances)
    val name = stringResource(R.string.checkpoint_misses)
    val value = pluralStringResource(R.plurals.checkpoint_misses_value, spent, spent, chances)
    val said =
        if (spoken) {
            Modifier.semantics {
                contentDescription = "$name, $value"
                progressBarRangeInfo = ProgressBarRangeInfo(spent.toFloat(), 0f..chances.toFloat())
            }
        } else {
            Modifier.clearAndSetSemantics {}
        }
    val ring = size.plate()
    val line = if (size == MeterSize.Band) 2.dp else 1.5.dp

    Row(modifier.then(said), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        repeat(chances) { index ->
            Box(Modifier.size(ring).border(line, MaterialTheme.colorScheme.onSurface.copy(alpha = RING_ALPHA), CircleShape)) {
                if (index < spent) {
                    Box(
                        Modifier
                            .fillMaxSize()
                            .lands(beat == DuelBeat.Block && index == spent - 1, from = 0f)
                            .background(FeedbackTone.Wrong.markColor(), CircleShape),
                    )
                }
            }
        }
    }
}

@Composable
private fun Modifier.lands(
    plays: Boolean,
    from: Float,
): Modifier {
    val scale = remember { Animatable(if (plays) from else 1f) }
    LaunchedEffect(Unit) { if (plays) scale.animateTo(1f, tween(LAND_MILLIS, easing = ZoonkMotion.EaseOut)) }
    return graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
    }
}

private const val SLAM_FROM = 2.4f
private const val LAND_MILLIS = 320
private const val RING_ALPHA = 0.2f
