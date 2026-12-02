package com.zoonk.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.MotionDurationScale
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.util.lerp
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk
import kotlinx.coroutines.currentCoroutineContext

private class Spark(
    val size: Dp,
    val x: Dp,
    val y: Dp,
)

/** Main's `STAGE_SPARKS`, from the object's middle. */
private val STAGE_SPARKS =
    listOf(
        Spark(13.dp, (-128).dp, (-50).dp),
        Spark(10.dp, (-68).dp, (-118).dp),
        Spark(14.dp, 18.dp, (-136).dp),
        Spark(10.dp, 98.dp, (-96).dp),
        Spark(13.dp, 136.dp, (-8).dp),
        Spark(10.dp, 104.dp, 82.dp),
        Spark(12.dp, (-12).dp, 132.dp),
        Spark(10.dp, (-108).dp, 84.dp),
    )

/**
 * Main's `StageBurst`: a peak's one burst of sparks around its stage's object, a beat after the screen opens. It plays
 * only where [celebrates]; with animations off it stands still at its widest.
 */
@Composable
internal fun Modifier.stageBurst(): Modifier {
    if (!celebrates()) return this
    val color = MaterialTheme.zoonk.brain
    val progress = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        if (currentCoroutineContext()[MotionDurationScale]?.scaleFactor == 0f) {
            progress.snapTo(WIDEST)
            return@LaunchedEffect
        }
        progress.animateTo(1f, tween(BURST_MILLIS, ZoonkMotion.BEAT_MILLIS, LinearEasing))
    }
    return drawWithContent {
        drawContent()
        drawSparks(progress.value, color)
    }
}

/** Main's `spark` keyframes: out to its place at full size by the middle, then a little further as it fades and shrinks. */
private fun DrawScope.drawSparks(
    progress: Float,
    color: Color,
) {
    if (progress <= 0f || progress >= 1f) return
    val first = progress <= WIDEST
    val part = if (first) ZoonkMotion.EaseOut.transform(progress / WIDEST) else ZoonkMotion.EaseOut.transform((progress - WIDEST) / WIDEST)
    val reach = if (first) part else lerp(1f, FARTHEST, part)
    val grown = if (first) lerp(FIRST_SCALE, 1f, part) else lerp(1f, LAST_SCALE, part)
    val alpha = if (first) 1f else 1f - part
    val middle = Offset(size.width / 2, size.height / 2)

    STAGE_SPARKS.forEach { spark ->
        val side = spark.size.toPx()
        translate(middle.x + spark.x.toPx() * reach - side / 2, middle.y + spark.y.toPx() * reach - side / 2) {
            scale(grown, pivot = Offset(side / 2, side / 2)) {
                drawPath(sparkPath(side), color, alpha = alpha)
            }
        }
    }
}

/** Main's four-pointed spark, drawn in a [side]-wide square. */
private fun sparkPath(side: Float): Path {
    val unit = side / SPARK_BOX
    return Path().apply {
        moveTo(5f * unit, 0f)
        lineTo(6.2f * unit, 3.8f * unit)
        lineTo(10f * unit, 5f * unit)
        lineTo(6.2f * unit, 6.2f * unit)
        lineTo(5f * unit, 10f * unit)
        lineTo(3.8f * unit, 6.2f * unit)
        lineTo(0f, 5f * unit)
        lineTo(3.8f * unit, 3.8f * unit)
        close()
    }
}

private const val BURST_MILLIS = 750
private const val WIDEST = 0.5f
private const val FARTHEST = 1.25f
private const val FIRST_SCALE = 0.4f
private const val LAST_SCALE = 0.5f
private const val SPARK_BOX = 10f
