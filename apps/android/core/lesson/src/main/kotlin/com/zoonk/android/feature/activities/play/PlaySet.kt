package com.zoonk.android.feature.activities.play

import com.zoonk.android.feature.activities.music.ChordQuality
import com.zoonk.api.models.InstrumentId
import com.zoonk.api.models.PlayDrawing
import com.zoonk.api.models.PlayDrawingFretsStringsInner
import com.zoonk.api.models.PlayDrawingHolesHolesInner
import com.zoonk.api.models.PlayLimits
import com.zoonk.api.models.PlayPosition
import com.zoonk.api.models.PlayPositionKeysKeysInner
import com.zoonk.api.models.PlayScore
import com.zoonk.api.models.PlayScoreChord
import com.zoonk.api.models.PlayScorePart
import com.zoonk.api.models.PlayScoreStep

/** Core's score as the app draws, sounds and judges it. */
data class PlaySet(
    val instrument: InstrumentId,
    val drawing: Drawing,
    val limits: PlayLimits,
    val parts: List<PlayPart>,
) {
    /** The instrument itself, and what its positions are drawn on. */
    sealed interface Drawing {
        /** Low string first. Without frets a finger lands on the exact spot, as on a violin. */
        data class Neck(
            val strings: List<OpenString>,
            val hasFrets: Boolean,
        ) : Drawing

        data object Keys : Drawing

        data class Valves(
            val count: Int,
        ) : Drawing

        data class Slide(
            val positions: Int,
        ) : Drawing

        data class Holes(
            val holes: List<PlayDrawingHolesHolesInner>,
        ) : Drawing

        data object Voice : Drawing
    }

    val strings: List<OpenString>? get() = (drawing as? Drawing.Neck)?.strings
    val says: PlaySays get() = if (drawing == Drawing.Voice) PlaySays.Sung else PlaySays.Played
}

data class OpenString(
    val midi: Int,
    val written: String,
)

data class PlayPart(
    val key: String,
    val title: String?,
    val keepsTime: Boolean,
    val tempo: Int,
    val beatsPerBar: Int,
    val pickup: Double,
    val times: Int,
    val tonicMidi: Int,
    val view: View,
    val abc: String?,
    /** Once through; [sequence] has the repeats. */
    val steps: List<PlayStep>,
) {
    enum class View { Blocks, Staff, Tab }

    val sequence: List<PlayStep> = List(times) { steps }.flatten()

    /** The beat each step of [sequence] starts on, and the one the last ends on. */
    val beats: List<Double> = sequence.runningFold(0.0) { beat, step -> beat + step.beats }
}

sealed interface PlayStep {
    val beats: Double

    sealed interface Sounded : PlayStep {
        val position: Position
        val midis: List<Int>

        /** The name of each of [midis], spelled for the key or the chord. */
        val names: List<String>
    }

    data class Note(
        override val beats: Double,
        val midi: Int,
        val written: String,
        override val position: Position,
    ) : Sounded {
        override val midis: List<Int> get() = listOf(midi)
        override val names: List<String> get() = listOf(written)
    }

    data class Chord(
        override val beats: Double,
        override val midis: List<Int>,
        override val names: List<String>,
        val pitchClasses: List<Int>,
        val root: String,
        val quality: ChordQuality,
        override val position: Position,
    ) : Sounded

    data class Rest(
        override val beats: Double,
    ) : PlayStep
}

/** Whether two steps ask for the same thing, however long each lasts. */
fun PlayStep.asksTheSameAs(other: PlayStep): Boolean = lasting(0.0) == other.lasting(0.0)

private fun PlayStep.lasting(beats: Double): PlayStep =
    when (this) {
        is PlayStep.Note -> copy(beats = beats)
        is PlayStep.Chord -> copy(beats = beats)
        is PlayStep.Rest -> copy(beats = beats)
    }

/** The step at [step], or the next one that sounds: a rest shows what comes after it, for the hands to get there in time. */
fun List<PlayStep>.soundedFrom(step: Int): Int? =
    (step until size).firstOrNull { this[it] is PlayStep.Sounded } ?: indexOfLast { it is PlayStep.Sounded }.takeIf { it >= 0 }

/** Where the hands go. */
sealed interface Position {
    data class Press(
        val fret: Int,
        val finger: Int?,
        val midi: Int,
    )

    /** One entry per string, low first; null isn't played. */
    data class Neck(
        val strings: List<Press?>,
    ) : Position

    data class Key(
        val midi: Int,
        val finger: Int?,
        val isLeftHand: Boolean,
    )

    data class Keys(
        val keys: List<Key>,
    ) : Position

    data class Valves(
        val pressed: List<Int>,
        val partial: Int,
    ) : Position

    data class Slide(
        val place: Int,
        val partial: Int,
    ) : Position

    data class Holes(
        val closed: List<String>,
    ) : Position

    data class Height(
        val semitones: Int,
    ) : Position
}

/** Null when it holds something this version of the app doesn't know how to play. */
fun PlayScore.toPlaySet(): PlaySet? {
    val drawing = instrument.drawing.toDrawing() ?: return null
    val strings = (drawing as? PlaySet.Drawing.Neck)?.strings?.size ?: 0

    return PlaySet(
        instrument = instrument.id,
        drawing = drawing,
        limits = limits,
        parts = parts.map { it.toPart(strings) ?: return null },
    )
}

private fun PlayDrawing.toDrawing(): PlaySet.Drawing? =
    when (this) {
        is PlayDrawing.PlayDrawingFretsValue -> PlaySet.Drawing.Neck(value.strings.map { it.toOpenString() }, hasFrets = true)
        is PlayDrawing.PlayDrawingStringValue -> PlaySet.Drawing.Neck(value.strings.map { it.toOpenString() }, hasFrets = false)
        is PlayDrawing.PlayDrawingKeysValue -> PlaySet.Drawing.Keys
        is PlayDrawing.PlayDrawingValvesValue -> PlaySet.Drawing.Valves(value.valves.toInt())
        is PlayDrawing.PlayDrawingSlideValue -> PlaySet.Drawing.Slide(value.positions.toInt())
        is PlayDrawing.PlayDrawingHolesValue -> PlaySet.Drawing.Holes(value.holes)
        is PlayDrawing.PlayDrawingHeightValue -> PlaySet.Drawing.Voice
        is PlayDrawing.PlayDrawingUnknownValue -> null
    }

private fun PlayDrawingFretsStringsInner.toOpenString() = OpenString(midi.toInt(), written)

private fun PlayScorePart.toPart(strings: Int): PlayPart? =
    PlayPart(
        key = key,
        title = title,
        keepsTime = pace == PlayScorePart.Pace.BEAT,
        tempo = tempo.toInt(),
        beatsPerBar = beatsPerBar.toInt(),
        pickup = pickup ?: 0.0,
        times = times.toInt(),
        tonicMidi = tonicMidi.toInt(),
        view =
            when (view) {
                PlayScorePart.View.BLOCKS, PlayScorePart.View.UNKNOWN_DEFAULT_OPEN_API -> PlayPart.View.Blocks
                PlayScorePart.View.STAFF -> PlayPart.View.Staff
                PlayScorePart.View.TAB -> PlayPart.View.Tab
            },
        abc = abc,
        steps = steps.map { it.toStep(strings) ?: return null },
    )

private fun PlayScoreStep.toStep(strings: Int): PlayStep? =
    when (this) {
        is PlayScoreStep.PlayScoreNoteValue -> {
            value.position.toPosition(strings)?.let { PlayStep.Note(value.beats, value.midi.toInt(), value.written, it) }
        }

        is PlayScoreStep.PlayScoreChordValue -> {
            value.toChord(strings)
        }

        is PlayScoreStep.PlayScoreRestValue -> {
            PlayStep.Rest(value.beats)
        }

        is PlayScoreStep.PlayScoreStepUnknownValue -> {
            null
        }
    }

private fun PlayScoreChord.toChord(strings: Int): PlayStep.Chord? {
    return PlayStep.Chord(
        beats = beats,
        midis = midis.map(Long::toInt),
        names = written,
        pitchClasses = pitchClasses.map(Long::toInt),
        root = root,
        quality =
            when (quality) {
                PlayScoreChord.Quality.AUGMENTED -> ChordQuality.Augmented
                PlayScoreChord.Quality.DIMINISHED -> ChordQuality.Diminished
                PlayScoreChord.Quality.DOMINANT7 -> ChordQuality.Dominant7
                PlayScoreChord.Quality.MAJOR -> ChordQuality.Major
                PlayScoreChord.Quality.MAJOR7 -> ChordQuality.Major7
                PlayScoreChord.Quality.MINOR -> ChordQuality.Minor
                PlayScoreChord.Quality.MINOR7 -> ChordQuality.Minor7
                PlayScoreChord.Quality.UNKNOWN_DEFAULT_OPEN_API -> return null
            },
        position = position.toPosition(strings) ?: return null,
    )
}

private fun PlayPosition.toPosition(strings: Int): Position? =
    when (this) {
        is PlayPosition.PlayPositionFretsValue -> {
            Position.Neck(
                value.strings.map { press ->
                    press?.let { Position.Press(it.fret.toInt(), it.finger?.toInt(), it.midi.toInt()) }
                },
            )
        }

        is PlayPosition.PlayPositionStringValue -> {
            val press = Position.Press(value.fret.toInt(), value.finger?.toInt(), value.midi.toInt())
            Position.Neck(List(strings) { string -> press.takeIf { string == value.string.toInt() } })
        }

        is PlayPosition.PlayPositionKeysValue -> {
            Position.Keys(
                value.propertyKeys.map {
                    Position.Key(it.midi.toInt(), it.finger?.toInt(), isLeftHand = it.hand == PlayPositionKeysKeysInner.Hand.LEFT)
                },
            )
        }

        is PlayPosition.PlayPositionValvesValue -> {
            Position.Valves(value.pressed.map(Long::toInt), value.partial.toInt())
        }

        is PlayPosition.PlayPositionSlideValue -> {
            Position.Slide(value.position.toInt(), value.partial.toInt())
        }

        is PlayPosition.PlayPositionHolesValue -> {
            Position.Holes(value.closed)
        }

        is PlayPosition.PlayPositionHeightValue -> {
            Position.Height(value.semitones.toInt())
        }

        is PlayPosition.PlayPositionUnknownValue -> {
            null
        }
    }
