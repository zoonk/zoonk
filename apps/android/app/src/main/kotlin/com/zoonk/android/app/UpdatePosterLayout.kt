package com.zoonk.android.app

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size

/**
 * The title's halves as the translation orders them, the marked one in the accent color. Each half starts a line of its
 * own. `<em>` marks the colored half, as in the public site's headlines.
 */
internal class UpdatePosterTitle(
    marked: String,
) {
    data class Half(
        val words: List<String>,
        val isAccent: Boolean,
    )

    data class Line(
        val text: String,
        val isAccent: Boolean,
    )

    val halves: List<Half> =
        marked
            .split("<em>")
            .flatMapIndexed { index, opened ->
                opened.split("</em>").mapIndexed { place, part ->
                    Half(part.unbrokenWords(), isAccent = index > 0 && place == 0)
                }
            }.filter { it.words.isNotEmpty() }

    val spoken: String get() = halves.joinToString(" ") { it.words.joinToString(" ") }

    /** Fills each line with whole words; [width] measures text set at a size of 1. */
    fun lines(
        room: Float,
        width: (String) -> Float,
    ): List<Line> =
        halves.flatMap { half ->
            val lines = mutableListOf<String>()
            half.words.forEach { word ->
                val longer = lines.lastOrNull()?.let { "$it $word" }
                if (longer != null && width(longer) <= room) lines[lines.lastIndex] = longer else lines += word
            }
            lines.map { Line(it, half.isAccent) }
        }

    /**
     * As large as the screen has room for: one line a half while that stays large enough to read at the learner's text
     * size, else wrapped between words.
     */
    fun size(
        room: Float,
        height: Float,
        textScale: Float,
        width: (String) -> Float,
    ): Float {
        val base = minOf(room * 0.15f, 104f)
        val wanted = maxOf(base, minOf(base * textScale, 74f))
        val fitsWhole = room / halves.maxOf { width(it.words.joinToString(" ")) }
        val fitsWord = room / halves.flatMap { it.words }.maxOf(width)
        var size = minOf(wanted, if (fitsWhole >= minOf(40 * textScale, wanted)) fitsWhole else fitsWord)
        while (size > 20 && height(size, room, width) > height) size -= 1
        return size
    }

    fun height(
        size: Float,
        room: Float,
        width: (String) -> Float,
    ): Float = lines(room / size, width).size * size * LINE_HEIGHT

    companion object {
        const val LINE_HEIGHT = 1.02f
    }
}

/** What a line holds whole: a word, with a one- or two-letter word before it ("à jour"), which never ends a line. */
private fun String.unbrokenWords(): List<String> =
    split(' ').filter { it.isNotBlank() }.fold(emptyList()) { words, word ->
        val last = words.lastOrNull()
        if (last != null && last.substringAfterLast(' ').length <= 2) words.dropLast(1) + "$last $word" else words + word
    }

/**
 * Where the title, the buddy and the button stand, in dp inside the safe area. The button is always whole; the title
 * shrinks before the buddy loses its room. The same numbers as the Apple app's `UpdatePosterLayout`.
 */
internal class UpdatePosterLayout(
    measured: Size,
    insets: Rect,
    /** Where an unfolded book's fold starts and ends. */
    fold: ClosedFloatingPointRange<Float>?,
    title: UpdatePosterTitle,
    textScale: Float,
    buddy: Size,
    titleWidth: (String) -> Float,
    buttonWidth: Float,
) {
    val title: Rect
    val titleSize: Float
    val centersTitle: Boolean
    val buddy: Rect
    val button: Rect
    val buttonTextSize: Float

    init {
        // A window that opens or resizes measures nothing for a frame.
        val size = Size(maxOf(measured.width, 160f), maxOf(measured.height, 160f))
        val windowWidth = size.width + insets.left + insets.right
        val windowHeight = size.height + insets.top + insets.bottom
        val isLarge = minOf(windowWidth, windowHeight) >= 600
        val isBeside = fold != null || windowWidth > windowHeight * 1.1f
        val column: ClosedFloatingPointRange<Float>
        val side: ClosedFloatingPointRange<Float>

        if (fold != null) {
            column = 24f..(fold.start - 24)
            side = (fold.endInclusive + 24)..(size.width - 24)
        } else if (isBeside) {
            val margin = maxOf(20f, windowWidth * 0.06f - insets.left)
            column = margin..(margin + windowWidth * 0.44f)
            side = (size.width - margin - windowWidth * 0.36f)..(size.width - margin)
        } else {
            column = (if (isLarge) 40f else 20f)..(size.width - if (isLarge) 40 else 12)
            side = 16f..(size.width - 16)
        }

        val buttonSpan = minOf(side.endInclusive - side.start, 460f)
        val center = (side.start + side.endInclusive) / 2
        buttonTextSize = minOf((if (isLarge) 20 else 18) * textScale, 49f, (buttonSpan - 32) / buttonWidth)
        val buttonHeight = maxOf(if (isLarge) 60f else 56f, buttonTextSize * 1.3f + 16)
        val foot = if (isLarge) windowHeight * (if (isBeside) 0.13f else 0.08f) else 24f
        val buttonBottom = size.height - maxOf(6f, foot - insets.bottom)
        button = Rect(center - buttonSpan / 2, buttonBottom - buttonHeight, center + buttonSpan / 2, buttonBottom)

        val room = column.endInclusive - column.start
        val top =
            if (isBeside) {
                16f
            } else if (isLarge) {
                86f
            } else {
                minOf(25f, size.height * 0.03f)
            }
        val titleRoom =
            if (isBeside) size.height - 2 * top else button.top - top - maxOf(48f, minOf(150f, size.height * 0.24f))
        titleSize = title.size(room, titleRoom, textScale, titleWidth)
        val titleHeight = title.height(titleSize, room, titleWidth)
        val titleTop = if (isBeside) (size.height - titleHeight) / 2 else top
        this.title = Rect(column.start, titleTop, column.endInclusive, titleTop + titleHeight)
        centersTitle = isLarge && !isBeside

        val ceiling = if (isBeside) 0f else this.title.bottom
        val sides = if (isBeside) 2 * minOf(center - column.endInclusive, size.width - center) else size.width - 72
        val shape = buddy.width / buddy.height
        val tall =
            minOf(
                (button.top - ceiling) * if (isBeside && !isLarge) 0.94f else 0.84f,
                sides / shape,
                if (isBeside) 620f else minOf(620f, size.width * 1.12f),
            ).coerceAtLeast(0f)
        val feet = button.top + tall * SHADOW
        this.buddy = Rect(center - tall * shape / 2, feet - tall, center + tall * shape / 2, feet)
    }

    private companion object {
        /** The share of the buddy that's its shadow, hidden behind the button it stands on. */
        const val SHADOW = 0.052f
    }
}
