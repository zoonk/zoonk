package com.zoonk.schools.paper

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

enum class BubbleState { Doubtful, Empty, Filled }

class ReadBubble(
    /** From 0, clean paper, to 1, solid ink. The printed letter doesn't count. */
    val darkness: Double,
    val place: Point,
    val state: BubbleState,
)

class ReadQuestion(
    val number: Int,
    /** The one filled choice, counted from 0. Null when it's blank or a person has to look. */
    val answer: Int?,
    val bubbles: List<ReadBubble>,
    val isDoubtful: Boolean,
)

/** How dark a mark must be next to the sheet's usual one, since some children barely press. */
private const val FILLED_SHARE = 0.55
private const val MAX_FILLED = 0.24

/** What an eraser leaves, next to the mark that replaced it. */
private const val ERASED_SHARE = 0.5

/** A second mark by the same hand is nearly as dark as the first, stain or not. */
private const val SECOND_SHARE = 0.6

/** A mark can leave its circle a little. What's nearly as dark outside as in is a stain. */
private const val MAX_OUTSIDE = 0.6

/** Clean paper isn't even either. A mark any darker than its unevenness is never called empty. */
private const val NOISE_TIMES = 3
private const val MIN_EMPTY = 0.02
private const val MAX_EMPTY = 0.07

/** On a sheet marked more faintly than this, a row is blank only when it's far cleaner than a mark. */
private const val CLEAR_TIMES = 3
private const val BLANK_SHARE = 0.25

/**
 * With nothing on the sheet darker than this, nobody wrote on it. The faintest hand's darkest mark is half as dark again, and clean paper
 * stays under it in every photo of the bench.
 */
private const val UNTOUCHED = 0.04

/** Dark paper around a bubble can hide a faint mark inside it. */
private const val MAX_AROUND_BLANK = 0.04

private class Look(
    val darkness: Double,
    val isHidden: Boolean,
    val isMarkedAround: Boolean,
    val place: Point,
    val seen: Double,
)

private class Limits(
    val blank: Double,
    val empty: Double,
    val filled: Double,
)

internal fun readBubbles(
    image: GrayImage,
    page: SheetPage,
    aligned: List<AlignedRow>,
    toPicture: PageMap,
): List<ReadQuestion> {
    val inkShare = readInkShare(image, page.frame, toPicture)
    val looks = aligned.map { row -> row.spots.map { look(image, inkShare, it) } }

    // Where a whole row can't be seen, its column may be lined up one row off.
    val hidden = aligned.filterIndexed { row, _ -> looks[row].all { it.isHidden } }.map { it.column }.toSet()
    val marks = withoutLetters(looks.map { row -> row.map { it.darkness } })
    val everything = withoutLetters(looks.map { row -> row.map { it.seen } })
    val limits = limitsFor(marks)

    return page.bubbles.mapIndexed { row, question ->
        val isLost = aligned[row].isLost || aligned[row].column in hidden
        val states = looks[row].indices.map { stateOf(looks[row][it], it, marks[row], everything[row], limits, isLost) }
        val marked = states.indices.filter { states[it] == BubbleState.Filled }
        val isDoubtful = marked.size > 1 || BubbleState.Doubtful in states
        ReadQuestion(
            question.number,
            answer = if (isDoubtful) null else marked.firstOrNull(),
            bubbles = states.mapIndexed { i, state -> ReadBubble(marks[row][i], looks[row][i].place, state) },
            isDoubtful,
        )
    }
}

private fun stateOf(
    look: Look,
    choice: Int,
    marks: List<Double>,
    everything: List<Double>,
    limits: Limits,
    isLost: Boolean,
): BubbleState {
    val darkness = marks[choice]
    val all = everything[choice]
    val darkest = marks.max()
    if (isLost || look.isHidden || look.isMarkedAround) return BubbleState.Doubtful
    if (darkness >= limits.filled) return if (all - darkness > darkness * MAX_OUTSIDE) BubbleState.Doubtful else BubbleState.Filled

    // What's taken for a stain can hide a light mark beside it. So it only explains a bubble away next to a clear answer that's far
    // darker, and never makes a row blank.
    val isEmpty =
        if (darkest >= limits.filled) {
            darkness < maxOf(limits.empty, minOf(darkest * ERASED_SHARE, limits.filled)) && all < everything.max() * SECOND_SHARE
        } else {
            darkness <= limits.blank && all <= limits.blank && all - darkness <= MAX_AROUND_BLANK
        }
    return if (isEmpty) BubbleState.Empty else BubbleState.Doubtful
}

private fun limitsFor(levels: List<List<Double>>): Limits {
    val sorted = levels.flatten().sorted()
    if (sorted.last() <= UNTOUCHED) return Limits(UNTOUCHED, UNTOUCHED, UNTOUCHED * 1.5)

    // At least half the bubbles are empty, since a question has two or more.
    val noise = sorted[(sorted.size * 0.4).toInt()] - sorted[(sorted.size * 0.05).toInt()]
    val empty = (noise * NOISE_TIMES).coerceIn(MIN_EMPTY, MAX_EMPTY)
    val marks = levels.map { it.max() }.filter { it > empty }.sorted()
    val usual = if (marks.isEmpty()) 0.0 else marks[marks.size shr 1]
    val lightest = marks.getOrElse((marks.size * 0.1).toInt()) { 0.0 }
    return Limits(
        blank = if (usual > empty * CLEAR_TIMES) empty else minOf(lightest * BLANK_SHARE, empty),
        empty = empty,
        filled = maxOf(minOf(usual * FILLED_SHARE, MAX_FILLED), empty * 1.5),
    )
}

private const val LETTER_SPREAD = 0.03

/**
 * Most bubbles are empty, so a letter's low readings are the letter alone. Letters are about as dark as each other, which holds even when
 * a student marked one of them in every row.
 */
private fun withoutLetters(rows: List<List<Double>>): List<List<Double>> {
    val low =
        List(rows.maxOf { it.size }) { choice ->
            val seen = rows.mapNotNull { it.getOrNull(choice) }.sorted()
            seen[(seen.size * 0.25).toInt()]
        }
    val lightest = low.min()
    return rows.map { row -> row.mapIndexed { choice, value -> value - minOf(low[choice], lightest + LETTER_SPREAD) } }
}

private const val GRID_STEPS = 4
private const val GRID_WIDTH = 2 * GRID_STEPS + 1
private const val GRID_RADIUS = BUBBLE_RADIUS * 0.78
private const val RING = 16

private val IN_BUBBLE =
    List(GRID_WIDTH * GRID_WIDTH) {
        Point(
            (it % GRID_WIDTH - GRID_STEPS) / GRID_STEPS.toDouble() * GRID_RADIUS,
            (it / GRID_WIDTH - GRID_STEPS) / GRID_STEPS.toDouble() * GRID_RADIUS,
        )
    }.filter { (x, y) -> hypot(x, y) <= GRID_RADIUS }
private val ON_LINE = ring(BUBBLE_RADIUS)
private val AROUND = ring(BUBBLE_RADIUS + 0.75) + ring(BUBBLE_RADIUS + 1.15)

private fun ring(radius: Double) = List(RING) { Point(cos(2 * PI * it / RING) * radius, sin(2 * PI * it / RING) * radius) }

/** A circle drawn around a bubble, or a mark that missed it, asks for a person. */
private const val AROUND_DARKNESS = 0.3
private const val MAX_AROUND_SHARE = 0.4

/** Most of a bubble's own line must show, or it's hidden, folded or somewhere else. */
private const val MIN_LINE_SHARE = 0.7
private const val MIN_LINE_DARKNESS = 0.12

private fun look(
    image: GrayImage,
    inkShare: Double,
    spot: Spot,
): Look {
    val brightness = { (x, y): Point -> image.sampleAt(spot.inX(x, y), spot.inY(x, y)) }
    val around = AROUND.map(brightness)
    val paper = around.sorted()[(around.size * 0.7).toInt()]
    val reach = maxOf(paper * (1 - inkShare), 1.0)
    val darkness = { value: Double -> ((paper - value) / reach).coerceIn(0.0, 1.0) }
    val inside = IN_BUBBLE.map { darkness(brightness(it)) }
    val outside = around.map(darkness)
    val line = ON_LINE.map { darkness(brightness(it)) }
    val seen = inside.sum() / inside.size
    return Look(
        // A stain or a neighbor's long tick runs on outside the circle, and a mark mostly doesn't.
        darkness = seen - outside.sum() / outside.size,
        isHidden = line.shareOver(MIN_LINE_DARKNESS) < MIN_LINE_SHARE,
        isMarkedAround = outside.shareOver(AROUND_DARKNESS) > MAX_AROUND_SHARE,
        place = spot.middle,
        seen = seen,
    )
}

private fun List<Double>.shareOver(limit: Double) = count { it > limit }.toDouble() / size

private val INK_SPOTS = doubleArrayOf(0.2, 0.35, 0.5, 0.65, 0.8)

private fun readInkShare(
    image: GrayImage,
    frame: SheetFrame,
    toPicture: PageMap,
): Double {
    val shares =
        frame.corners.map { box ->
            val brightness = { across: Double, down: Double ->
                val (x, y) = toPicture.at(box.x + across * box.width, box.y + down * box.height)
                image.sampleAt(x, y)
            }
            val ink = INK_SPOTS.flatMap { listOf(brightness(it, 1 / 12.0), brightness(it, 11 / 12.0)) }
            val paper = INK_SPOTS.flatMap { listOf(brightness(it, -0.09), brightness(it, 1.09)) }
            median(ink) / maxOf(median(paper), 1.0)
        }
    return minOf(median(shares), 0.7)
}
