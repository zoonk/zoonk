package com.zoonk.schools.tests

import com.zoonk.schools.paper.GrayImage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val UNSURE = -1

/** The web's own cases (`apps/schools/src/lib/tests/pile.test.ts`), so a pile is read alike on both. */
class LookTest {
    private fun reading(
        vararg answers: Int?,
        sheet: Int = 7,
        written: Map<Int, ByteArray?> = emptyMap(),
    ) = SheetReading(
        sheet,
        page = 1,
        variant = "A",
        rows = answers.mapIndexed { index, answer -> ReadRow(index + 1, answer.takeIf { it != UNSURE }, answer == UNSURE, emptyList()) },
        outline = emptyList(),
        cuts =
            object : Cuts {
                override fun row(number: Int) = GrayImage(ByteArray(number), number, 1)

                override fun written() = written

                override fun nameStrip() = null
            },
    )

    private fun hold(vararg frames: SheetReading): Settled? {
        val look = Look()
        return frames.firstNotNullOfOrNull(look::add)
    }

    @Test
    fun `never takes one frame's word, and takes two that agree`() {
        assertNull(hold(reading(0, 1)))
        val settled = hold(reading(0, UNSURE), reading(0, 1), reading(0, 1))!!
        assertEquals(emptyList<Doubt>(), settled.doubts)
        assertEquals(mapOf(1 to 0, 2 to 1), settled.read.choices)
    }

    @Test
    fun `starts over with another student's sheet`() {
        assertNull(hold(reading(0, 1), reading(0, 1, sheet = 8)))
    }

    @Test
    fun `asks a person about each row no frame was sure of, or that two frames read apart, with its piece of paper`() {
        val settled =
            hold(
                reading(0, 1, UNSURE),
                reading(0, 2, UNSURE),
                reading(0, UNSURE, UNSURE),
                reading(0, UNSURE, UNSURE),
                reading(0, UNSURE, UNSURE),
            )!!
        assertEquals(listOf(2 to 2, 3 to 3), settled.doubts.map { it.number to it.piece?.width })
        assertEquals(0, settled.read.choices[1])
    }

    @Test
    fun `goes by a scanner's one picture, and still asks about what isn't clear`() {
        assertEquals(emptyList<Doubt>(), settle(listOf(reading(0, null))).doubts)
        assertEquals(listOf(2), settle(listOf(reading(0, UNSURE))).doubts.map { it.number })
    }

    @Test
    fun `knows a sheet nobody touched from one with a single mark, a written word or a doubt`() {
        assertTrue(settle(listOf(reading(null, null))).isUntouched)
        assertFalse(settle(listOf(reading(null, 1))).isUntouched)
        assertFalse(settle(listOf(reading(null, UNSURE))).isUntouched)
        assertFalse(settle(listOf(reading(null, written = mapOf(2 to ByteArray(1))))).isUntouched)
    }
}
