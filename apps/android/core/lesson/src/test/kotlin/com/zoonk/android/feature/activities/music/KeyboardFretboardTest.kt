package com.zoonk.android.feature.activities.music

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Expected values come from running main's `keyboard-fretboard-notes.ts`. */
class KeyboardFretboardTest {
    private val cMinor = NoteTarget.Chord("C", ChordQuality.Minor)
    private val cMajor = NoteTarget.Chord("C", ChordQuality.Major)

    @Test
    fun targetsReadAsPitchClasses() {
        assertEquals(listOf(0, 3, 7), cMinor.pitches)
        assertEquals(listOf(7, 11, 2), NoteTarget.Notes(listOf("G", "B", "D4")).pitches)
    }

    @Test
    fun onlyOneNoteMovesByAHalfStepIncludingAcrossTheOctave() {
        assertTrue(KeyboardFretboard.changesOneHalfStep(cMajor.pitches, cMinor.pitches))
        assertTrue(KeyboardFretboard.changesOneHalfStep(listOf(4, 7, 11), cMajor.pitches))
        assertFalse(KeyboardFretboard.changesOneHalfStep(cMajor.pitches, listOf(0, 2, 7)))
        assertFalse(KeyboardFretboard.changesOneHalfStep(cMajor.pitches, listOf(0, 3, 6)))
        assertFalse(KeyboardFretboard.changesOneHalfStep(cMajor.pitches, listOf(0, 4, 7, 11)))
        assertFalse(KeyboardFretboard.changesOneHalfStep(emptyList(), cMinor.pitches))
    }

    @Test
    fun keysAreSpelledTheWayTheTargetWritesThem() {
        val spell = KeyboardFretboard.spelling(listOf(cMinor, cMajor))

        assertEquals(listOf("Eb", "E", "F#", "Bb"), listOf(3, 4, 6, 10).map(spell))
    }

    @Test
    fun keysToggleAndTheAnswerIsNamedForGrading() {
        assertEquals(listOf(0, 7), KeyboardFretboard.toggle(listOf(0, 4, 7), 4))
        assertEquals(listOf(0, 3, 7), KeyboardFretboard.toggle(listOf(0, 7), 3))
        assertEquals(listOf("C4", "D#4", "G4"), KeyboardFretboard.notes(listOf(0, 3, 7)))
    }

    @Test
    fun marksShowKeptNewAndRemovedNotesThenRightWrongAndMissedOnes() {
        assertEquals(
            mapOf(64 to NoteMarkKind.Removed, 60 to NoteMarkKind.Kept, 63 to NoteMarkKind.New, 67 to NoteMarkKind.Kept),
            KeyboardFretboard.answeringMarks(pressed = listOf(0, 3, 7), start = listOf(0, 4, 7)),
        )
        assertEquals(
            mapOf(63 to NoteMarkKind.Missed, 60 to NoteMarkKind.Correct, 62 to NoteMarkKind.Wrong, 67 to NoteMarkKind.Correct),
            KeyboardFretboard.checkedMarks(expected = listOf(0, 3, 7), pressed = listOf(0, 2, 7)),
        )
    }

    @Test
    fun aChordIsVoicedFromItsRootAndReadBack() {
        val shape = KeyboardFretboard.voicing(listOf(0, 3, 7))

        assertEquals(listOf(null, 3, 1, 0, 1, 3), shape)
        assertEquals(listOf(0, 3, 7), KeyboardFretboard.pitches(shape.orEmpty()))
        assertNull(KeyboardFretboard.voicing(emptyList()))
    }

    @Test
    fun aTargetFoundByEarStaysHiddenUntilAnswered() {
        assertEquals(
            emptyList<Int>(),
            KeyboardFretboard.initialPitches(null, isInteraction = false, byEar = true, start = null, target = cMinor),
        )
        assertEquals(
            listOf(0, 3, 7),
            KeyboardFretboard.initialPitches(null, isInteraction = false, byEar = false, start = null, target = cMinor),
        )
        assertEquals(
            listOf(0, 4, 7),
            KeyboardFretboard.initialPitches(null, isInteraction = true, byEar = false, start = cMajor, target = cMinor),
        )
        assertEquals(
            listOf(0, 7),
            KeyboardFretboard.initialPitches(
                notesAnswer(listOf("G4", "C4")),
                isInteraction = true,
                byEar = false,
                start = cMajor,
                target = cMinor,
            ),
        )
    }

    @Test
    fun anExplanationStartsOnTheSolvedEndEvenWhenTheQuestionHasAStart() {
        assertEquals(
            listOf(0, 3, 7),
            KeyboardFretboard.initialPitches(
                null,
                isInteraction = true,
                byEar = false,
                start = cMajor,
                target = cMinor,
                isExploring = true,
            ),
        )
    }

    @Test
    fun movingLowEToTheFirstFretReplacesTheOpenNote() {
        val start = NoteTarget.Notes(listOf("E2"))
        val target = NoteTarget.Notes(listOf("F2"))
        assertEquals(false, target.isMelody(start))
        val shape = checkNotNull(KeyboardFretboard.voicing(start.pitches, start.notes.single()))
        assertEquals(listOf(0, null, null, null, null, null), shape)
        assertEquals(target.pitches, KeyboardFretboard.pitches(shape.toMutableList().apply { this[0] = 1 }))
    }

    @Test
    fun aChordSoundsTogetherAndNotesInOrder() {
        assertEquals(
            listOf(67, 72, 72, 50),
            KeyboardFretboard.targetSound(NoteTarget.Notes(listOf("G", "C", "C", "D3")), byEar = true).map { it.midi },
        )
        assertEquals(
            listOf(MusicSound(0.0, 69), MusicSound(0.03, 72), MusicSound(0.06, 76)),
            KeyboardFretboard.targetSound(NoteTarget.Chord("A", ChordQuality.Minor)).map { it.copy(at = Math.round(it.at * 100) / 100.0) },
        )
        assertEquals(
            listOf(MusicSound(0.0, 60, 0.7), MusicSound(0.7, 67, 0.7), MusicSound(1.4, 60, 0.7)),
            KeyboardFretboard.targetSound(NoteTarget.Notes(listOf("C", "G", "C"))).map { it.copy(at = Math.round(it.at * 10) / 10.0) },
        )
    }
}
