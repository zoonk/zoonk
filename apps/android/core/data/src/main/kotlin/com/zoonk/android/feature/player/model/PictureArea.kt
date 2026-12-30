package com.zoonk.android.feature.player.model

import androidx.compose.runtime.Immutable

/** A part of a picture, as shares of its whole width and height from its top left corner. */
@Immutable
data class PictureArea(
    val x: Float,
    val y: Float,
    val width: Float,
    val height: Float,
) {
    /** Where this part sits in the box [frame] fills, as shares of that box. */
    fun within(frame: PictureArea) =
        PictureArea(
            x = (x - frame.x) / frame.width,
            y = (y - frame.y) / frame.height,
            width = width / frame.width,
            height = height / frame.height,
        )

    /**
     * The most of this part that fills a box of another shape, [ratio] being its width over its height: its middle when it's
     * too wide, and its top when it's too tall, since a screen says what it is at its top. [pictureRatio] is the whole picture's.
     */
    fun croppedTo(
        ratio: Float,
        pictureRatio: Float,
    ): PictureArea {
        val wider = ratioIn(pictureRatio) / ratio
        if (wider <= 1) return copy(height = height * wider)
        val shown = width / wider
        return copy(x = x + (width - shown) / 2, width = shown)
    }

    /** This part's width over its height, in a picture of [pictureRatio]. */
    fun ratioIn(pictureRatio: Float): Float = pictureRatio * width / height

    companion object {
        val Whole = PictureArea(x = 0f, y = 0f, width = 1f, height = 1f)
    }
}
