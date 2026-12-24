package com.zoonk.schools.tests

import androidx.annotation.WorkerThread
import com.zoonk.schools.paper.GrayImage
import com.zoonk.schools.paper.PageMap
import com.zoonk.schools.paper.SheetPage
import com.zoonk.schools.paper.WrittenAnswer
import com.zoonk.schools.paper.cutOut
import com.zoonk.schools.paper.cutRow
import com.zoonk.schools.paper.findSheet
import com.zoonk.schools.paper.hasInk
import com.zoonk.schools.paper.readSheet

/** Sheets printed with no name start here, as the web's `FIRST_BLANK`. */
private const val FIRST_BLANK = 10_000

/** What one picture shows. */
internal sealed interface Seen {
    data object Nothing : Seen

    /** A sheet of a test that isn't this one. */
    data class OtherTest(
        val number: Long,
    ) : Seen

    data class Sheet(
        val reading: SheetReading,
        /** Set once, when enough frames of it were seen. */
        val settled: Settled?,
    ) : Seen
}

/** Reads one test's sheets, a picture at a time, on whichever one thread the camera or a file has. */
internal class PileReader(
    private val paper: PilePaper,
    /** To WebP. */
    private val encode: (GrayImage) -> ByteArray,
) {
    private val look = Look()

    /** The page just read, until another comes or this one leaves the camera. */
    @Volatile
    private var resting: String? = null

    /** The page in sight goes back on the pile, to be read again. */
    fun readAgain() {
        resting = null
    }

    @WorkerThread
    fun read(image: GrayImage): Seen {
        val (seen, reading) = find(image)
        if (reading == null) {
            resting = null
            look.forget()
            return seen
        }
        if (resting == reading.key) return seen
        val settled = look.add(reading) ?: return seen
        resting = reading.key
        return Seen.Sheet(reading, settled)
    }

    /** One page of a scanner's file, which is all there is to go by. */
    @WorkerThread
    fun readStill(image: GrayImage): Settled? = find(image).second?.let { settle(listOf(it)) }

    private fun find(image: GrayImage): Pair<Seen, SheetReading?> {
        val found = findSheet(image) ?: return Seen.Nothing to null
        val code = found.code
        if (code.test != paper.pile.number) return Seen.OtherTest(code.test) to null
        val variant = Char(code.version).toString()
        val page = paper.pagesOf[variant]?.firstOrNull { it.page == code.page } ?: return Seen.Nothing to null
        val read = readSheet(image, page, found.toPicture)
        val frame = page.frame
        val corners = listOf(0.0 to 0.0, frame.width to 0.0, frame.width to frame.height, 0.0 to frame.height)
        val reading =
            SheetReading(
                code.student,
                code.page,
                variant,
                rows = read.questions.map { ReadRow(it.number, it.answer, it.isDoubtful, it.bubbles.map { bubble -> bubble.place }) },
                outline = corners.map { (x, y) -> found.toPicture.at(x, y) },
                cuts = CutsOf(image, page, read.written, found.toPicture, isNameless = code.student >= FIRST_BLANK),
            )
        return Seen.Sheet(reading, settled = null) to reading
    }

    private inner class CutsOf(
        private val image: GrayImage,
        private val page: SheetPage,
        private val boxes: List<WrittenAnswer>,
        private val toPicture: PageMap,
        private val isNameless: Boolean,
    ) : Cuts {
        override fun row(number: Int) = page.bubbles.firstOrNull { it.number == number }?.let { cutRow(image, it, toPicture) }

        override fun written() = boxes.associate { it.number to it.picture.takeIf(::hasInk)?.let(encode) }

        override fun nameStrip() = if (isNameless) cutOut(image, page.frame.header, toPicture) else null
    }
}
