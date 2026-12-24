package com.zoonk.schools.paper

import kotlin.math.ceil
import kotlin.math.floor

enum class Paper { A4, Letter }

/** Either [choices] to mark or, in [boxHeight] millimeters, room to write. */
class SheetQuestion(
    val number: Int,
    val choices: Int? = null,
    val boxHeight: Double? = null,
    /** Room for the question's own words, in millimeters. Without it, only the answer is printed. */
    val wordsHeight: Double? = null,
)

/** In millimeters from the page's top left, as everything about a page is. */
class Box(
    val x: Double,
    val y: Double,
    val width: Double,
    val height: Double,
)

/** The middle of each of a question's bubbles. */
class BubbleRow(
    val number: Int,
    val bubbles: List<Point>,
)

class WrittenBox(
    val number: Int,
    val box: Box,
)

/** What's on every page of one kind of paper. */
class SheetFrame internal constructor(
    val paper: Paper,
    val width: Double,
    val height: Double,
    val code: Box,
    /** Between the corner and the code: whose sheet it is. */
    val header: Box,
    val corners: List<Box>,
)

class SheetPage internal constructor(
    val page: Int,
    val frame: SheetFrame,
    val bubbles: List<BubbleRow>,
    val written: List<WrittenBox>,
)

internal const val BUBBLE_RADIUS = 2.4
internal const val CODE_COLUMNS = 14
internal const val CODE_ROWS = 12
internal const val ROW = 9.0
internal const val BUBBLE_STEP = 7.6

/** Far enough in for printers that can't reach a page's edge. */
private const val EDGE = 9.0
private const val CORNER = 10.0
private const val GAP = 4.0
private const val CODE_CELL = 1.8
private const val HEADER = CODE_ROWS * CODE_CELL
private const val BODY_TOP = EDGE + HEADER + 2 * GAP
private const val BODY_EDGE = EDGE + 3
private const val NUMBER_WIDTH = 9.0
private const val COLUMN_GAP = 10.0
private const val MAX_COLUMNS = 3
private const val BLOCK_GAP = 5.0

private class Placed {
    val bubbles = mutableListOf<BubbleRow>()
    val written = mutableListOf<WrittenBox>()
}

private class Cursor(
    val frame: SheetFrame,
) {
    val pages = mutableListOf(Placed())
    val bottom = frame.height - EDGE - CORNER - GAP
    var y = BODY_TOP

    fun startPage() {
        pages += Placed()
        y = BODY_TOP
    }
}

/**
 * As many pages as the questions need, and up to 60 short ones on a page. Whoever prints and whoever reads lay out the same questions,
 * so a printed sheet's layout never changes.
 */
fun layoutSheet(
    paper: Paper,
    questions: List<SheetQuestion>,
): List<SheetPage> {
    val frame = frameOf(paper)
    val blocks = splitBlocks(questions)
    val attempts = (1..MAX_COLUMNS).asSequence().map { placeBlocks(blocks, frame, it) }
    val placed = attempts.firstOrNull { it.size == 1 } ?: placeBlocks(blocks, frame, MAX_COLUMNS)
    return placed.mapIndexed { i, page -> SheetPage(i + 1, frame, page.bubbles, page.written) }
}

/** Questions with no words stand in columns together. Any other is a block of its own. */
private fun splitBlocks(questions: List<SheetQuestion>): List<List<SheetQuestion>> {
    val blocks = mutableListOf<MutableList<SheetQuestion>>()
    var isInColumns = false
    for (question in questions) {
        val fits = question.standsInColumn
        if (fits && isInColumns) blocks.last() += question else blocks += mutableListOf(question)
        isInColumns = fits
    }
    return blocks
}

private val SheetQuestion.standsInColumn get() = boxHeight == null && (wordsHeight ?: 0.0) == 0.0

private fun placeBlocks(
    blocks: List<List<SheetQuestion>>,
    frame: SheetFrame,
    columns: Int,
): List<Placed> {
    val cursor = Cursor(frame)
    for (block in blocks) if (block.first().standsInColumn) placeAnswers(cursor, block, columns) else placeOne(cursor, block.first())
    return cursor.pages
}

private fun placeAnswers(
    cursor: Cursor,
    questions: List<SheetQuestion>,
    columns: Int,
) {
    val width = NUMBER_WIDTH + BUBBLE_STEP * questions.maxOf { it.choices ?: 0 }
    val wide = columns * width + (columns - 1) * COLUMN_GAP
    val start = if (columns == 1) BODY_EDGE else (cursor.frame.width - wide) / 2
    var next = 0
    while (next < questions.size) {
        val left = questions.size - next
        val rows = minOf(floor((cursor.bottom - cursor.y) / ROW).toInt(), ceil(left.toDouble() / columns).toInt())
        if (rows < 1) {
            cursor.startPage()
            continue
        }
        questions.drop(next).take(rows * columns).forEachIndexed { i, question ->
            val x = start + i / rows * (width + COLUMN_GAP)
            cursor.pages.last().bubbles += bubbleRow(question, x + NUMBER_WIDTH, cursor.y + i % rows * ROW)
        }
        next += rows * columns
        cursor.y += rows * ROW + BLOCK_GAP
    }
}

private fun placeOne(
    cursor: Cursor,
    question: SheetQuestion,
) {
    val wordsHeight = maxOf(question.wordsHeight ?: 0.0, ROW)
    val height = wordsHeight + (question.boxHeight ?: 0.0)
    if (height > cursor.bottom - cursor.y) cursor.startPage()
    val width = cursor.frame.width - 2 * BODY_EDGE
    val page = cursor.pages.last()
    if (question.boxHeight != null) {
        page.written += WrittenBox(question.number, Box(BODY_EDGE, cursor.y + wordsHeight, width, question.boxHeight))
        cursor.y += height + BLOCK_GAP
    } else {
        val answers = (question.choices ?: 0) * BUBBLE_STEP
        page.bubbles += bubbleRow(question, BODY_EDGE + width - answers, cursor.y)
        cursor.y += height
    }
}

private fun bubbleRow(
    question: SheetQuestion,
    x: Double,
    y: Double,
) = BubbleRow(question.number, List(question.choices ?: 0) { Point(x + (it + 0.5) * BUBBLE_STEP, y + ROW / 2) })

internal fun frameOf(paper: Paper): SheetFrame {
    val (width, height) = if (paper == Paper.A4) 210.0 to 297.0 else 215.9 to 279.4
    val right = width - EDGE - CORNER
    val low = height - EDGE - CORNER
    val codeWidth = CODE_COLUMNS * CODE_CELL
    val codeX = right - GAP - codeWidth
    val headerX = EDGE + CORNER + GAP
    return SheetFrame(
        paper,
        width,
        height,
        code = Box(codeX, EDGE, codeWidth, HEADER),
        header = Box(headerX, EDGE, codeX - GAP - headerX, HEADER),
        corners = listOf(EDGE to EDGE, right to EDGE, right to low, EDGE to low).map { (x, y) -> Box(x, y, CORNER, CORNER) },
    )
}
