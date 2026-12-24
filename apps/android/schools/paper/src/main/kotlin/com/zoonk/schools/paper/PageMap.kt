package com.zoonk.schools.paper

/** From millimeters on the page to pixels in the picture. */
fun interface PageMap {
    fun at(
        x: Double,
        y: Double,
    ): Point
}

private class Bend(
    val perX: Point,
    val perY: Point,
    val shift: Point,
)

private val FLAT = Point(0.0, 0.0).let { Bend(it, it, it) }

/**
 * Each corner mark says where it is and also how it leans, so a curled page is mapped by a smooth surface that passes through all of
 * them (a bicubic Hermite patch), not as if it were flat.
 */
internal fun mapPage(
    corners: List<Box>,
    found: List<Mark>,
): PageMap? {
    val places = found.flatMap { cornersOf(corners[it.index]) }
    val seen = found.flatMap { it.corners }
    val flat = fitHomography(places, seen) ?: return null
    val back = fitHomography(seen, places) ?: return null
    val bends =
        corners.mapIndexed { index, box -> found.firstOrNull { it.index == index }?.let { bendAt(back, box, it) } ?: FLAT }
    val start = middle(corners[0])
    val end = middle(corners[2])
    val width = end.x - start.x
    val height = end.y - start.y

    return PageMap { x, y ->
        val across = ((x - start.x) / width).coerceIn(0.0, 1.0)
        val down = ((y - start.y) / height).coerceIn(0.0, 1.0)
        var shiftX = 0.0
        var shiftY = 0.0
        for (index in bends.indices) {
            val bend = bends[index]
            val isRight = index == 1 || index == 2
            val isLow = index >= 2
            val value = curveValue(across, isRight) * curveValue(down, isLow)
            val slopeX = curveSlope(across, isRight) * curveValue(down, isLow) * width
            val slopeY = curveValue(across, isRight) * curveSlope(down, isLow) * height
            shiftX += bend.shift.x * value + bend.perX.x * slopeX + bend.perY.x * slopeY
            shiftY += bend.shift.y * value + bend.perX.y * slopeX + bend.perY.y * slopeY
        }
        flat.map(x + shiftX, y + shiftY)
    }
}

private fun curveValue(
    t: Double,
    isEnd: Boolean,
) = if (isEnd) t * t * (1 + 2 * (1 - t)) else (1 - t) * (1 - t) * (1 + 2 * t)

private fun curveSlope(
    t: Double,
    isEnd: Boolean,
) = if (isEnd) -t * t * (1 - t) else t * (1 - t) * (1 - t)

private fun bendAt(
    back: Homography,
    box: Box,
    corner: Mark,
): Bend? {
    val own = fitHomography(cornersOf(box), corner.corners) ?: return null

    fun shiftAt(
        x: Double,
        y: Double,
    ): Point {
        val seen = own.map(x, y)
        val flat = back.map(seen.x, seen.y)
        return Point(flat.x - x, flat.y - y)
    }

    val (x, y) = middle(box)
    val reach = box.width / 2
    return Bend(
        perX = slope(shiftAt(x - reach, y), shiftAt(x + reach, y), box.width),
        perY = slope(shiftAt(x, y - reach), shiftAt(x, y + reach), box.width),
        shift = shiftAt(x, y),
    )
}

private fun slope(
    before: Point,
    after: Point,
    length: Double,
) = Point((after.x - before.x) / length, (after.y - before.y) / length)

private fun middle(box: Box) = Point(box.x + box.width / 2, box.y + box.height / 2)

private fun cornersOf(box: Box) = with(box) { listOf(Point(x, y), Point(x + width, y), Point(x + width, y + height), Point(x, y + height)) }

/** A place on the page and which way its millimeters run in the picture. */
internal class Spot(
    val across: Point,
    val down: Point,
    val middle: Point,
) {
    fun inX(
        x: Double,
        y: Double,
    ) = middle.x + across.x * x + down.x * y

    fun inY(
        x: Double,
        y: Double,
    ) = middle.y + across.y * x + down.y * y
}

private const val SPOT_REACH = 3.0

internal fun spotAt(
    toPicture: PageMap,
    x: Double,
    y: Double,
) = Spot(
    across = slope(toPicture.at(x - SPOT_REACH, y), toPicture.at(x + SPOT_REACH, y), 2 * SPOT_REACH),
    down = slope(toPicture.at(x, y - SPOT_REACH), toPicture.at(x, y + SPOT_REACH), 2 * SPOT_REACH),
    middle = toPicture.at(x, y),
)
