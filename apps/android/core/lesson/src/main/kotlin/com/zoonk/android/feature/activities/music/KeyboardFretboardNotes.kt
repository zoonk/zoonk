package com.zoonk.android.feature.activities.music

import com.zoonk.android.feature.activities.interaction
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityExpectedAnswer
import com.zoonk.api.models.KeyboardTarget
import com.zoonk.api.models.KeyboardTargetChord
import com.zoonk.api.models.LessonStepAnswerActivityAnswerNotes
import com.zoonk.api.models.KeyboardTarget.KeyboardTargetChordValue as ChordTargetValue
import com.zoonk.api.models.KeyboardTarget.KeyboardTargetNotesValue as NotesTargetValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerNotesValue as NotesAnswerValue

sealed interface NoteTarget {
    val pitches: List<Int>

    fun isMelody(start: NoteTarget?): Boolean =
        this is Notes && (start == null || notes.size > Guitar.tuning.size || pitches.distinct().size != notes.size)

    fun pitchesOf(notes: List<String>): List<Int>? =
        if (this is Notes) notes.map { MusicNotes.pitchClass(it) ?: return null } else MusicNotes.pitchClasses(notes)

    /** The first note as written, which keeps its string; a chord names none. */
    val writtenNote: String? get() = (this as? Notes)?.notes?.firstOrNull()

    /** Its notes as written, without octaves: a chord spelled from its root (Eb in C minor). */
    val spelling: List<String>

    data class Chord(
        val root: String,
        val quality: ChordQuality,
    ) : NoteTarget {
        override val pitches: List<Int> get() = MusicNotes.chordPitchClasses(root, quality).orEmpty()
        override val spelling: List<String> get() = MusicNotes.spellChord(root, quality)
    }

    data class Notes(
        val notes: List<String>,
    ) : NoteTarget {
        override val pitches: List<Int> get() = pitchesOf(notes).orEmpty()
        override val spelling: List<String> get() = notes.map(MusicNotes::withoutOctave)
    }

    companion object {
        fun of(field: KeyboardTarget): NoteTarget? =
            when (field) {
                is ChordTargetValue -> chordQuality(field.value.quality)?.let { Chord(field.value.root, it) }
                is NotesTargetValue -> Notes(field.value.notes)
                else -> null
            }

        private fun chordQuality(quality: KeyboardTargetChord.Quality): ChordQuality? =
            when (quality) {
                KeyboardTargetChord.Quality.UNKNOWN_DEFAULT_OPEN_API -> null
                KeyboardTargetChord.Quality.AUGMENTED -> ChordQuality.Augmented
                KeyboardTargetChord.Quality.DIMINISHED -> ChordQuality.Diminished
                KeyboardTargetChord.Quality.DOMINANT7 -> ChordQuality.Dominant7
                KeyboardTargetChord.Quality.MAJOR -> ChordQuality.Major
                KeyboardTargetChord.Quality.MAJOR7 -> ChordQuality.Major7
                KeyboardTargetChord.Quality.MINOR -> ChordQuality.Minor
                KeyboardTargetChord.Quality.MINOR7 -> ChordQuality.Minor7
            }
    }
}

enum class NoteMarkKind { Correct, Heard, Kept, Missed, New, Wrong }

/** Mirrors main's `keyboard-fretboard-notes.ts`. The keyboard shows one octave from middle C: every note has one key. */
object KeyboardFretboard {
    const val KEYBOARD_FROM = 60
    const val KEYBOARD_TO = 71
    const val CHORD_GAP = 0.03
    const val STRUM_GAP = 0.04
    private const val MELODY_GAP = 0.7

    /** How each pitch class is shown: the way the target writes it (Eb in C minor), then the start, then as a chord root. */
    fun spelling(targets: List<NoteTarget?>): (Int) -> String {
        val spelled =
            targets
                .reversed()
                .flatMap { it?.spelling.orEmpty() }
                .mapNotNull { name -> MusicNotes.pitchClass(name)?.let { it to name } }
                .toMap()

        return { pitch -> spelled[Math.floorMod(pitch, MusicNotes.OCTAVE)] ?: MusicNotes.pitchClassName(pitch) }
    }

    /** The pressed key closest to this one, going around the octave. */
    private fun closestPitch(
        pitches: List<Int>,
        pitch: Int,
    ): Int? =
        pitches.minByOrNull { other ->
            val apart = kotlin.math.abs(other - pitch)
            minOf(apart, MusicNotes.OCTAVE - apart)
        }

    /**
     * Pressing a pressed key lets it go. Once as many are down as the sound has, a new one takes the place of the closest, so
     * changing a note is one press and never leaves one too many. Where the whole change is one note, each press changes only that
     * one: the others go back to the start.
     */
    fun pressPitch(
        pitch: Int,
        pitches: List<Int>,
        start: List<Int>,
        target: List<Int>,
    ): List<Int> {
        if (pitch in pitches) return pitches - pitch
        val isOneChange = start.size == target.size && target.count { it !in start } == 1
        val isFull = pitches.size >= target.size
        val from = if (isOneChange && isFull) start else pitches
        if (pitch in from) return from
        val moved = if (isFull) closestPitch(from, pitch) else null
        return (from.filter { it != moved } + pitch).sorted()
    }

    /** As many places as the tune has notes, holding what the learner played so far. */
    fun tuneSlots(
        count: Int,
        notes: List<Int>,
    ): List<Int?> = List(maxOf(count, notes.size)) { notes.getOrNull(it) }

    /** A tune's places, with a note put in the first free one, or taken out. */
    fun fillSlot(
        slots: List<Int?>,
        note: Int,
    ): List<Int?> {
        val free = slots.indexOf(null)
        return slots.mapIndexed { index, slot -> if (index == free) note else slot }
    }

    fun emptySlot(
        slots: List<Int?>,
        at: Int,
    ): List<Int?> = slots.mapIndexed { index, slot -> slot.takeUnless { index == at } }

    /** [missed] marks the notes of the try that don't belong, never the ones that do. */
    fun answeringMarks(
        pressed: List<Int>,
        start: List<Int>,
        target: List<Int>,
        missed: Boolean,
    ): Map<Int, NoteMarkKind> =
        pressed.associate {
            KEYBOARD_FROM + it to
                when {
                    missed && it !in target -> NoteMarkKind.Wrong
                    it in start -> NoteMarkKind.Kept
                    else -> NoteMarkKind.New
                }
        }

    fun checkedMarks(
        expected: List<Int>,
        pressed: List<Int>,
    ): Map<Int, NoteMarkKind> =
        expected.filterNot { it in pressed }.associate { KEYBOARD_FROM + it to NoteMarkKind.Missed } +
            pressed.associate { KEYBOARD_FROM + it to if (it in expected) NoteMarkKind.Correct else NoteMarkKind.Wrong }

    /** The notes of an answer, one per pressed key, named the way core grades them. */
    fun notes(pitches: List<Int>): List<String> = pitches.map { MusicNotes.midiToNote(KEYBOARD_FROM + it) }

    /** The bass of a guitar shape: the chord's root when the notes form one, else the lowest note. */
    private fun bass(pitches: List<Int>): Int =
        MusicNotes.nameChord(pitches)?.let { MusicNotes.pitchClass(it.first) } ?: pitches.firstOrNull() ?: 0

    /** A guitar shape for the notes, or null when one hand can't play them. */
    fun voicing(
        pitches: List<Int>,
        single: String? = null,
    ): GuitarVoicing? {
        val midi = single?.let { MusicNotes.noteToMidi(it) }
        if (pitches.size == 1 && midi != null) {
            val string = Guitar.tuning.indexOfLast { it <= midi }
            if (string >= 0 && midi - Guitar.tuning[string] <= MusicNotes.OCTAVE) {
                return Guitar.tuning.mapIndexed { index, open -> (midi - open).takeIf { index == string } }
            }
        }
        return if (pitches.isEmpty()) null else Guitar.voicing(bass(pitches), pitches)
    }

    fun pitches(voicing: GuitarVoicing): List<Int> = midis(voicing).map { it % MusicNotes.OCTAVE }.distinct().sorted()

    fun midis(voicing: GuitarVoicing): List<Int> = voicing.mapIndexedNotNull { string, fret -> fret?.let { Guitar.noteMidi(string, it) } }

    /** The frets shown for a shape: from the nut unless the shape sits higher up the neck. */
    fun fretWindowStart(voicing: GuitarVoicing?): Int {
        val fretted = voicing.orEmpty().filterNotNull().filter { it > 0 }
        val highest = fretted.maxOrNull() ?: 0

        return if (highest <= Guitar.FRETBOARD_SPAN) 1 else fretted.min()
    }

    /** The server's notes for the target, or the target's own before it answers. */
    fun expectedPitches(
        expected: ActivityExpected?,
        fallback: List<Int>,
    ): List<Int> =
        (expected.interaction as? ActivityExpectedAnswer.ActivityExpectedPitchClassesValue)?.value?.pitchClasses?.map { it.toInt() }
            ?: fallback

    /** Where the learner's notes begin: what they answered, or the sound they start from. */
    fun initialPitches(
        answer: ActivityAnswer?,
        start: NoteTarget?,
        target: NoteTarget,
    ): List<Int> {
        val pitches = answer.notes?.let { target.pitchesOf(it) } ?: start?.pitches.orEmpty()
        return if (target.isMelody(start)) pitches else pitches.distinct().sorted()
    }

    /** The neck with one finger on it, where a single note is played. */
    fun fretOf(midi: Int?): GuitarVoicing =
        midi?.let { voicing(listOf(it % MusicNotes.OCTAVE), MusicNotes.midiToNote(it)) } ?: Guitar.unplayed

    fun melody(midis: List<Int>): List<MusicSound> =
        midis.mapIndexed { index, midi -> MusicSound(index * MELODY_GAP, midi, duration = MELODY_GAP) }

    fun targetSound(
        target: NoteTarget,
        byEar: Boolean = false,
    ): List<MusicSound> =
        when (target) {
            is NoteTarget.Chord -> {
                MusicSound.together(MusicNotes.chordMidis(target.root, target.quality), gap = CHORD_GAP)
            }

            is NoteTarget.Notes -> {
                val midis = mutableListOf<Int>()
                for (note in target.notes) {
                    val midi = MusicNotes.noteToMidi(note) ?: continue
                    val previous = midis.lastOrNull()
                    if (byEar && previous != null && note.lastOrNull()?.isDigit() != true) {
                        midis.add(previous + (midi - previous).mod(MusicNotes.OCTAVE))
                    } else {
                        midis.add(midi)
                    }
                }
                melody(midis)
            }
        }
}

fun notesAnswer(notes: List<String>): ActivityAnswer =
    NotesAnswerValue(LessonStepAnswerActivityAnswerNotes(LessonStepAnswerActivityAnswerNotes.Kind.NOTES, notes))

val ActivityAnswer?.notes: List<String>? get() = (this as? NotesAnswerValue)?.value?.notes
