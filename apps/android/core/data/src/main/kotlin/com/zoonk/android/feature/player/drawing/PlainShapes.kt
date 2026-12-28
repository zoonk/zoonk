package com.zoonk.android.feature.player.drawing

import kotlin.math.abs

/**
 * A picture where it's only looked at, of a drawing whose [touchable] things can be moved somewhere. A handle isn't drawn, and the card
 * around a value that's set later on loses its line and stays as plain words, so nobody takes either for something that answers.
 */
internal fun List<DrawnShape>.toPlain(touchable: Set<String>): List<DrawnShape> {
    val handles =
        filter { it.owner in touchable }
            .groupBy { it.owner }
            .filterValues { it.isHandle() }
            .keys

    return filter { it.owner !in handles }.map { shape ->
        val isCard = shape is DrawnShape.Box && shape.isPage && shape.line?.dash == null && shape.owner in touchable
        if (isCard) shape.copy(line = null) else shape
    }
}

/** Nothing of its own to show: a white disc with, at most, arrows on it. */
private fun List<DrawnShape>.isHandle(): Boolean {
    val boxes = filterIsInstance<DrawnShape.Box>()
    return boxes.any { it.isPage } && boxes.all { it.isRound } && all { it is DrawnShape.Box || it is DrawnShape.Outline }
}

private val DrawnShape.Box.isRound: Boolean
    get() = abs(area.width - area.height) < 2 && corners.all { it >= area.width / 2 - 1 }
