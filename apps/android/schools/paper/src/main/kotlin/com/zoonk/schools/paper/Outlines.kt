package com.zoonk.schools.paper

import kotlin.math.abs
import kotlin.math.hypot

private const val DARK = 1
private const val SEEN = 2
private const val MIN_STEPS = 24

/** Corner points as x, y pairs. The array is reused from one outline to the next. */
internal class Outline {
    var list = ShortArray(1 shl 16)
    var count = 0

    fun x(index: Int): Int = list[2 * index].toInt()

    fun y(index: Int): Int = list[2 * index + 1].toInt()

    fun add(
        x: Int,
        y: Int,
    ) {
        if (2 * count + 2 > list.size) list = list.copyOf(list.size * 2)
        list[2 * count] = x.toShort()
        list[2 * count + 1] = y.toShort()
        count++
    }
}

/** Walks every border between dark and light once, keeping dark on the right. */
internal inline fun walkOutlines(
    dark: ByteArray,
    width: Int,
    height: Int,
    onOutline: (Outline) -> Unit,
) {
    val outline = Outline()
    for (y in 1 until height - 1) {
        val line = y * width
        for (x in 1 until width) {
            if (startsOutline(dark, line + x)) {
                walkOne(dark, width, x, y, outline)
                if (isLongEnough(outline)) onOutline(outline)
            }
        }
    }
}

internal fun startsOutline(
    dark: ByteArray,
    at: Int,
) = dark[at].toInt() == DARK && dark[at - 1].toInt() and DARK == 0

internal fun isLongEnough(outline: Outline) = outline.count >= MIN_STEPS

internal fun walkOne(
    dark: ByteArray,
    width: Int,
    startX: Int,
    startY: Int,
    outline: Outline,
) {
    outline.count = 0
    var x = startX
    var y = startY + 1
    var dx = 0
    var dy = -1

    do {
        outline.add(x, y)
        if (dy == -1) {
            val at = (y - 1) * width + x
            dark[at] = (dark[at].toInt() or SEEN).toByte()
        }
        x += dx
        y += dy

        // The two pixels ahead: `right` touches the dark side, `left` the light side.
        val right = (y + ((dy + dx - 1) shr 1)) * width + x + ((dx - dy - 1) shr 1)
        val left = (y + ((dy - dx - 1) shr 1)) * width + x + ((dx + dy - 1) shr 1)
        val turned = dx
        if (dark[right].toInt() and DARK == 0) {
            dx = -dy
            dy = turned
        } else if (dark[left].toInt() and DARK != 0) {
            dx = dy
            dy = -turned
        }
    } while (x != startX || y != startY + 1 || dy != -1 || dx != 0)
}

private const val TOLERANCE = 1.6

internal fun simplify(outline: Outline): List<Point> {
    val first = farthestFrom(outline, 0)
    val second = farthestFrom(outline, first)
    val start = minOf(first, second)
    val end = maxOf(first, second)
    val kept = mutableListOf(start)
    splitBetween(outline, start, end, kept)
    kept += end
    splitBetween(outline, end, start + outline.count, kept)
    return kept.map { Point(outline.x(it % outline.count) - 0.5, outline.y(it % outline.count) - 0.5) }
}

private fun farthestFrom(
    outline: Outline,
    from: Int,
): Int {
    val x = outline.x(from)
    val y = outline.y(from)
    var best = from
    var bestDistance = -1
    for (i in 0 until outline.count) {
        val away = outline.x(i) - x
        val down = outline.y(i) - y
        val distance = away * away + down * down
        if (distance > bestDistance) {
            bestDistance = distance
            best = i
        }
    }
    return best
}

private fun splitBetween(
    outline: Outline,
    start: Int,
    end: Int,
    kept: MutableList<Int>,
) {
    if (end - start < 2) return
    val count = outline.count
    val ax = outline.x(start % count)
    val ay = outline.y(start % count)
    val dx = outline.x(end % count) - ax
    val dy = outline.y(end % count) - ay
    val length = hypot(dx.toDouble(), dy.toDouble())
    var farthest = -1
    var distance = TOLERANCE * (if (length == 0.0) 1.0 else length)
    for (i in start + 1 until end) {
        val at = if (i >= count) i - count else i
        val px = outline.x(at) - ax
        val py = outline.y(at) - ay
        val away = if (length == 0.0) hypot(px.toDouble(), py.toDouble()) else abs(px * dy - py * dx).toDouble()
        if (away > distance) {
            distance = away
            farthest = i
        }
    }
    if (farthest != -1) {
        splitBetween(outline, start, farthest, kept)
        kept += farthest
        splitBetween(outline, farthest, end, kept)
    }
}
