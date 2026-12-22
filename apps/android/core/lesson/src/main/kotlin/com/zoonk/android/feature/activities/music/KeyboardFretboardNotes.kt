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

enum class NoteMarkKind { Correct, Heard, Kept, Missed, New, Removed, Wrong }

/** Mirrors main's `keyboard-fretboard-notes.ts`. The keyboard shows one octave from middle C: every note has one key. */
object KeyboardFretboard {
    const val MAXIMUM_NOTES = 200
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

    fun toggle(
        pitches: List<Int>,
        pitch: Int,
    ): List<Int> = if (pitch in pitches) pitches - pitch else (pitches + pitch).sorted()

    fun changesOneHalfStep(
        start: List<Int>,
        target: List<Int>,
    ): Boolean {
        val from = (start - target).singleOrNull() ?: return false
        val to = (target - start).singleOrNull() ?: return false
        val distance = kotlin.math.abs(from - to)
        return distance == 1 || distance == MusicNotes.OCTAVE - 1
    }

    fun answeringMarks(
        pressed: List<Int>,
        start: List<Int>,
    ): Map<Int, NoteMarkKind> =
        start.filterNot { it in pressed }.associate { KEYBOARD_FROM + it to NoteMarkKind.Removed } +
            pressed.associate { KEYBOARD_FROM + it to if (it in start) NoteMarkKind.Kept else NoteMarkKind.New }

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
    fun fretWindowStart(
        voicing: GuitarVoicing?,
        span: Int = Guitar.FRETBOARD_SPAN,
    ): Int {
        val fretted = voicing.orEmpty().filterNotNull().filter { it > 0 }
        val highest = fretted.maxOrNull() ?: 0

        return if (highest <= span) 1 else fretted.min()
    }

    /** The server's notes for the target, or the target's own before it answers. */
    fun expectedPitches(
        expected: ActivityExpected?,
        fallback: List<Int>,
    ): List<Int> =
        (expected.interaction as? ActivityExpectedAnswer.ActivityExpectedPitchClassesValue)?.value?.pitchClasses?.map { it.toInt() }
            ?: fallback

    /**
     * Where the notes start: the learner's answer when there is one; in an explanation, the solved target, since without the
     * prompt a change's start would read as its end; else the start, else (for a question about the target) the target itself.
     * A target found by ear stays hidden until it's answered.
     */
    fun initialPitches(
        answer: ActivityAnswer?,
        isInteraction: Boolean,
        byEar: Boolean,
        start: NoteTarget?,
        target: NoteTarget,
        isExploring: Boolean = false,
    ): List<Int> {
        val showsTarget = !byEar && !isInteraction
        val initial = if (isExploring) target else start ?: target.takeIf { showsTarget }
        val pitches = answer.notes?.let { target.pitchesOf(it) } ?: initial?.pitches.orEmpty()
        return if (target.isMelody(start)) pitches else pitches.distinct().sorted()
    }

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
