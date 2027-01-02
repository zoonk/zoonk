package com.zoonk.schools.paper

import kotlin.math.abs
import kotlin.math.hypot

private const val MIN_SIDE = 10
private const val MAX_STRETCH = 2.2

/**
 * Every place in an outline where a square's side could be: a straight piece with a corner at each end. One whole side is enough, so a
 * thumb over the others, or a dark sleeve joined to them, still leaves a guess. Corners go clockwise from the start of the side.
 */
internal fun guessSquares(outline: List<Point>): List<List<Point>> {
    val points = joinStraightPieces(outline)
    val count = points.size
    if (count < 4) return emptyList()
    if (count == 4) {
        val isSquare = points.indices.all { isCorner(points[(it + 3) % 4], points[it], points[(it + 1) % 4]) }
        return if (isSquare && distance(points[0], points[1]) >= MIN_SIDE) listOf(points) else emptyList()
    }
    return points.indices.flatMap {
        guessFromSide(points[(it + count - 1) % count], points[it], points[(it + 1) % count], points[(it + 2) % count])
    }
}

private fun guessFromSide(
    before: Point,
    start: Point,
    end: Point,
    after: Point,
): List<List<Point>> {
    val side = distance(start, end)
    if (side < MIN_SIDE || !isCorner(before, start, end) || !isCorner(start, end, after)) return emptyList()
    val left = distance(start, before)
    val right = distance(end, after)
    val leftFits = left < side * MAX_STRETCH && left * MAX_STRETCH > side
    val rightFits = right < side * MAX_STRETCH && right * MAX_STRETCH > side
    if (leftFits && rightFits && maxOf(left, right) < 1.35 * minOf(left, right)) return listOf(listOf(start, end, after, before))

    val other = if (leftFits || rightFits) maxOf(if (leftFits) left else 0.0, if (rightFits) right else 0.0) else side
    return setOf(side, other).map { depth ->
        listOf(start, end, along(end, depth, after), along(start, depth, before))
    }
}

private fun along(
    from: Point,
    length: Double,
    toward: Point,
): Point {
    val scale = length / distance(from, toward)
    return Point(from.x + (toward.x - from.x) * scale, from.y + (toward.y - from.y) * scale)
}

internal fun distance(
    a: Point,
    b: Point,
): Double = hypot(a.x - b.x, a.y - b.y)

private fun isCorner(
    before: Point,
    at: Point,
    after: Point,
) = cross(before, at, after) > abs(dot(before, at, after))

private fun cross(
    before: Point,
    at: Point,
    after: Point,
) = (at.x - before.x) * (after.y - at.y) - (at.y - before.y) * (after.x - at.x)

private fun dot(
    before: Point,
    at: Point,
    after: Point,
) = (at.x - before.x) * (after.x - at.x) + (at.y - before.y) * (after.y - at.y)

/** Undoes what blur and bent paper do: a corner cut into two small turns, a side with a kink. */
private fun joinStraightPieces(outline: List<Point>): List<Point> {
    val count = outline.size
    val sharp =
        outline.indices.mapNotNull { i ->
            val point = outline[i]
            val before = outline[(i + count - 1) % count]
            val next = outline[(i + 1) % count]
            val after = outline[(i + 2) % count]
            val earlier = outline[(i + count - 2) % count]
            when {
                isCutCorner(before, point, next, after) -> crossing(before, point, next, after) ?: point
                isCutCorner(earlier, before, point, next) -> null
                else -> point
            }
        }
    return sharp.filterIndexed { i, point ->
        val before = sharp[(i + sharp.size - 1) % sharp.size]
        val next = sharp[(i + 1) % sharp.size]
        val cross = cross(before, point, next)
        val dot = dot(before, point, next)
        val length = distance(before, next)
        !(dot > 0 && abs(cross) < 0.3 * dot && abs(cross) < 0.05 * length * length)
    }
}

private fun isCutCorner(
    before: Point,
    start: Point,
    end: Point,
    after: Point,
) = distance(start, end) * 4 < minOf(distance(before, start), distance(end, after))

private fun crossing(
    before: Point,
    start: Point,
    end: Point,
    after: Point,
): Point? {
    val ux = start.x - before.x
    val uy = start.y - before.y
    val vx = after.x - end.x
    val vy = after.y - end.y
    val cross = ux * vy - uy * vx
    if (abs(cross) < 0.3 * hypot(ux, uy) * hypot(vx, vy)) return null
    val scale = ((end.x - before.x) * vy - (end.y - before.y) * vx) / cross
    return Point(before.x + ux * scale, before.y + uy * scale)
}
