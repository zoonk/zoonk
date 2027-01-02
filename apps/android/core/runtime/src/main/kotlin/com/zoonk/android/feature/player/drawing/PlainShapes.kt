package com.zoonk.android.feature.player.drawing

import kotlin.math.abs

/**
 * A picture where it's only looked at, of a drawing whose [touchable] things can be moved somewhere. A handle isn't drawn,
 * nor is the card around a value that's set later on, which stays as plain words, so nobody takes either for something that answers.
 */
internal fun List<DrawnShape>.toPlain(touchable: Set<String>): List<DrawnShape> {
    val handles =
        filter { it.owner in touchable }
            .groupBy { it.owner }
            .filterValues { it.isHandle() }
            .keys

    return filter { shape ->
        val isCard = shape is DrawnShape.Box && shape.isCard && shape.owner in touchable
        shape.owner !in handles && !isCard
    }
}

/** A taller box is a place on the drawing, where things go, and not a card around a value. */
private const val TALLEST_CARD = 70f

private val DrawnShape.Box.isCard: Boolean
    get() = isPage && line?.dash == null && area.height <= TALLEST_CARD

/** Nothing of its own to show: a white disc with, at most, arrows on it. */
private fun List<DrawnShape>.isHandle(): Boolean {
    val boxes = filterIsInstance<DrawnShape.Box>()
    return boxes.any { it.isPage } && boxes.all { it.isRound } && all { it is DrawnShape.Box || it is DrawnShape.Outline }
}

private val DrawnShape.Box.isRound: Boolean
    get() = abs(area.width - area.height) < 2 && corners.distinct().size == 1 && corners.first() >= area.width / 2 - 1
