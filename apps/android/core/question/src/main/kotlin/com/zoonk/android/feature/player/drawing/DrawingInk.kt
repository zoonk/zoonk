package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.platform.LocalLocaleList
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.sp
import coil3.compose.rememberAsyncImagePainter
import com.zoonk.android.feature.player.steps.LessonIconSize
import com.zoonk.android.ui.theme.Geist
import com.zoonk.android.ui.theme.GeistMono

/** What draws a drawing's shapes: its icons, and each run of words measured once, at one size, for every size it's drawn at. */
@Stable
internal class DrawingInk(
    private val measurer: TextMeasurer,
    private val icons: Map<String, Map<LessonIconSize, Painter>>,
) {
    private data class Run(
        val text: String,
        val weight: Int,
        val face: WordsFace,
        val underline: Boolean,
    )

    private val runs = HashMap<Run, TextLayoutResult>()
    private val dashes = HashMap<List<Float>, PathEffect>()
    private val path = Path()

    /** The shapes in their own units, each [scale] pixels; [thicker] keeps the lines of a drawing shown small from vanishing. */
    fun DrawScope.draw(
        shape: DrawnShape,
        scale: Float,
        thicker: Float = 1f,
    ) {
        if (shape.frame.opacity < HARDLY_THERE) return
        val clip = shape.frame.clip
        if (clip == null) {
            drawTurned(shape, scale, thicker)
        } else {
            val cut = Path().apply { addRoundRect(RoundRect(clip.area, CornerRadius(clip.round))) }
            clipPath(cut) { drawTurned(shape, scale, thicker) }
        }
    }

    private fun DrawScope.drawTurned(
        shape: DrawnShape,
        scale: Float,
        thicker: Float,
    ) {
        val turn = shape.frame.turn
        if (turn == 0f) {
            drawShape(shape, scale, thicker)
        } else {
            rotate(turn, shape.frame.pivot ?: shape.middle) { drawShape(shape, scale, thicker) }
        }
    }

    private fun DrawScope.drawShape(
        shape: DrawnShape,
        scale: Float,
        thicker: Float,
    ) {
        val opacity = shape.frame.opacity
        when (shape) {
            is DrawnShape.Box -> {
                drawBox(shape, opacity, thicker)
            }

            is DrawnShape.Outline -> {
                path.rewind()
                path.follow(shape.steps)
                shape.fill?.let { drawPath(path, it, alpha = opacity) }
                shape.line?.let { drawPath(path, it.color, alpha = opacity, style = it.stroke(thicker)) }
            }

            is DrawnShape.Image -> {
                drawIcon(shape, scale, opacity)
            }

            is DrawnShape.Words -> {
                drawWords(shape, opacity)
            }
        }
    }

    private fun DrawScope.drawBox(
        box: DrawnShape.Box,
        opacity: Float,
        thicker: Float,
    ) {
        val (area, corners) = box.area to box.corners
        if (corners.all { it == corners.first() }) {
            val radius = CornerRadius(corners.first().coerceIn(0f, area.minDimension.coerceAtLeast(0f) / 2))
            box.fill?.let { drawRoundRect(it, area.topLeft, area.size, radius, alpha = opacity) }
            box.line?.let { drawRoundRect(it.color, area.topLeft, area.size, radius, it.stroke(thicker), opacity) }
            return
        }
        val (topLeft, topRight, bottomRight, bottomLeft) = corners.map { CornerRadius(it) }
        path.rewind()
        path.addRoundRect(RoundRect(area, topLeft, topRight, bottomRight, bottomLeft))
        box.fill?.let { drawPath(path, it, alpha = opacity) }
        box.line?.let { drawPath(path, it.color, alpha = opacity, style = it.stroke(thicker)) }
    }

    private fun DrawScope.drawIcon(
        image: DrawnShape.Image,
        scale: Float,
        opacity: Float,
    ) {
        val side = image.area.minDimension
        val painter = icons[image.icon]?.get(LessonIconSize.covering(side * scale)) ?: return
        val corner = image.area.center - Offset(side / 2, side / 2)
        translate(corner.x, corner.y) {
            with(painter) { draw(Size(side, side), opacity, if (image.gray) WITHOUT_COLOR else null) }
        }
    }

    private fun DrawScope.drawWords(
        words: DrawnShape.Words,
        opacity: Float,
    ) {
        val color = words.color ?: return
        val run = runs.getOrPut(Run(words.text, words.weight, words.face, words.underline)) { measure(words) }
        val fit = fitWords(run.multiParagraph.maxIntrinsicWidth, words)
        withTransform({
            translate(fit.left, words.baseline)
            scale(fit.across, fit.down, Offset.Zero)
        }) {
            val corner = Offset(0f, -run.firstBaseline)
            words.halo?.let { halo ->
                val around = Stroke(halo.width / fit.down, join = StrokeJoin.Round)
                drawText(run, halo.color.dimmed(opacity), corner, drawStyle = around)
            }
            drawText(run, color.dimmed(opacity), corner, drawStyle = Fill)
        }
    }

    private fun measure(words: DrawnShape.Words): TextLayoutResult =
        measurer.measure(
            words.text,
            TextStyle(
                fontSize = MEASURED_AT.sp,
                fontWeight = FontWeight(words.weight),
                fontFamily =
                    when (words.face) {
                        WordsFace.Mono -> GeistMono
                        WordsFace.Serif -> FontFamily.Serif
                        WordsFace.Text -> Geist
                    },
                textDecoration = if (words.underline) TextDecoration.Underline else null,
            ),
            softWrap = false,
            maxLines = 1,
        )

    private fun DrawnLine.stroke(thicker: Float) =
        Stroke(
            width = width * thicker,
            cap =
                when (cap) {
                    LineCap.Butt -> StrokeCap.Butt
                    LineCap.Round -> StrokeCap.Round
                    LineCap.Square -> StrokeCap.Square
                },
            join =
                when (join) {
                    LineJoin.Bevel -> StrokeJoin.Bevel
                    LineJoin.Miter -> StrokeJoin.Miter
                    LineJoin.Round -> StrokeJoin.Round
                },
            pathEffect = dash?.takeIf { it.isNotEmpty() }?.let { dashes.getOrPut(it) { it.effect(thicker) } },
        )

    private companion object {
        const val HARDLY_THERE = 0.01f
        val WITHOUT_COLOR = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })
    }
}

private const val MEASURED_AT = 64

internal class WordsFit(
    val left: Float,
    val across: Float,
    val down: Float,
)

/** Where words this font draws [drawn] wide at [MEASURED_AT] go: squeezed into the width the server measured, never past it. */
internal fun fitWords(
    drawn: Float,
    words: DrawnShape.Words,
): WordsFit {
    val scale = words.size / MEASURED_AT
    val natural = drawn * scale
    val squeeze = if (natural > words.width && natural > 0) words.width / natural else 1f
    return WordsFit(
        left = words.left + (words.width - natural * squeeze) * words.anchor,
        across = scale * squeeze,
        down = scale,
    )
}

/** An odd count of dashes repeats itself, as SVG's does, since Android takes them in pairs. */
private fun List<Float>.effect(thicker: Float): PathEffect {
    val pairs = if (size % 2 == 0) this else this + this
    return PathEffect.dashPathEffect(FloatArray(pairs.size) { pairs[it] * thicker })
}

private fun Color.dimmed(opacity: Float) = copy(alpha = alpha * opacity)

private val DrawnShape.middle: Offset
    get() =
        when (this) {
            is DrawnShape.Box -> area.center
            is DrawnShape.Image -> area.center
            is DrawnShape.Outline -> Path().apply { follow(steps) }.getBounds().center
            is DrawnShape.Words -> Offset(left + width / 2, baseline)
        }

private fun Path.follow(outline: OutlineSteps) {
    val numbers = outline.numbers
    var at = 0
    outline.letters.forEach { step ->
        when (step) {
            'M' -> {
                moveTo(numbers[at], numbers[at + 1])
                at += POINT
            }

            'L' -> {
                lineTo(numbers[at], numbers[at + 1])
                at += POINT
            }

            'C' -> {
                cubicTo(numbers[at], numbers[at + 1], numbers[at + 2], numbers[at + 3], numbers[at + 4], numbers[at + 5])
                at += CURVE
            }

            'Z' -> {
                close()
            }
        }
    }
}

private const val POINT = 2
private const val CURVE = 6

@Composable
internal fun rememberDrawingInk(drawing: Drawing): DrawingInk {
    val resolver = LocalFontFamilyResolver.current
    val locales = LocalLocaleList.current
    val context = LocalContext.current
    val icons =
        drawing.shownIcons.mapNotNull { name ->
            val icon = drawing.icons[name] ?: return@mapNotNull null
            name to
                LessonIconSize.entries.associateWith { size ->
                    key(name, size) { rememberAsyncImagePainter(remember(context, icon) { size.request(context, icon) }) }
                }
        }
    return remember(drawing, resolver, locales, icons) {
        DrawingInk(TextMeasurer(resolver, locales, Density(1f), LayoutDirection.Ltr, cacheSize = 0), icons.toMap())
    }
}

/** The part of a drawing [area] covers, drawn over the whole canvas; [block] gets how many pixels each of its units takes. */
internal inline fun DrawScope.inDrawing(
    area: Rect,
    crossinline block: DrawScope.(scale: Float) -> Unit,
) {
    val scale = size.width / area.width
    withTransform({
        scale(scale, scale, Offset.Zero)
        translate(-area.left, -area.top)
    }) { block(scale) }
}
