package com.zoonk.android.feature.activities.geometry

import com.zoonk.android.feature.activities.PlaceOrientation
import com.zoonk.android.feature.activities.SnapRange
import com.zoonk.android.feature.activities.clamp
import com.zoonk.android.feature.activities.snapToStep
import com.zoonk.android.ui.components.niceTicks
import com.zoonk.api.models.PlayableLibraryStepActivityContentLineCrossingFieldsShift.Direction
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

internal data class Line(
    val intercept: Double,
    val slope: Double,
) {
    fun yAt(x: Double) = intercept + slope * x
}

internal enum class Change { Down, Same, Up }

/** Main's `LineSlide`: the shifts a line's handle can take, as [offsets] and as a [range], and where the handle sits [at] each. */
internal class LineSlide(
    val offsets: List<Double>,
    val range: SnapRange,
    val at: (Double) -> Vec,
)

/** Main's `ChartDomain`: the chart's span, from its bottom left [min] to its top right [max]. */
internal data class ChartDomain(
    val min: Vec,
    val max: Vec,
)

/** Main's `chartSlides`: the chart's [domain] and each line's slide, in the lines' order. */
internal class ChartSlides(
    val domain: ChartDomain,
    val slides: List<LineSlide>,
) {
    val xTicks = niceTicks(domain.min.x..domain.max.x)
    val yTicks = niceTicks(domain.min.y..domain.max.y)
}

/** Main's `line-crossing-model.ts` with core's `shiftLine` and `crossing`. Offsets are right or up when positive. */
internal object LineCrossingModel {
    fun axis(direction: Direction): PlaceOrientation =
        if (direction == Direction.LEFT || direction == Direction.RIGHT) PlaceOrientation.Horizontal else PlaceOrientation.Vertical

    fun offset(
        direction: Direction,
        amount: Double,
    ): Double = if (direction == Direction.RIGHT || direction == Direction.UP) amount else -amount

    fun direction(
        offset: Double,
        axis: PlaceOrientation,
    ): Direction =
        when (axis) {
            PlaceOrientation.Horizontal -> if (offset > 0) Direction.RIGHT else Direction.LEFT
            PlaceOrientation.Vertical -> if (offset > 0) Direction.UP else Direction.DOWN
        }

    fun moved(
        line: Line,
        offset: Double,
        axis: PlaceOrientation,
    ): Line =
        when (axis) {
            PlaceOrientation.Vertical -> line.copy(intercept = line.intercept + offset)
            PlaceOrientation.Horizontal -> line.copy(intercept = line.intercept - line.slope * offset)
        }

    /** Where two lines cross; the origin for parallel lines, which never do. */
    fun crossing(
        first: Line,
        second: Line,
    ): Vec {
        if (abs(first.slope - second.slope) <= FLOAT_SLACK * max(1.0, abs(second.slope))) return Vec(0.0, 0.0)
        val x = (second.intercept - first.intercept) / (first.slope - second.slope)
        return Vec(x, first.yAt(x))
    }

    fun range(amount: Double) = SnapRange(min = -amount * 2, max = amount * 2, step = amount / STEPS_PER_SHIFT)

    /**
     * Main's `chartDomain`: from the origin to past every crossing the learner can reach, reaching below zero
     * only as far as it takes for the resting and the right crossings to sit inside the handles' margin, with
     * room to spare. [real] is each line's real move.
     */
    private fun domain(
        amount: Double,
        axis: PlaceOrientation,
        lines: List<Line>,
        real: List<Double>,
    ): ChartDomain {
        val (first, second) = lines
        val reach = range(amount).max
        val reachable =
            listOf(-reach, 0.0, reach).flatMap { offset ->
                listOf(crossing(moved(first, offset, axis), second), crossing(first, moved(second, offset, axis)))
            }
        val kept = listOf(crossing(first, second), crossing(moved(first, real[0], axis), moved(second, real[1], axis)))
        val upper = Vec(reachable.maxOf { it.x } * HEADROOM, maxOf(reachable.maxOf { it.y }, first.intercept, second.intercept) * HEADROOM)
        return ChartDomain(Vec(lowerBound(kept.minOf { it.x }, upper.x), lowerBound(kept.minOf { it.y }, upper.y)), upper)
    }

    private fun lowerBound(
        lowest: Double,
        upper: Double,
    ) = min(0.0, (lowest - KEPT_MARGIN * upper) / (1 - KEPT_MARGIN))

    fun slides(
        amount: Double,
        axis: PlaceOrientation,
        lines: List<Line>,
        real: List<Double>,
        plot: Vec = Vec(192.0, 192.0),
    ): ChartSlides {
        val domain = domain(amount, axis, lines, real)
        val origin = crossing(lines[0], lines[1])
        val answer = crossing(moved(lines[0], real[0], axis), moved(lines[1], real[1], axis))
        val candidates =
            lines.mapIndexed { index, line ->
                val other = lines[1 - index]
                val options = slidesForLine(amount, axis, line, domain, origin, plot)
                val crossings = options.first().offsets.map { crossing(moved(line, it, axis), other) }
                options.map { Option(it, real[index], crossings) }
            }
        val size = Vec(domain.max.x - domain.min.x, domain.max.y - domain.min.y)
        val pairs = candidates[0].flatMap { first -> candidates[1].map { second -> first to second } }
        val best = pairs.minBy { (first, second) -> pairCost(first, second, size, answer) }
        return ChartSlides(domain, listOf(best.first.slide, best.second.slide))
    }

    /** Main's `restoredOffset`: a saved answer keeps only its direction, so its line goes as far as the real move, or the furthest allowed stop that way. */
    fun restoredOffset(
        amount: Double,
        direction: Direction,
        range: SnapRange,
    ) = clamp(offset(direction, amount), range.min, range.max)

    /** The part of a line inside the chart, from its left end. */
    fun segment(
        line: Line,
        domain: ChartDomain,
    ): Pair<Vec, Vec> {
        val (start, end) = spanInside(line, domain.min, domain.max) ?: (0.0 to 0.0)
        return Vec(start, line.yAt(start)) to Vec(end, line.yAt(end))
    }

    private class Option(
        val slide: LineSlide,
        real: Double,
        val crossings: List<Vec>,
    ) {
        val rest = slide.at(0.0)
        val answer = slide.at(real)
        val stops = slide.offsets.partition { it in min(0.0, real)..max(0.0, real) }
        val onWay = stops.first.map(slide.at)
        val otherStops = stops.second.map(slide.at)
    }

    private data class Cost(
        val overlap: Double,
        val onWay: Int,
        val other: Int,
        val crossings: Int,
    ) : Comparable<Cost> {
        override fun compareTo(other: Cost) = compareValuesBy(this, other, Cost::overlap, Cost::onWay, Cost::other, Cost::crossings)
    }

    /** Main's pairCost prioritizes the resting and answer screens, then the path to the answer. */
    private fun pairCost(
        a: Option,
        b: Option,
        size: Vec,
        answer: Vec,
    ): Cost {
        fun distance(
            first: Vec,
            second: Vec,
        ) = hypot((first.x - second.x) / size.x, (first.y - second.y) / size.y)

        fun overlap(
            first: Vec,
            second: Vec,
            gap: Double,
        ) = max(0.0, gap - distance(first, second))

        fun near(
            stops: List<Vec>,
            point: Vec,
            gap: Double,
        ) = stops.count { distance(it, point) < gap }
        return Cost(
            overlap(a.rest, b.rest, HANDLES_APART) + overlap(a.answer, b.answer, HANDLES_APART) + overlap(a.answer, answer, CROSSING_GAP) +
                overlap(b.answer, answer, CROSSING_GAP),
            near(a.onWay, b.rest, HANDLES_APART) + near(b.onWay, a.rest, HANDLES_APART),
            near(a.otherStops, b.rest, HANDLES_APART) + near(b.otherStops, a.rest, HANDLES_APART),
            near(a.crossings, b.rest, CROSSING_GAP) + near(b.crossings, a.rest, CROSSING_GAP),
        )
    }

    private fun slidesForLine(
        amount: Double,
        axis: PlaceOrientation,
        line: Line,
        domain: ChartDomain,
        crossing: Vec,
        plot: Vec,
    ): List<LineSlide> {
        val size = Vec(domain.max.x - domain.min.x, domain.max.y - domain.min.y)
        val radius = kotlin.math.ceil(HANDLE_RADIUS + HANDLE_STROKE / 2)
        val low = Vec(domain.min.x + size.x * radius / plot.x, domain.min.y + size.y * radius / plot.y)
        val high = Vec(domain.max.x - size.x * radius / plot.x, domain.max.y - size.y * radius / plot.y)
        val full = range(amount)
        val count = ((full.max - full.min) / full.step).roundToInt() + 1
        val offsets =
            (0 until count)
                .map { snapToStep(full.min + it * full.step, full) }
                .filter { spanInside(moved(line, it, axis), low, high) != null }
        val visible = spanInside(line, domain.min, domain.max) ?: (0.0 to 0.0)
        val (from, to) = spanInside(line, low, high) ?: visible
        val along = { share: Double -> clamp(visible.first + (visible.second - visible.first) * share, from, to) }
        val isClear = { x: Double -> hypot((x - crossing.x) / size.x, (line.yAt(x) - crossing.y) / size.y) >= CROSSING_GAP }
        return HANDLE_SHARES.map(along).filter(isClear).ifEmpty { listOf(along(HANDLE_SHARE)) }.distinct().map { homeX ->
            LineSlide(offsets, SnapRange(offsets.min(), offsets.max(), full.step)) { offset ->
                val shifted = moved(line, offset, axis)
                val preferred = if (axis == PlaceOrientation.Horizontal) homeX + offset else homeX
                val x = spanInside(shifted, low, high)?.let { (start, end) -> clamp(preferred, start, end) } ?: preferred
                Vec(clamp(x, low.x, high.x), clamp(shifted.yAt(x), low.y, high.y))
            }
        }
    }

    private fun spanInside(
        line: Line,
        low: Vec,
        high: Vec,
    ): Pair<Double, Double>? {
        if (line.slope == 0.0) return (low.x to high.x).takeIf { line.intercept in low.y..high.y }
        val atLow = (low.y - line.intercept) / line.slope
        val atHigh = (high.y - line.intercept) / line.slope
        val from = max(low.x, min(atLow, atHigh))
        val to = min(high.x, max(atLow, atHigh))
        return (from to to).takeIf { from <= to }
    }

    fun change(
        before: Double,
        after: Double,
    ): Change {
        val slack = max(abs(before), 1.0) * RELATIVE_SLACK
        return when {
            abs(after - before) <= slack -> Change.Same
            after > before -> Change.Up
            else -> Change.Down
        }
    }

    private const val HEADROOM = 1.25
    private const val HANDLE_SHARE = 0.82
    private const val HANDLE_SHARE_STEPS = 20
    private const val HANDLES_APART = 0.2

    const val HANDLE_RADIUS = 14
    const val HANDLE_STROKE = 2.5
    private const val CROSSING_GAP = 0.135
    private const val KEPT_MARGIN = 0.16
    private val HANDLE_SHARES =
        (0..HANDLE_SHARE_STEPS).map { it.toDouble() / HANDLE_SHARE_STEPS }.sortedBy { abs(it - HANDLE_SHARE) }
    private const val STEPS_PER_SHIFT = 4
    private const val RELATIVE_SLACK = 1e-9
    private const val FLOAT_SLACK = 1e-9
}
