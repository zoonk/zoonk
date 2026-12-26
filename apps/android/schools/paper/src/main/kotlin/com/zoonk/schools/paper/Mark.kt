package com.zoonk.schools.paper

import kotlin.math.hypot

private const val MAX_PIXELS = 4_000_000

/** [corners] are the top left, top right, bottom right and bottom left of the mark as it was printed. */
internal class Mark(
    val corners: List<Point>,
    val index: Int,
    val sureness: Double,
)

internal fun findMarks(
    book: PatternBook,
    image: GrayImage,
): List<Mark> {
    var small = image
    var scale = 1
    while (small.width * small.height > MAX_PIXELS) {
        small = halve(small)
        scale *= 2
    }
    val marks = mutableListOf<Mark>()
    walkOutlines(findDarkPixels(small), small.width, small.height) { outline ->
        for (guess in guessSquares(simplify(outline))) {
            val square = guess.map { (x, y) -> Point((x + 0.5) * scale - 0.5, (y + 0.5) * scale - 0.5) }
            if (isTaken(marks, square)) continue
            val corners = fitSquare(image, square) ?: continue
            readPattern(book, corners, image)?.let { keepBest(marks, it) }
        }
    }
    return marks
}

private fun isTaken(
    marks: List<Mark>,
    square: List<Point>,
) = marks.any { it.sureness > 0.8 && overlaps(it.corners, square) }

private fun keepBest(
    marks: MutableList<Mark>,
    mark: Mark,
) {
    val same = marks.indexOfFirst { overlaps(it.corners, mark.corners) }
    if (same == -1) {
        marks += mark
    } else if (mark.sureness > marks[same].sureness) {
        marks[same] = mark
    }
}

private fun overlaps(
    one: List<Point>,
    other: List<Point>,
): Boolean {
    val side = hypot(one[0].x - one[1].x, one[0].y - one[1].y)
    return distance(middle(one), middle(other)) < side / 2
}

private fun middle(corners: List<Point>) = Point(corners.sumOf { it.x } / corners.size, corners.sumOf { it.y } / corners.size)
