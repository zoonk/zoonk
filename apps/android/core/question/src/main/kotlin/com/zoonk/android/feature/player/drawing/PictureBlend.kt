package com.zoonk.android.feature.player.drawing

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.lerp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.util.lerp

/**
 * One picture on its way [to] another: a shape with the same id in both moves, grows and changes color, and the rest fades. Words
 * never sit on other words, so old ones leave before new ones come.
 */
class PictureBlend(
    private val from: List<DrawnShape>,
    private val to: List<DrawnShape>,
) {
    private val parts: List<Part> = pair()

    fun at(progress: Float): List<DrawnShape> =
        when {
            progress <= 0f -> from
            progress >= 1f -> to
            else -> parts.mapNotNull { it.at(progress) }
        }

    private fun pair(): List<Part> {
        val old = from.associateBy(DrawnShape::id)
        val places = to.withIndex().associate { (index, shape) -> shape.id to index }
        val gone = HashMap<Int, MutableList<Part>>()
        var under = BEHIND_ALL
        from.forEach { shape ->
            val place = places[shape.id]
            if (place != null) under = place else gone.getOrPut(under) { mutableListOf() } += Part.Leaving(shape, LEAVES_EARLY)
        }
        return buildList {
            addAll(gone[BEHIND_ALL].orEmpty())
            to.forEachIndexed { index, shape ->
                val was = old[shape.id]
                when {
                    was == null -> {
                        add(Part.Arriving(shape) { it })
                    }

                    was.becomes(shape) -> {
                        add(if (was == shape) Part.Still(shape) else Part.Moving(was, shape))
                    }

                    was is DrawnShape.Words || shape is DrawnShape.Words -> {
                        add(Part.Leaving(was, WORDS_LEAVE))
                        add(Part.Arriving(shape) { ((it - WORDS_WAIT) / (1 - WORDS_WAIT)).coerceAtLeast(0f) })
                    }

                    // The new one comes over the old, which leaves once it's covered.
                    else -> {
                        add(Part.Melting(was))
                        add(Part.Arriving(shape) { (it * 2).coerceAtMost(1f) })
                    }
                }
                addAll(gone[index].orEmpty())
            }
        }
    }

    private sealed interface Part {
        fun at(progress: Float): DrawnShape?

        class Still(
            private val shape: DrawnShape,
        ) : Part {
            override fun at(progress: Float) = shape
        }

        class Moving(
            private val from: DrawnShape,
            private val to: DrawnShape,
        ) : Part {
            override fun at(progress: Float) = between(from, to, progress)
        }

        class Leaving(
            private val shape: DrawnShape,
            private val speed: Float,
        ) : Part {
            override fun at(progress: Float) = shape.faded(1 - progress * speed)
        }

        class Melting(
            private val shape: DrawnShape,
        ) : Part {
            override fun at(progress: Float) = shape.faded(((1 - progress) * 2).coerceAtMost(1f))
        }

        class Arriving(
            private val shape: DrawnShape,
            private val shown: (Float) -> Float,
        ) : Part {
            override fun at(progress: Float) = shape.faded(shown(progress))
        }
    }

    private companion object {
        const val BEHIND_ALL = -1
        const val LEAVES_EARLY = 2f
        const val WORDS_LEAVE = 2.5f
        const val WORDS_WAIT = 0.4f
    }
}

private val AMOUNT = Regex("""^\D{0,12}\d[\d.,]*\D{0,8}$""")

/** Whether one turns into the other by moving, growing and changing color. A count on its way to another only changes its number. */
private fun DrawnShape.becomes(next: DrawnShape): Boolean =
    when (this) {
        is DrawnShape.Box -> {
            next is DrawnShape.Box
        }

        is DrawnShape.Image -> {
            next is DrawnShape.Image && icon == next.icon
        }

        is DrawnShape.Outline -> {
            next is DrawnShape.Outline && steps.letters == next.steps.letters && steps.numbers.size == next.steps.numbers.size
        }

        is DrawnShape.Words -> {
            next is DrawnShape.Words && (text == next.text || (AMOUNT.matches(text) && AMOUNT.matches(next.text)))
        }
    }

private fun DrawnShape.faded(share: Float): DrawnShape? {
    if (share <= 0f) return null
    if (share >= 1f) return this
    val faded = frame.copy(opacity = frame.opacity * share)
    return when (this) {
        is DrawnShape.Box -> copy(frame = faded)
        is DrawnShape.Image -> copy(frame = faded)
        is DrawnShape.Outline -> copy(frame = faded)
        is DrawnShape.Words -> copy(frame = faded)
    }
}

private fun between(
    from: DrawnShape,
    to: DrawnShape,
    t: Float,
): DrawnShape {
    val frame = frameBetween(from.frame, to.frame, t)
    return when (to) {
        is DrawnShape.Box -> {
            from as DrawnShape.Box
            to.copy(
                frame = frame,
                area = lerp(from.area, to.area, t),
                corners = to.corners.indices.map { lerp(from.corners[it], to.corners[it], t) },
                fill = colorBetween(from.fill, to.fill, t),
                line = lineBetween(from.line, to.line, t),
            )
        }

        is DrawnShape.Image -> {
            to.copy(frame = frame, area = lerp((from as DrawnShape.Image).area, to.area, t))
        }

        is DrawnShape.Outline -> {
            from as DrawnShape.Outline
            to.copy(
                frame = frame,
                steps = stepsBetween(from.steps, to.steps, t),
                fill = colorBetween(from.fill, to.fill, t),
                line = lineBetween(from.line, to.line, t),
            )
        }

        is DrawnShape.Words -> {
            from as DrawnShape.Words
            to.copy(
                frame = frame,
                text = if (t < HALFWAY) from.text else to.text,
                left = lerp(from.left, to.left, t),
                baseline = lerp(from.baseline, to.baseline, t),
                width = lerp(from.width, to.width, t),
                size = lerp(from.size, to.size, t),
                color = colorBetween(from.color, to.color, t),
                halo = lineBetween(from.halo, to.halo, t),
            )
        }
    }
}

private fun stepsBetween(
    from: OutlineSteps,
    to: OutlineSteps,
    t: Float,
): OutlineSteps =
    if (from ===
        to
    ) {
        to
    } else {
        OutlineSteps(to.letters, FloatArray(to.numbers.size) { lerp(from.numbers[it], to.numbers[it], t) })
    }

private fun frameBetween(
    from: ShapeFrame,
    to: ShapeFrame,
    t: Float,
): ShapeFrame {
    if (from == to) return to
    val (oldPivot, newPivot) = from.pivot to to.pivot
    val (oldClip, newClip) = from.clip to to.clip
    return ShapeFrame(
        opacity = lerp(from.opacity, to.opacity, t),
        turn = lerp(from.turn, to.turn, t),
        pivot = if (oldPivot != null && newPivot != null) lerp(oldPivot, newPivot, t) else newPivot,
        clip = if (oldClip != null && newClip != null) spotBetween(oldClip, newClip, t) else newClip,
    )
}

private fun spotBetween(
    from: Spot,
    to: Spot,
    t: Float,
) = Spot(lerp(from.area, to.area, t), lerp(from.round, to.round, t))

/** A color coming from nothing fades in as itself. */
private fun colorBetween(
    from: Color?,
    to: Color?,
    t: Float,
): Color? {
    if (from == to || (from == null && to == null)) return to
    val old = from ?: to!!.copy(alpha = 0f)
    val new = to ?: old.copy(alpha = 0f)
    return Color(
        lerp(old.red, new.red, t),
        lerp(old.green, new.green, t),
        lerp(old.blue, new.blue, t),
        lerp(old.alpha, new.alpha, t),
    )
}

private fun lineBetween(
    from: DrawnLine?,
    to: DrawnLine?,
    t: Float,
): DrawnLine? {
    if (from == to) return to
    val color = colorBetween(from?.color, to?.color, t) ?: return null
    return (to ?: from)?.copy(color = color, width = lerp((from ?: to)!!.width, (to ?: from)!!.width, t))
}

private const val HALFWAY = 0.5f

/** How far along [stops] a finger at [point] is, such as 2.4: between the third and the fourth. */
fun placeAlong(
    stops: List<Offset>,
    point: Offset,
): Float {
    var nearest = 0f
    var distance = Float.POSITIVE_INFINITY
    for (index in 0 until stops.lastIndex) {
        val way = stops[index + 1] - stops[index]
        val passed = point - stops[index]
        val length = way.getDistanceSquared().takeIf { it > 0 } ?: 1f
        val share = ((passed.x * way.x + passed.y * way.y) / length).coerceIn(0f, 1f)
        val away = (passed - way * share).getDistance()
        if (away < distance) {
            distance = away
            nearest = index + share
        }
    }
    return nearest
}

/** The point [at] a place along [stops], as [placeAlong] counts them. */
fun pointAlong(
    stops: List<Offset>,
    at: Float,
): Offset {
    val index = at.toInt().coerceIn(0, (stops.lastIndex - 1).coerceAtLeast(0))
    return lerp(stops[index], stops[(index + 1).coerceAtMost(stops.lastIndex)], at - index)
}
