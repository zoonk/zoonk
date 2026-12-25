package com.zoonk.android.feature.activities.music

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NotationLayoutTest {
    private fun drawing(
        notation: String,
        width: Float = 326f,
        tab: Boolean = false,
    ) = NotationDrawing.of(AbcTune.parse(notation), width, space = 8f, tabSpace = if (tab) 12f else null, textHeight = 16f)

    private fun NotationDrawing.frets(element: NotationElementId) =
        items
            .filter { it.element == element }
            .mapNotNull { (it.mark as? NotationDrawing.Mark.Text)?.takeIf { text -> text.kind == NotationDrawing.TextKind.TabFret } }

    /** As abcjs's guitar tab shows the second bar of [MusicTunes.CHORDS]: E and F♯ on the D string, G and A on the G string, B open. */
    @Test
    fun aNoteTakesItsFretOnTheHighestStringThatReachesIt() {
        val drawing = drawing(MusicTunes.CHORDS, tab = true)
        val frets = (0..4).map { drawing.frets(NotationElementId(1, it)).single() }
        val b = frets.last().y

        assertEquals(listOf("2", "4", "0", "2", "0"), frets.map { it.text })
        assertEquals(listOf(24f, 24f, 12f, 12f, 0f), frets.map { it.y - b })
    }

    @Test
    fun everyFullLineEndsAtTheSameEdgeWithRepeatsAndNewKeys() {
        val notes = "C D E F | G A B c |"
        val staves =
            drawing("M:4/4\nL:1/4\nK:G\n$notes [K:D] $notes |: $notes C D [K:Eb] E F | G A B c |")
                .items
                .mapNotNull { it.mark as? NotationDrawing.Mark.Box }
                .filter { it.left == 0f && it.width > 100f }
                .map { it.width }

        // Five lines a staff; the last staff is short.
        assertEquals(25, staves.size)
        staves.dropLast(5).forEach { assertEquals(326f, it, 0.01f) }
    }

    @Test
    fun aTripletsNumberSitsClearOfTheBeamBelowIt() {
        val items = drawing("L:1/8\nK:C\n(3cBA z2 |").items.map { it.mark }
        val number = items.filterIsInstance<NotationDrawing.Mark.Text>().single { it.kind == NotationDrawing.TextKind.TupletNumber }
        val beam = items.filterIsInstance<NotationDrawing.Mark.Beam>().single()

        assertTrue(number.y - 8f > beam.points.maxOf { it.second })
    }

    @Test
    fun aChordPutsOneNoteOnEachStringFromTheHighestDown() {
        val frets = drawing(MusicTunes.CHORDS, tab = true).frets(NotationElementId(0, 0))

        assertEquals(listOf("3", "4", "5"), frets.map { it.text })
        assertEquals(3, frets.map { it.y }.distinct().size)
    }
}
