package com.zoonk.android.ui.richtext

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText

internal fun AnnotatedString.reserveStacks(stacks: List<AnnotatedString.Range<String>>): AnnotatedString {
    if (stacks.isEmpty()) return this
    val builder = AnnotatedString.Builder(this)
    stacks.forEach { builder.addStyle(SpanStyle(color = Color.Transparent), it.start, it.end) }
    return builder.toAnnotatedString()
}

/** The layout reserves both runs' advances and baselines. Paint them on the same center, including nested labels. */
private fun ContentDrawScope.drawStacks(
    layout: TextLayoutResult,
    text: AnnotatedString,
    stacks: List<AnnotatedString.Range<String>>,
    measurer: TextMeasurer,
    color: Color,
): FloatArray {
    val shifts = FloatArray(text.length)
    val boundaries = sortedSetOf<Int>()
    for (stack in stacks) {
        val middle = stack.start + stack.item.substringAfter(':').toInt()
        boundaries.add(stack.start)
        boundaries.add(stack.end)
        if (middle !in (stack.start + 1) until stack.end) continue
        boundaries.add(middle)
        if (layout.getLineForOffset(stack.start) != layout.getLineForOffset(stack.end - 1)) continue
        val left = layout.getBoundingBox(stack.start).left
        val right = layout.getBoundingBox(stack.end - 1).right
        val split = layout.getBoundingBox(middle).left
        for (i in stack.start until middle) shifts[i] += (right - split) / 2
        for (i in middle until stack.end) shifts[i] -= (split - left) / 2
    }
    boundaries.zipWithNext().forEach { (start, end) ->
        if (stacks.none { start >= it.start && start < it.end }) return@forEach
        val part = text.subSequence(start, end)
        val line = layout.getLineForOffset(start)
        if (start >= layout.getLineEnd(line, visibleEnd = true)) return@forEach
        val measured = measurer.measure(part, style = layout.layoutInput.style, softWrap = false)
        val x = layout.getBoundingBox(start).left + shifts[start]
        drawText(measured, color = color, topLeft = Offset(x, layout.getLineBaseline(line) - measured.firstBaseline))
    }
    return shifts
}

internal fun ContentDrawScope.drawFormulaMarks(
    layout: TextLayoutResult,
    text: AnnotatedString,
    marks: List<AnnotatedString.Range<String>>,
    stacks: List<AnnotatedString.Range<String>>,
    measurer: TextMeasurer?,
    color: Color,
) {
    val em = layout.em()
    val shifts = measurer?.let { drawStacks(layout, text, stacks, it, color) }
    marks.filterNot { it.item.startsWith("stack:") }.forEach { mark ->
        val runs = text.spanStyles.filter { it.start < mark.end && it.end > mark.start }
        val top =
            runs.maxOfOrNull {
                (it.item.baselineShift?.multiplier ?: 0f) + 0.88f * (if (it.item.fontSize.isEm) it.item.fontSize.value else 1f)
            } ?: 0.88f
        val bottom =
            runs.maxOfOrNull {
                -(it.item.baselineShift?.multiplier ?: 0f) + 0.17f * (if (it.item.fontSize.isEm) it.item.fontSize.value else 1f)
            } ?: 0.17f
        layout.lineSpans(mark.start, mark.end).forEach { span ->
            val weight = em * 0.055f
            val shift = shifts?.getOrNull(mark.start) ?: 0f
            val left = span.left + shift + weight / 2
            val right = span.right + (shifts?.getOrNull(mark.end - 1) ?: 0f) - weight / 2
            val high = span.baseline - top * em
            val low = span.baseline + bottom * em
            when (mark.item) {
                "boxed", "fbox" -> {
                    drawRect(color, Offset(left, high), Size(right - left, low - high), style = Stroke(weight))
                }

                "angl" -> {
                    drawLine(color, Offset(left, high), Offset(right, high), weight)
                    drawLine(color, Offset(right, high), Offset(right, low), weight)
                }

                "overbrace", "underbrace" -> {
                    val y = if (mark.item == "overbrace") high else low
                    val height = if (mark.item == "overbrace") -0.14f * em else 0.14f * em
                    val center = (left + right) / 2
                    val path = Path()
                    for (x in listOf(left, right)) {
                        path.moveTo(x, y)
                        path.cubicTo(x, y + height, center, y, center, y + height)
                    }
                    drawPath(path, color, style = Stroke(weight))
                }

                else -> {
                    if (mark.item != "bcancel") drawLine(color, Offset(left, low), Offset(right, high), weight)
                    if (mark.item != "cancel") drawLine(color, Offset(left, high), Offset(right, low), weight)
                }
            }
        }
    }
}
