package com.zoonk.android.feature.activities.play.drawing

import com.zoonk.android.feature.activities.music.MusicNotes.OCTAVE
import com.zoonk.android.feature.activities.play.Position
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/** Where everything on a neck sits: main's `neck-layout.ts`. It holds every shape of the part, so it stays still while the hand moves. */
internal class NeckLayout(
    val hasFrets: Boolean,
    private val isFlipped: Boolean,
    positions: List<Position.Neck>,
    private val strings: Int,
) {
    private val gap = if (strings > MANY_STRINGS) MANY_GAP else FEW_GAP
    private val frets = positions.flatMap { it.strings }.mapNotNull { press -> press?.fret?.takeIf { it > 0 } }
    private val farthest = max(FOURTH, frets.maxOrNull() ?: 0)
    private val fretCount: Int

    /** 1 at the nut; the window moves up only for a part that needs it. */
    val firstFret: Int

    init {
        val highest = max(FRETS, frets.maxOrNull() ?: 0)
        val lowest = min(highest, frets.minOrNull() ?: highest)
        firstFret = if (!hasFrets || highest <= FRETS_FROM_NUT) 1 else min(lowest, highest - FRETS + 1)
        fretCount = highest - firstFret + 1
    }

    private val fretWidth = (END_X - NUT_X) / fretCount

    val top = EDGE
    val bottom = EDGE + (strings - 1) * gap
    val height = bottom + EDGE + if (firstFret > 1) NUMBER_ROOM else 0f
    val labelX = flip(LABEL_X)
    val openX = flip(OPEN_X)
    val nutX = flip(NUT_X)
    val endX = flip(END_X)

    /** Frets, or where a teacher sticks the first tapes on a neck without them. */
    val guides: List<Float> =
        if (hasFrets) List(fretCount) { flip(NUT_X + (it + 1) * fretWidth) } else TAPES.filter { it <= farthest }.map(::xOf)

    fun xOf(fret: Int): Float =
        flip(
            if (hasFrets) {
                NUT_X + (fret - firstFret) * fretWidth + fretWidth / 2
            } else {
                NUT_X + stringShare(fret.toFloat()) / stringShare(farthest + REACH_ROOM) * (END_X - NUT_X)
            },
        )

    fun yOf(string: Int): Float = EDGE + (strings - 1 - string) * gap

    private fun flip(x: Float) = if (isFlipped) DRAWING_WIDTH - x else x

    /** Without frets a finger lands on the exact spot, and the spots get closer up the string. */
    private fun stringShare(semitones: Float): Float = 1 - 2f.pow(-semitones / OCTAVE)

    private companion object {
        const val LABEL_X = 15f
        const val OPEN_X = 48f
        const val NUT_X = 72f
        const val END_X = DRAWING_WIDTH - 2
        const val EDGE = 26f
        const val FRETS = 4

        /** The nut stays in sight up to here, since a beginner counts frets from it. */
        const val FRETS_FROM_NUT = 7
        const val MANY_STRINGS = 5
        const val FEW_GAP = 58f
        const val MANY_GAP = 46f
        const val NUMBER_ROOM = 22f
        const val FOURTH = 5

        /** A whole step, two, a fourth and a fifth above the open string. */
        val TAPES = listOf(2, 4, FOURTH, 7)
        const val REACH_ROOM = 0.7f
    }
}
