package com.zoonk.android.feature.activities.math

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityExpression
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapes as Shapes
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemEllipseValue as EllipseMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemLineValue as LineMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemRectangleValue as RectangleMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemTextValue as TextMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsInner.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemUnknownValue as UnknownMark
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsShapesItemsItemLineWhen as Condition

@Composable
internal fun ModelShapes(
    shapes: Shapes,
    values: ModelValues,
) {
    val colors = MaterialTheme.colorScheme
    val palette = MaterialTheme.zoonk

    fun number(source: String) = ActivityExpression.evaluate(source, values)?.toFloat() ?: Float.NaN

    fun visible(
        condition: Condition?,
        opacity: String?,
    ) = (condition == null || values[condition.name] in condition.propertyValues) && number(opacity ?: "1") > 0f
    val items =
        shapes.items.filter { item ->
            when (item) {
                is LineMark -> visible(item.value.`when`, item.value.opacity)
                is RectangleMark -> visible(item.value.`when`, item.value.opacity)
                is EllipseMark -> visible(item.value.`when`, item.value.opacity)
                is TextMark -> visible(item.value.`when`, item.value.opacity)
                is UnknownMark -> false
            }
        }
    val descriptions =
        items.mapNotNull { item ->
            when (item) {
                is LineMark -> item.value.description
                is RectangleMark -> item.value.description
                is EllipseMark -> item.value.description
                is TextMark -> item.value.description
                is UnknownMark -> null
            }
        }
    ActivityAnnouncement(descriptions.joinToString(" "))

    fun color(
        tone: String?,
        opacity: String?,
        wavelength: Double?,
        fill: Boolean = false,
    ) = when {
        wavelength != null -> spectralColor(wavelength)
        tone == "background" -> colors.surface
        tone == "ink" -> colors.onSurface
        tone == "secondary" -> palette.vizSecondary
        else -> palette.vizAccent
    }.copy(alpha = number(opacity ?: "1").coerceIn(0f, 1f) * if (fill && tone != "background") 0.45f else 1f)

    Canvas(Modifier.widthIn(max = 384.dp).fillMaxWidth().aspectRatio(1.6f)) {
        val factor = size.width / 320f
        scale(factor, pivot = Offset.Zero) {
            items.forEach { item ->
                when (item) {
                    is LineMark -> {
                        with(item.value) {
                            drawLine(
                                color(tone?.value, opacity, wavelength),
                                Offset(number(x), number(y)),
                                Offset(number(x2), number(y2)),
                                2f,
                            )
                        }
                    }

                    is RectangleMark -> {
                        with(item.value) {
                            val corner = Offset(number(x), number(y))
                            val bounds = Size(number(width), number(height))
                            drawRect(color(tone?.value, opacity, wavelength, true), corner, bounds)
                            drawRect(color(tone?.value, opacity, wavelength), corner, bounds, style = Stroke(2f))
                        }
                    }

                    is EllipseMark -> {
                        with(item.value) {
                            val radius = Offset(number(rx), number(ry))
                            val corner = Offset(number(x), number(y)) - radius
                            val bounds = Size(radius.x * 2, radius.y * 2)
                            drawOval(color(tone?.value, opacity, wavelength, true), corner, bounds)
                            drawOval(color(tone?.value, opacity, wavelength), corner, bounds, style = Stroke(2f))
                        }
                    }

                    is TextMark -> {
                        with(item.value) {
                            val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
                            paint.textSize = number(propertySize).coerceAtLeast(12.dp.toPx() / factor)
                            paint.color = color(tone?.value, opacity, wavelength).toArgb()
                            drawContext.canvas.nativeCanvas.drawText(text, number(x), number(y), paint)
                        }
                    }

                    is UnknownMark -> {
                        return@forEach
                    }
                }
            }
        }
    }
}
