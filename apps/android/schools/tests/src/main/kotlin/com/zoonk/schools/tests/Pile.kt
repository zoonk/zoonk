package com.zoonk.schools.tests

import com.zoonk.schools.paper.GrayImage
import com.zoonk.schools.paper.Point
import com.zoonk.schools.paper.ReadBubble

internal data class ReadRow(
    val number: Int,
    /** The filled bubble, from the first. Null for a blank or a doubt. */
    val answer: Int?,
    val isDoubtful: Boolean,
    val bubbles: List<ReadBubble>,
)

/** What a page's picture is cut into, once, when it's settled: most frames never are. */
internal interface Cuts {
    /** One row, to look at. */
    fun row(number: Int): GrayImage?

    /** What's in each box to write in, by question, as WebP. Null for an empty one. */
    fun written(): Map<Int, ByteArray?>

    /** The top of a sheet printed with no name, where its student wrote one. */
    fun nameStrip(): GrayImage?
}

/** One page of one student's sheet, as a frame shows it. */
internal class SheetReading(
    val sheet: Int,
    val page: Int,
    val variant: String,
    val rows: List<ReadRow>,
    /** The page's corners in the frame. */
    val outline: List<Point>,
    val cuts: Cuts,
) {
    val key get() = "$sheet:$page"
    val doubts get() = rows.count { it.isDoubtful }
}

/** One page of a sheet, read. A null choice is a blank. */
internal data class PageRead(
    val sheet: Int,
    val page: Int,
    val variant: String,
    val choices: Map<Int, Int?>,
    val pictures: Map<Int, ByteArray?>,
    val nameStrip: GrayImage?,
)

/** A row nobody could be sure of, with the piece of paper it's on. */
internal class Doubt(
    val number: Int,
    val bubbles: List<ReadBubble>,
    val piece: GrayImage?,
)

internal data class Settled(
    val read: PageRead,
    val doubts: List<Doubt>,
) {
    /** Nobody touched it: a spare, the sheet of someone who wasn't there, or a test handed in blank. */
    val isUntouched get() = doubts.isEmpty() && read.choices.values.all { it == null } && read.pictures.values.all { it == null }
}

/** Two frames that say the same are an answer. After this many that don't, a person looks. */
internal const val FRAMES_TO_SETTLE = 5

/** What's held in front of the camera, over its last few frames. Another sheet, or another page, starts over. */
internal class Look {
    private var readings = emptyList<SheetReading>()

    /** One more frame, settled as soon as two agree on every row, or by a person once a few don't. */
    fun add(reading: SheetReading): Settled? {
        val before = readings.takeIf { it.lastOrNull()?.key == reading.key }.orEmpty()
        readings = before + reading
        val settled =
            when {
                before.any { saysTheSame(it, reading) } -> settle(listOf(reading))
                readings.size == FRAMES_TO_SETTLE -> settle(readings)
                else -> return null
            }
        readings = emptyList()
        return settled
    }

    fun forget() {
        readings = emptyList()
    }
}

private fun saysTheSame(
    a: SheetReading,
    b: SheetReading,
) = a.doubts == 0 && b.doubts == 0 && a.rows.indices.all { b.rows.getOrNull(it)?.answer == a.rows[it].answer }

/**
 * The clearest of several frames, with every row they don't agree on left to a person. A scanner's picture is all there is to go by, so
 * it's settled alone.
 */
internal fun settle(readings: List<SheetReading>): Settled {
    val best = readings.minBy { it.doubts }
    val doubts =
        best.rows.filterIndexed { index, row ->
            row.isDoubtful || readings.any { one -> one.rows.getOrNull(index)?.let { !it.isDoubtful && it.answer != row.answer } == true }
        }
    val read =
        PageRead(
            best.sheet,
            best.page,
            best.variant,
            choices = best.rows.associate { it.number to it.answer },
            pictures = best.cuts.written(),
            nameStrip = best.cuts.nameStrip(),
        )
    return Settled(read, doubts.map { Doubt(it.number, it.bubbles, best.cuts.row(it.number)) })
}
