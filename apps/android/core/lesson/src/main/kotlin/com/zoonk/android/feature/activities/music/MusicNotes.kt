package com.zoonk.android.feature.activities.music

/** Mirrors core's `music.ts` and main's `music-notes.ts`: a pitch class is 0 for C up to 11 for B, and MIDI 60 is middle C. */
object MusicNotes {
    const val OCTAVE = 12

    /** Note letters placed on the 12 semitones of an octave from C; "_" marks the black keys. */
    private const val CHROMATIC_LETTERS = "C_D_EF_G_A_B"
    private const val LETTERS = "CDEFGAB"
    private const val DEFAULT_OCTAVE = 4
    private val solfege =
        mapOf(
            "pt" to listOf("Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"),
            "fr" to listOf("Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"),
            "es" to listOf("Do", "Re", "Mi", "Fa", "Sol", "La", "Si"),
            "it" to listOf("Do", "Re", "Mi", "Fa", "Sol", "La", "Si"),
            "tr" to listOf("Do", "Re", "Mi", "Fa", "Sol", "La", "Si"),
            "ja" to listOf("ド", "レ", "ミ", "ファ", "ソ", "ラ", "シ"),
            "ko" to listOf("도", "레", "미", "파", "솔", "라", "시"),
        )
    private val namesNotesInWords = setOf("de", "pl")

    /** Notes are ド and 도 on the keys, but a chord or a guitar string goes by its letter. */
    private val namesChordsByLetter = setOf("ja", "ko")

    /** How the keys are named in an answer: sharps, which core's pitch-class grading accepts. */
    private val sharpNames = listOf("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")

    /** Chord roots the way musicians usually write them: Eb and Bb, but F#. */
    private val rootNames = listOf("C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B")

    /** Chords stack thirds, so each tone above the root is two more letters up (C, E, G, B). */
    private const val LETTERS_PER_THIRD = 2
    private const val MAX_ACCIDENTAL = 2
    private val accidentals = mapOf(-2 to "bb", -1 to "b", 0 to "", 1 to "#", 2 to "##")
    private val notePattern = Regex("^[A-G](?:#|b)?[0-8]?$")
    private val writtenAccidental = Regex("^(?:#{1,2}|b{1,2})")

    fun isNote(note: String): Boolean = notePattern.matches(note)

    fun pitchClass(note: String): Int? =
        if (isNote(note)) Math.floorMod(CHROMATIC_LETTERS.indexOf(note[0]) + accidentalShift(note), OCTAVE) else null

    private fun accidentalShift(note: String): Int =
        when (note.getOrNull(1)) {
            '#' -> 1
            'b' -> -1
            else -> 0
        }

    /** Sorted and once each, or null when one isn't a note. */
    fun pitchClasses(notes: List<String>): List<Int>? = notes.map { pitchClass(it) ?: return null }.distinct().sorted()

    fun chordPitchClasses(
        root: String,
        quality: ChordQuality,
    ): List<Int>? {
        val rootClass = pitchClass(root) ?: return null
        return (listOf(rootClass) + quality.semitones.map { Math.floorMod(rootClass + it, OCTAVE) }).distinct().sorted()
    }

    fun midiToNote(midi: Int): String = "${sharpNames[Math.floorMod(midi, OCTAVE)]}${Math.floorDiv(midi, OCTAVE) - 1}"

    /** Notes written without an octave sit in [defaultOctave]. Cb and B# cross the octave line: Cb4 sits just below C4. */
    fun noteToMidi(
        note: String,
        defaultOctave: Int = DEFAULT_OCTAVE,
    ): Int? {
        if (pitchClass(note) == null) return null
        val octave = note.last().digitToIntOrNull() ?: defaultOctave
        return (octave + 1) * OCTAVE + CHROMATIC_LETTERS.indexOf(note[0]) + accidentalShift(note)
    }

    /** Named as a chord root would be: Eb rather than D#. */
    fun pitchClassName(pitch: Int): String = rootNames[Math.floorMod(pitch, OCTAVE)]

    fun withoutOctave(note: String): String = if (note.lastOrNull()?.isDigit() == true) note.dropLast(1) else note

    /** The note [letterSteps] letters and [distance] semitones above [root], spelled from the letter, so a minor third above C is Eb, never D#. */
    private fun spellAbove(
        root: String,
        distance: Int,
        letterSteps: Int,
    ): String {
        val rootPitch = pitchClass(root) ?: 0
        val letter = LETTERS[Math.floorMod(LETTERS.indexOf(root[0]) + letterSteps, LETTERS.length)]
        val natural = pitchClass(letter.toString()) ?: 0
        val offset = Math.floorMod(rootPitch + distance - natural + MAX_ACCIDENTAL, OCTAVE) - MAX_ACCIDENTAL

        return "$letter${accidentals[offset].orEmpty()}"
    }

    fun spellChord(
        root: String,
        quality: ChordQuality,
    ): List<String> {
        val name = withoutOctave(root)

        return listOf(name) +
            quality.semitones.mapIndexed { index, distance ->
                spellAbove(name, distance, (index + 1) * LETTERS_PER_THIRD)
            }
    }

    fun chordMidis(
        root: String,
        quality: ChordQuality,
    ): List<Int> {
        val base = noteToMidi(root) ?: 0
        return listOf(base) + quality.semitones.map { base + it }
    }

    fun nameChord(pitchClasses: List<Int>): Pair<String, ChordQuality>? {
        val target = pitchClasses.distinct().sorted()

        return rootNames.firstNotNullOfOrNull { root ->
            ChordQuality.entries.firstOrNull { chordPitchClasses(root, it) == target }?.let { root to it }
        }
    }

    fun isBlackKey(pitch: Int): Boolean = sharpNames[Math.floorMod(pitch, OCTAVE)].length > 1

    /** "Cis", "Es" and "As", with H for B and B for B flat: notes are words in German and Polish, never a letter with a sign. */
    private fun germanNoteName(
        letter: String,
        accidental: String,
    ): String {
        if (letter == "B" && accidental == "b") return "B"

        val stem = if (letter == "B") "H" else letter
        val flats = "es".repeat(accidental.length)

        return when {
            accidental.startsWith("#") -> stem + "is".repeat(accidental.length)
            stem == "A" || stem == "E" -> stem + flats.drop(1)
            else -> stem + flats
        }
    }

    private fun nameNote(
        note: String,
        language: String,
        syllables: List<String>?,
    ): String {
        val letter = note.take(1)
        val accidental = writtenAccidental.find(note.drop(1))?.value.orEmpty()

        if (language in namesNotesInWords) return germanNoteName(letter, accidental)

        val signs = accidental.replace('#', '♯').replace('b', '♭')
        return "${syllables?.getOrNull(LETTERS.indexOf(letter)) ?: letter}$signs"
    }

    fun displayName(
        note: String,
        languageCode: String,
    ): String {
        val language = languageCode.take(2)
        return nameNote(note, language, solfege[language])
    }

    /** The name an open guitar string goes by. */
    fun displayStringName(
        note: String,
        languageCode: String,
    ): String {
        val language = languageCode.take(2)
        return if (language in namesChordsByLetter) nameNote(note, language, null) else displayName(note, languageCode)
    }

    /** The root as a chord's name writes it: German and Polish put a minor chord's in lowercase ("c-Moll"). */
    fun displayChordRoot(
        root: String,
        quality: ChordQuality,
        languageCode: String,
    ): String {
        val name = displayStringName(root, languageCode)
        val isMinor = quality == ChordQuality.Minor || quality == ChordQuality.Minor7

        return if (isMinor && languageCode.take(2) in namesNotesInWords) name.lowercase() else name
    }
}

/** In core's order (`CHORD_QUALITIES`), which decides the name a set of notes gets first; each with its tones' semitones above the root. */
enum class ChordQuality(
    val semitones: List<Int>,
) {
    Augmented(listOf(4, 8)),
    Diminished(listOf(3, 6)),
    Dominant7(listOf(4, 7, 10)),
    Major(listOf(4, 7)),
    Major7(listOf(4, 7, 11)),
    Minor(listOf(3, 7)),
    Minor7(listOf(3, 7, 10)),
}
