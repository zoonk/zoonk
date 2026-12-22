package com.zoonk.android.feature.activities.music

import android.content.res.Resources
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalResources
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale

/**
 * Mirrors main's `use-music-labels.ts` and `use-fretboard-labels.ts`. Names come in with "#" and "b" and an optional octave,
 * like "Eb4"; they're shown in the learner's notation and read aloud as words.
 */
@Stable
class MusicLabels internal constructor(
    private val resources: Resources,
    private val language: String,
) {
    fun display(name: String): String = MusicNotes.displayName(name, language)

    fun spoken(name: String): String {
        val shown = display(name)
        val letter = shown.takeWhile { it != '♯' && it != '♭' }

        return when {
            '♯' in shown -> resources.getString(R.string.activities_music_note_sharp, letter)
            '♭' in shown -> resources.getString(R.string.activities_music_note_flat, letter)
            else -> letter
        }
    }

    fun spokenList(names: List<String>): String = names.joinToString(", ") { spoken(it) }

    fun displayList(names: List<String>): String = names.joinToString(", ") { display(it) }

    fun chord(
        root: String,
        quality: ChordQuality,
    ): String =
        resources.getString(
            when (quality) {
                ChordQuality.Augmented -> R.string.activities_music_chord_augmented
                ChordQuality.Diminished -> R.string.activities_music_chord_diminished
                ChordQuality.Dominant7 -> R.string.activities_music_chord_dominant7
                ChordQuality.Major -> R.string.activities_music_chord_major
                ChordQuality.Major7 -> R.string.activities_music_chord_major7
                ChordQuality.Minor -> R.string.activities_music_chord_minor
                ChordQuality.Minor7 -> R.string.activities_music_chord_minor7
            },
            MusicNotes.displayChordRoot(root, quality, language),
        )

    fun chordSymbol(
        root: String,
        quality: ChordQuality,
    ): String = MusicNotes.chordSymbol(root, quality, language)

    fun sung(note: String): String = MusicNotes.sungName(note, language)

    /** What an open string is called, on the screen and read aloud. */
    fun stringName(note: String): String = MusicNotes.displayStringName(note, language)

    val stringNames: List<String> get() = OPEN_STRINGS.map(::stringName)

    fun string(index: Int): String =
        when (index) {
            0 -> resources.getString(R.string.activities_music_string_low_e)
            Guitar.tuning.lastIndex -> resources.getString(R.string.activities_music_string_high_e)
            else -> resources.getString(R.string.activities_music_string, stringNames[index])
        }

    /** [spell] names a pitch the way the board writes it, so a fret says the note its mark shows. */
    fun position(
        string: Int,
        fret: Int?,
        spell: (Int) -> String,
    ): String {
        val note = fret?.let { spoken(spell(Guitar.noteMidi(string, it))) }

        return when {
            fret == null || note == null -> resources.getString(R.string.activities_music_not_played)
            fret == 0 -> resources.getString(R.string.activities_music_open_string, note)
            else -> resources.getString(R.string.activities_music_fret, fret, note)
        }
    }

    /** Each string of a guitar shape in words, low E first, like "A string: Fret 3, C". */
    fun shape(
        voicing: GuitarVoicing,
        spell: (Int) -> String,
    ): List<String> =
        Guitar.tuning.indices.map {
            resources.getString(R.string.activities_music_string_position, string(it), position(it, voicing[it], spell))
        }

    private companion object {
        val OPEN_STRINGS = listOf("E", "A", "D", "G", "B", "E")
    }
}

@Composable
fun rememberMusicLabels(): MusicLabels {
    val resources = LocalResources.current
    val language = currentLocale().language
    return remember(resources, language) { MusicLabels(resources, language) }
}
