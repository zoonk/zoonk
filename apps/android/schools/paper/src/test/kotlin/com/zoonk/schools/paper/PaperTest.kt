package com.zoonk.schools.paper

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import javax.imageio.ImageIO

private fun picture(name: String): GrayImage {
    val image = ImageIO.read(File(System.getProperty("pictures"), name))
    val data =
        ByteArray(image.width * image.height) {
            val x = it % image.width
            val y = it / image.width
            if (image.raster.numBands == 1) return@ByteArray image.raster.getSample(x, y, 0).toByte()
            val color = image.getRGB(x, y)
            (((color shr 16 and 0xff) * 77 + (color shr 8 and 0xff) * 150 + (color and 0xff) * 29) shr 8).toByte()
        }
    return GrayImage(data, image.width, image.height)
}

/** The web reader's pictures and what it reads in them (`packages/paper-scan/test/read-pictures.test.ts`). */
class PaperTest {
    private fun cardsIn(name: String) =
        readCards(picture(name)).sortedBy { it.number }.joinToString(" ") { "${it.number}${it.answer ?: "?"}" }

    @Test
    fun `reads cards up to 9 meters away, past thumbs, plaid shirts and other cards`() {
        assertEquals("1A 6A 7D 8C 11D 13A 14B 17B 20B 26A 29D 31C 36C 38C 39C 45D 47B 51A 54C 56B 59B 60B", cardsIn("room-1003.jpg"))
        assertEquals("1C 5D 6A 7D 9A 18A 21C 22B 24C 29D 32C 33B 36D 45A 46B 48D 49C 50D 55B 60C", cardsIn("room-1010.jpg"))
    }

    @Test
    fun `leaves out a card washed out by a projector or half behind another, which would read as a third`() {
        assertEquals("26C", cardsIn("glare.jpg"))
        assertEquals("8C 26B 37D 38C 39A", cardsIn("hidden.jpg"))
    }

    @Test
    fun `reads the card it draws`() {
        val side = 300
        val data = ByteArray(side * side) { 220.toByte() }
        for (box in cardInk(7)) {
            for (y in (box.y * side).toInt() until ((box.y + box.height) * side).toInt()) {
                for (x in (box.x * side).toInt() until ((box.x + box.width) * side).toInt()) data[y * side + x] = 20
            }
        }
        assertEquals(listOf(7 to CardAnswer.A), readCards(GrayImage(data, side, side)).map { it.number to it.answer })
    }

    private val questions = List(12) { SheetQuestion(it + 1, choices = 4) } + SheetQuestion(13, boxHeight = 20.0)
    private val page = layoutSheet(Paper.A4, questions).single()

    private fun read(name: String): Pair<SheetCode, ReadSheet> {
        val image = picture(name)
        val found = findSheet(image)!!
        return found.code to readSheet(image, page, found.toPicture)
    }

    @Test
    fun `says whose sheet it is, reads each answer and asks about two marks`() {
        val (code, sheet) = read("printed-marked.png")
        assertEquals(SheetCode(test = 99_887_766, student = 4021, version = 2, page = 1, paper = Paper.A4), code)
        assertEquals(mapOf(1 to 0, 2 to 3, 11 to 2), sheet.questions.filter { it.answer != null }.associate { it.number to it.answer })
        assertEquals(listOf(12), sheet.questions.filter { it.isDoubtful }.map { it.number })
        assertEquals(listOf(13 to false), sheet.written.map { it.number to hasInk(it.picture) })
    }

    @Test
    fun `asks about nothing on a sheet nobody wrote on`() {
        val (_, sheet) = read("printed-blank.png")
        assertEquals(emptyList<Int>(), sheet.questions.filter { it.isDoubtful || it.answer != null }.map { it.number })
    }

    @Test
    fun `reads a sheet that was folded, with one column a whole row off`() {
        val image = picture("folded-sheet.jpg")
        val found = findSheet(image)!!
        val page = layoutSheet(Paper.A4, List(30) { SheetQuestion(it + 1, choices = 3) }).single()
        val said =
            readSheet(image, page, found.toPicture).questions.joinToString("") {
                if (it.isDoubtful) "?" else it.answer?.let { choice -> "ABC"[choice].toString() } ?: "-"
            }
        assertEquals(5_624_617, found.code.student)
        assertEquals("ABBBB-B?ACBAAACACCABABBBABCCCA", said)
    }

    @Test
    fun `reads no neighbor's answer when a fold moves the page by a row or a choice`() {
        val image = picture("printed-every.png")

        fun answersWhenOff(
            right: Double,
            down: Double,
        ) = readSheet(image, page) { x, y -> Point((x + right) * PIXELS_PER_MM, (y + down) * PIXELS_PER_MM) }
            .questions
            .filter { it.answer != null }

        assertEquals(12, answersWhenOff(0.0, 0.0).size)
        for ((right, down) in listOf(0.0 to -9.0, 0.0 to 9.0, -7.6 to 0.0, 7.6 to 0.0)) {
            assertEquals(emptyList<Int>(), answersWhenOff(right, down).filter { it.answer != it.number % 4 }.map { it.number })
        }
    }

    /** One frame every 200 ms. A dot is a frame where the card wasn't read. */
    private fun watch(frames: String): String {
        var tracked = emptyList<TrackedCard>()
        return frames
            .toList()
            .mapIndexed { i, letter ->
                val cards = if (letter == '.') emptyList() else listOf(SeenCard(7, CardAnswer.valueOf("$letter"), emptyList(), 1.0))
                tracked = trackCards(tracked, cards, atMillis = i * 200L)
                tracked.firstOrNull()?.answer ?: "-"
            }.joinToString("")
    }

    @Test
    fun `answers once a card is steady, and never a side it only passed`() {
        assertEquals("---BBBBBBB", watch("BB.B......"))
        assertEquals("--AAAAAAAAACCCC", watch("AAAA..CCCCCCCCC"))
        assertEquals("-----------DD", watch("A.BCDDDDDDDDD"))
        assertEquals("----------", watch("ABABABABAB"))
    }

    @Test
    fun `calls only a clean box empty, even in a shadow`() {
        val paper = {
            ByteArray(800 * 160) {
                val x = it % 800
                val grain = (x * 7919 + it / 800 * 104_729) % 11 - 5
                (215 - Math.round(x / 800.0 * 90) + grain).toByte()
            }
        }
        val drawn = { darker: Double, columns: IntRange ->
            paper().also { data ->
                for (y in 70 until 73) {
                    for (x in columns) {
                        data[y * 800 + x] =
                            ((data[y * 800 + x].toInt() and 0xff) * (1 - darker)).toInt().toByte()
                    }
                }
            }
        }
        assertFalse(hasInk(GrayImage(paper(), 800, 160)))
        assertTrue(hasInk(GrayImage(drawn(0.25, 400 until 440), 800, 160)))
    }
}

private const val PIXELS_PER_MM = 6
