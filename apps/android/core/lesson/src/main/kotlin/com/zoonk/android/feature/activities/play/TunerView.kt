package com.zoonk.android.feature.activities.play

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import com.zoonk.android.R
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.ZoonkMotion

/** One string at a time: which way its sound must go, and how near it is. */
@Composable
internal fun TunerView(
    strings: List<OpenString>,
    tuning: TuningView,
    words: PlayWords,
) {
    BeforeFold { page ->
        BoxWithConstraints(page.fillMaxSize().clearAndSetSemantics {}, contentAlignment = Alignment.TopCenter) {
            val margin = pageMargin()
            val width = min(maxWidth, WIDEST) - margin * 2

            Column(
                Modifier.widthIn(max = WIDEST).fillMaxSize().padding(horizontal = margin, vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(min(maxHeight * 0.04f, 32.dp)),
            ) {
                Row(Modifier.weight(1f).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                        StepName(words.string(strings[tuning.current]), this@BoxWithConstraints.maxHeight * 0.3f, width / 2)
                    }
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                        Direction(tuning, Modifier.size(min(width * 0.36f, this@BoxWithConstraints.maxHeight * 0.3f)))
                    }
                }
                Needle(tuning, Modifier.align(Alignment.CenterHorizontally))
                Strings(strings, tuning, words, Modifier.align(Alignment.CenterHorizontally))
            }
        }
    }
}

/** Which way the sound must go: higher, lower, or nowhere. */
@Composable
private fun Direction(
    tuning: TuningView,
    modifier: Modifier,
) {
    val cents = tuning.cents
    if (cents == null) {
        Box(modifier)
        return
    }

    val (icon, tint) =
        when {
            tuning.isInTune -> R.drawable.ic_check to MaterialTheme.colorScheme.onTertiaryContainer
            cents < 0 -> R.drawable.ic_arrow_upward to MaterialTheme.colorScheme.onSurface
            else -> R.drawable.ic_arrow_downward to MaterialTheme.colorScheme.onSurface
        }
    Icon(painterResource(icon), contentDescription = null, modifier = modifier, tint = tint)
}

@Composable
private fun Needle(
    tuning: TuningView,
    modifier: Modifier,
) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val zone = MaterialTheme.colorScheme.tertiary
    val ink = MaterialTheme.colorScheme.onSurface
    val at by animateFloatAsState(
        ((tuning.cents ?: 0) / WIDEST_CENTS).coerceIn(-1f, 1f),
        tween(ZoonkMotion.QUICK_MILLIS, easing = ZoonkMotion.EaseOut),
        label = "needle",
    )

    Canvas(modifier.widthIn(max = 640.dp).fillMaxWidth().height(64.dp)) {
        val line = 6.dp.toPx()
        drawRoundRect(track, Offset(0f, (size.height - line) / 2), Size(size.width, line), CornerRadius(line / 2))

        val width = maxOf(40.dp.toPx(), size.width * (tuning.toleranceCents.toFloat() / WIDEST_CENTS))
        val topLeft = Offset((size.width - width) / 2, 1.dp.toPx())
        val box = Size(width, size.height - 2.dp.toPx())
        val corner = CornerRadius(14.dp.toPx())
        drawRoundRect(zone.copy(alpha = 0.15f), topLeft, box, corner)
        drawRoundRect(zone, topLeft, box, corner, style = Stroke(2.dp.toPx()))

        if (tuning.cents != null) {
            val x = size.width / 2 * (1 + at)
            drawLine(ink, Offset(x, 13.dp.toPx()), Offset(x, size.height - 13.dp.toPx()), 10.dp.toPx(), StrokeCap.Round)
        }
    }
}

@Composable
private fun Strings(
    strings: List<OpenString>,
    tuning: TuningView,
    words: PlayWords,
    modifier: Modifier,
) {
    val colors = MaterialTheme.colorScheme

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        Row(modifier.widthIn(max = 640.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            strings.forEachIndexed { index, string ->
                val isTuned = tuning.tuned[index]
                val isCurrent = index == tuning.current
                val (fill, ink) =
                    when {
                        isCurrent -> colors.onSurface to colors.surface
                        isTuned -> colors.tertiary.copy(alpha = 0.15f) to colors.onTertiaryContainer
                        else -> colors.surfaceContainerHigh to colors.onSurface
                    }

                Box(Modifier.size(48.dp).clip(CircleShape).background(fill), contentAlignment = Alignment.Center) {
                    if (isTuned) {
                        Icon(painterResource(R.drawable.ic_check), contentDescription = null, modifier = Modifier.size(22.dp), tint = ink)
                    } else {
                        Text(words.string(string), color = ink, style = MaterialTheme.typography.titleLarge, maxLines = 1, softWrap = false)
                    }
                }
            }
        }
    }
}

/** The learner's own easy note sets the key for the songs that follow. */
@Composable
internal fun HumView(share: () -> Float) {
    val ring = MaterialTheme.colorScheme.surfaceContainerHighest
    val filled = MaterialTheme.colorScheme.tertiary

    BeforeFold { page ->
        BoxWithConstraints(page.fillMaxSize(), contentAlignment = Alignment.Center) {
            val side = min(min(maxWidth * 0.6f, maxHeight * 0.45f), 320.dp)

            Column(
                Modifier.padding(horizontal = pageMargin()),
                verticalArrangement = Arrangement.spacedBy(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Box(Modifier.size(side), contentAlignment = Alignment.Center) {
                    Canvas(Modifier.fillMaxSize()) {
                        val stroke = Stroke(size.width * 0.06f, cap = StrokeCap.Round)
                        val inset = Offset(stroke.width / 2, stroke.width / 2)
                        val arc = Size(size.width - stroke.width, size.height - stroke.width)
                        drawArc(ring, 0f, 360f, false, inset, arc, style = stroke)
                        if (share() > 0) drawArc(filled, -90f, 360 * share(), false, inset, arc, style = stroke)
                    }
                    Icon(painterResource(R.drawable.ic_graphic_eq), contentDescription = null, modifier = Modifier.size(side / 3))
                }
                Text(
                    stringResource(R.string.activities_play_hum),
                    style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.SemiBold),
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

private const val WIDEST_CENTS = 120f
private val WIDEST = 896.dp
