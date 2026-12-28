package com.zoonk.android.feature.activities

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.PathParser
import androidx.core.graphics.toColorInt
import com.zoonk.api.models.SceneLayer

internal data class DrawingLayer(
    val path: Path,
    val color: Color,
    val stroke: Float,
)

internal fun SceneLayer.toLayer(ink: Color) =
    DrawingLayer(
        PathParser().parsePathString(path).toPath(),
        if (color == "ink") ink else Color(color.toColorInt()),
        stroke.toFloat(),
    )

internal fun DrawScope.drawLayers(
    paths: List<DrawingLayer>,
    alpha: Float = 1f,
) {
    paths.forEach { (path, color, stroke) ->
        if (stroke > 0) drawPath(path, color, alpha, style = Stroke(stroke, cap = StrokeCap.Round)) else drawPath(path, color, alpha)
    }
}
