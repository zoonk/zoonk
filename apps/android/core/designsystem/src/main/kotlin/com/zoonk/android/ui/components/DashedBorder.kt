package com.zoonk.android.ui.components

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max

/** Main's `border border-dashed`: a dashed line inside the shape's edge, for a place still empty or not reached yet. */
fun Modifier.dashedBorder(
    width: Dp,
    color: Color,
    shape: Shape,
): Modifier =
    drawWithCache {
        val stroke = width.toPx()
        val dashes = floatArrayOf(max(MIN_DASH, width * 3).toPx(), max(MIN_DASH, width * 2).toPx())
        val outline = shape.createOutline(Size(size.width - stroke, size.height - stroke), layoutDirection, this)
        val style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(dashes))
        onDrawBehind { translate(stroke / 2, stroke / 2) { drawOutline(outline, color, style = style) } }
    }

private val MIN_DASH = 4.dp
