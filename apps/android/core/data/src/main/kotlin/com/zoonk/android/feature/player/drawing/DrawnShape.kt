package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Immutable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color

enum class LineCap { Butt, Round, Square }

enum class LineJoin { Bevel, Miter, Round }

enum class WordsFace { Mono, Serif, Text }

@Immutable
data class DrawnLine(
    val color: Color,
    val width: Float,
    val dash: List<Float>? = null,
    val cap: LineCap = LineCap.Butt,
    val join: LineJoin = LineJoin.Miter,
)

/** [turn] in degrees, clockwise, around [pivot] or the shape's middle; [clip] cuts it off without turning with it. */
@Immutable
data class ShapeFrame(
    val opacity: Float = 1f,
    val turn: Float = 0f,
    val pivot: Offset? = null,
    val clip: Spot? = null,
)

/** One shape of a picture, by day or by night. The same [id] in two pictures is the same thing. */
@Immutable
sealed interface DrawnShape {
    val id: String

    /** Left out where the drawing is small. */
    val detail: Boolean
    val frame: ShapeFrame

    data class Box(
        override val id: String,
        override val detail: Boolean = false,
        override val frame: ShapeFrame = ShapeFrame(),
        val area: Rect,
        /** From the top left, clockwise. */
        val corners: List<Float>,
        val fill: Color? = null,
        val line: DrawnLine? = null,
        /** Filled with the page's own color, as a card on the drawing is. */
        val isPage: Boolean = false,
    ) : DrawnShape

    data class Outline(
        override val id: String,
        override val detail: Boolean = false,
        override val frame: ShapeFrame = ShapeFrame(),
        val steps: OutlineSteps,
        val fill: Color? = null,
        val line: DrawnLine? = null,
    ) : DrawnShape

    data class Image(
        override val id: String,
        override val detail: Boolean = false,
        override val frame: ShapeFrame = ShapeFrame(),
        val area: Rect,
        val icon: String,
        val gray: Boolean = false,
    ) : DrawnShape

    /** [width] is what the server measured; words that come out narrower sit at [anchor] of it, from 0 at its start to 1. */
    data class Words(
        override val id: String,
        override val detail: Boolean = false,
        override val frame: ShapeFrame = ShapeFrame(),
        val text: String,
        val left: Float,
        val baseline: Float,
        val width: Float,
        val size: Float,
        val weight: Int,
        val face: WordsFace = WordsFace.Text,
        val anchor: Float = 0f,
        val underline: Boolean = false,
        val color: Color?,
        val halo: DrawnLine? = null,
    ) : DrawnShape
}

/** The thing a shape is part of, which a move names. */
val DrawnShape.owner: String get() = id.substringBefore('/')

/** An SVG path of absolute `M`, `L`, `C` and `Z` steps: their [letters], and every number in order. */
@Immutable
class OutlineSteps(
    val letters: String,
    val numbers: FloatArray,
) {
    companion object {
        fun read(outline: String): OutlineSteps {
            val letters = StringBuilder()
            val numbers = ArrayList<Float>()
            var start = -1
            for (at in 0..outline.length) {
                val letter = outline.getOrElse(at) { ' ' }
                val inNumber = letter.isDigit() || letter == '-' || letter == '.'
                if (inNumber && start < 0) start = at
                if (!inNumber && start >= 0) {
                    numbers += outline.substring(start, at).toFloat()
                    start = -1
                }
                if (letter.isLetter()) letters.append(letter)
            }
            return OutlineSteps(letters.toString(), numbers.toFloatArray())
        }
    }
}
