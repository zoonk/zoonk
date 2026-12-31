package com.zoonk.android.feature.activities.math

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityExpression
import com.zoonk.android.feature.activities.drawLayers
import com.zoonk.android.feature.activities.toLayer
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.SceneLayer
import com.zoonk.api.models.SetupReadings
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner as ShapeItem
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemEllipseValue as EllipseMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemLineValue as LineMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemPartValue as PartMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemRectangleValue as RectangleMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemTextValue as TextMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemUnknownValue as UnknownMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemLineWhen as Condition

internal sealed interface Geometry {
    data class Part(
        val layers: List<SceneLayer>,
    ) : Geometry

    data class Line(
        val end: Offset,
        val arrow: Boolean,
    ) : Geometry

    data class Rectangle(
        val size: Size,
    ) : Geometry

    data class Ellipse(
        val radius: Offset,
    ) : Geometry

    data class Label(
        val text: String,
        val size: Float,
    ) : Geometry
}

internal data class Mark(
    val origin: Offset,
    val geometry: Geometry,
    val tone: String?,
    val wavelength: Double?,
    val opacity: Float,
    val description: String?,
)

internal fun drawShapes(
    items: List<ShapeItem>,
    values: ModelValues,
): List<Mark>? {
    fun number(source: String) = ActivityExpression.evaluate(source, values) ?: Double.NaN

    fun inside(
        x: Double,
        y: Double,
    ) = x in 0.0..320.0 && y in 0.0..200.0

    fun visible(condition: Condition?) = condition == null || values[condition.name] in condition.propertyValues

    val marks = mutableListOf<Mark>()

    fun add(
        x: String,
        y: String,
        tone: String?,
        wavelength: Double?,
        opacity: String?,
        description: String?,
        geometry: (Double, Double) -> Geometry?,
    ): Boolean {
        val left = number(x)
        val top = number(y)
        val alpha = number(opacity ?: "1")
        if (!inside(left, top) || alpha !in 0.0..1.0) return false
        val shape = geometry(left, top) ?: return false
        if (alpha > 0) marks.add(Mark(Offset(left.toFloat(), top.toFloat()), shape, tone, wavelength, alpha.toFloat(), description))
        return true
    }

    for (item in items) {
        val valid =
            when (item) {
                is PartMark -> {
                    with(item.value) {
                        !visible(`when`) || add(x, y, tone?.value, wavelength, opacity, description) { _, _ -> Geometry.Part(layers) }
                    }
                }

                is LineMark -> {
                    with(item.value) {
                        !visible(`when`) ||
                            add(x, y, tone?.value, wavelength, opacity, description) { _, _ ->
                                val endX = number(x2)
                                val endY = number(y2)
                                if (!inside(endX, endY)) return@add null
                                Geometry.Line(Offset(endX.toFloat(), endY.toFloat()), arrow == true)
                            }
                    }
                }

                is RectangleMark -> {
                    with(item.value) {
                        !visible(`when`) ||
                            add(x, y, tone?.value, wavelength, opacity, description) { left, top ->
                                val w = number(width)
                                val h = number(height)
                                if (w <= 0 || h <= 0 || !inside(left + w, top + h)) return@add null
                                Geometry.Rectangle(Size(w.toFloat(), h.toFloat()))
                            }
                    }
                }

                is EllipseMark -> {
                    with(item.value) {
                        !visible(`when`) ||
                            add(x, y, tone?.value, wavelength, opacity, description) { cx, cy ->
                                val a = number(rx)
                                val b = number(ry)
                                if (a <= 0 || b <= 0 || !inside(cx - a, cy - b) || !inside(cx + a, cy + b)) return@add null
                                Geometry.Ellipse(Offset(a.toFloat(), b.toFloat()))
                            }
                    }
                }

                is TextMark -> {
                    with(item.value) {
                        !visible(`when`) ||
                            add(x, y, tone?.value, wavelength, opacity, description) { _, baseline ->
                                val size = number(propertySize)
                                if (!(size > 0 && size <= baseline)) return@add null
                                Geometry.Label(text, size.toFloat())
                            }
                    }
                }

                is UnknownMark -> {
                    false
                }
            }
        if (!valid) return null
    }
    return marks.ifEmpty { null }
}

private fun DrawScope.arrowHead(
    start: Offset,
    end: Offset,
    color: Color,
) {
    val delta = end - start
    val length = delta.getDistance()
    if (length == 0f) return
    val along = delta / length
    val base = end - along * 9f
    val side = Offset(-along.y, along.x) * 5f
    val head =
        Path().apply {
            moveTo(end.x, end.y)
            lineTo(base.x + side.x, base.y + side.y)
            lineTo(base.x - side.x, base.y - side.y)
            close()
        }
    drawPath(head, color)
}

private val numericLabel = Regex("""^[+−-]?\p{N}""")

@Composable
internal fun ColumnScope.ModelShapes(
    items: List<ShapeItem>,
    values: ModelValues,
    setup: SetupReadings?,
    verdict: Boolean?,
) {
    val marks = remember(items, values) { drawShapes(items, values) } ?: return
    val colors = MaterialTheme.colorScheme
    val palette = MaterialTheme.zoonk
    val layers =
        remember(marks, colors.onSurface) {
            marks.associateWith { mark -> (mark.geometry as? Geometry.Part)?.layers?.map { it.toLayer(colors.onSurface) } }
        }
    val descriptions = marks.mapNotNull { it.description }
    if (descriptions.isNotEmpty()) ActivityAnnouncement(descriptions.joinSentences())

    Canvas(
        Modifier
            .align(Alignment.CenterHorizontally)
            .widthIn(max = 384.dp)
            .fillMaxWidth()
            .aspectRatio(1.6f),
    ) {
        val factor = size.width / 320f

        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val minimum = 12.dp.toPx() / factor

        fun bounds(
            origin: Offset,
            label: Geometry.Label,
        ): Rect {
            paint.textSize = label.size.coerceAtLeast(minimum)
            return Rect(origin.x, origin.y + paint.ascent(), origin.x + paint.measureText(label.text), origin.y + paint.descent())
        }

        val tick =
            marks
                .mapNotNull { mark ->
                    val label = mark.geometry as? Geometry.Label ?: return@mapNotNull null
                    if (numericLabel.containsMatchIn(label.text.trimStart())) bounds(mark.origin, label) else null
                }.minByOrNull { it.top }

        fun drawMark(mark: Mark) {
            val opacity = mark.opacity
            val color =
                when {
                    mark.wavelength != null -> spectralColor(mark.wavelength)
                    mark.tone == "background" -> colors.surface
                    mark.tone == "ink" -> colors.onSurface
                    mark.tone == "highlight" -> palette.vizHighlight
                    mark.tone == "secondary" -> palette.vizSecondary
                    else -> palette.vizAccent
                }.copy(alpha = opacity)
            val fill = if (mark.tone == "background") color else color.copy(alpha = opacity * 0.45f)
            val origin = mark.origin
            when (val shape = mark.geometry) {
                is Geometry.Part -> {
                    translate(origin.x, origin.y) { drawLayers(layers[mark].orEmpty(), opacity) }
                }

                is Geometry.Line -> {
                    drawLine(color, origin, shape.end, 2f)
                    if (shape.arrow) arrowHead(origin, shape.end, color)
                }

                is Geometry.Rectangle -> {
                    drawRect(fill, origin, shape.size)
                    drawRect(color, origin, shape.size, style = Stroke(2f))
                }

                is Geometry.Ellipse -> {
                    val corner = origin - shape.radius
                    val bounds = Size(shape.radius.x * 2, shape.radius.y * 2)
                    drawOval(fill, corner, bounds)
                    drawOval(color, corner, bounds, style = Stroke(2f))
                }

                is Geometry.Label -> {
                    val box = bounds(origin, shape)
                    val title = !numericLabel.containsMatchIn(shape.text.trimStart())
                    val position =
                        if (title && tick != null && box.top <= tick.top && tick.inflate(3f).overlaps(box)) {
                            Offset(tick.right + tick.height / 2, origin.y - box.top.coerceAtMost(0f))
                        } else {
                            origin
                        }
                    paint.color = color.toArgb()
                    drawContext.canvas.nativeCanvas.drawText(shape.text, position.x, position.y, paint)
                }
            }
        }
        scale(factor, pivot = Offset.Zero) {
            marks.forEach { drawMark(it) }
            if (setup != null && verdict != null) {
                val top = setup.minY?.toFloat()
                val bottom = setup.maxY?.toFloat()
                if (verdict && top != null && bottom != null) {
                    for (x in listOf(90f, 230f)) {
                        val end = x + if (x < 160f) -6f else 6f
                        val bracket =
                            Path().apply {
                                moveTo(x, top)
                                lineTo(end, top)
                                lineTo(end, bottom)
                                lineTo(x, bottom)
                            }
                        drawPath(bracket, colors.onTertiaryContainer, style = Stroke(3f))
                    }
                }
                val center = Offset(160f, setup.y.toFloat())
                drawCircle(if (verdict) colors.onTertiaryContainer else colors.error, 5f, center)
                drawCircle(colors.background, 5f, center, style = Stroke(1f))
            }
        }
    }
}
