package com.zoonk.schools.paper

import kotlin.math.ceil

private val CORNER_BOOK by lazy { PatternBook(CORNER_PATTERNS) }

/** One corner can be under a thumb. */
private const val MIN_CORNERS = 3

class FoundSheet(
    val code: SheetCode,
    val toPicture: PageMap,
)

class WrittenAnswer(
    val number: Int,
    /** What's in its box, cut out straight. */
    val picture: GrayImage,
)

class ReadSheet(
    val questions: List<ReadQuestion>,
    val written: List<WrittenAnswer>,
)

/** Which sheet is in the picture and where, or null while there's none to be sure of. */
fun findSheet(image: GrayImage): FoundSheet? {
    // Two of one corner means two sheets, and a guess between them could mix up two students.
    val found = findMarks(CORNER_BOOK, image).groupBy { it.index }.values.mapNotNull { it.singleOrNull() }
    if (found.size < MIN_CORNERS) return null
    return Paper.entries.firstNotNullOfOrNull { paper ->
        val frame = frameOf(paper)
        val toPicture = mapPage(frame.corners, found) ?: return@firstNotNullOfOrNull null
        // A code can be read as if it were on the other paper, where the bubbles would be off.
        readCode(image, frame.code, toPicture)?.takeIf { it.paper == paper }?.let { FoundSheet(it, toPicture) }
    }
}

fun readSheet(
    image: GrayImage,
    page: SheetPage,
    toPicture: PageMap,
): ReadSheet {
    val questions =
        if (page.bubbles.isEmpty()) emptyList() else readBubbles(image, page, alignRows(image, page.bubbles, toPicture), toPicture)
    return ReadSheet(questions, page.written.map { WrittenAnswer(it.number, cutOut(image, it.box, toPicture)) })
}

private const val CUT_PIXELS_PER_MM = 8

fun cutOut(
    image: GrayImage,
    box: Box,
    toPicture: PageMap,
): GrayImage {
    val width = Math.round(box.width * CUT_PIXELS_PER_MM).toInt()
    val height = Math.round(box.height * CUT_PIXELS_PER_MM).toInt()
    val data = ByteArray(width * height)
    for (y in 0 until height) {
        for (x in 0 until width) {
            val point = toPicture.at(box.x + (x + 0.5) / CUT_PIXELS_PER_MM, box.y + (y + 0.5) / CUT_PIXELS_PER_MM)
            data[y * width + x] = image.sampleAt(point.x, point.y).toInt().toByte()
        }
    }
    return GrayImage(data, width, height)
}

/** Shade changes slowly across a page, so each small square is judged against its own paper. */
private const val SQUARE = 24

/** The box's own printed edge, and what a tilted page lets in of it. */
private const val EDGE_SHARE = 0.08

/** How much darker than its paper a pixel is before it could be a pencil's. */
private const val DARKER = 0.14

/** A single letter covers far more than this. */
private const val LEAST_SHARE = 0.0004

/**
 * Whether anyone wrote in a box cut out of a sheet. It says no only to one that's clean: a doubt is somebody's answer until a person
 * looks at it.
 */
fun hasInk(image: GrayImage): Boolean {
    val edge = ceil(minOf(image.width, image.height) * EDGE_SHARE).toInt()
    var dark = 0
    var seen = 0
    for (top in edge until image.height - edge step SQUARE) {
        for (start in edge until image.width - edge step SQUARE) {
            val rows = top until minOf(top + SQUARE, image.height - edge)
            val columns = start until minOf(start + SQUARE, image.width - edge)
            val pixels = rows.flatMap { y -> columns.map { x -> image[y * image.width + x] } }
            val paper = pixels.sorted()[(pixels.size * 0.75).toInt()]
            dark += pixels.count { it < paper * (1 - DARKER) }
            seen += pixels.size
        }
    }
    return seen > 0 && dark.toDouble() / seen > LEAST_SHARE
}
