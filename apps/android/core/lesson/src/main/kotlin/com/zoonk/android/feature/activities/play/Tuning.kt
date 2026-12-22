package com.zoonk.android.feature.activities.play

import com.zoonk.android.feature.activities.listening.readString
import com.zoonk.android.feature.activities.music.MusicNotes.OCTAVE
import kotlin.math.abs
import kotlin.math.roundToInt

enum class TuningDirection { Higher, Lower }

data class TuningView(
    /** Below zero is flat. Null until something sounds. */
    val cents: Int?,
    val current: Int,
    /**
     * Which way the string's sound must go, for a learner who hears it instead of seeing the needle: it changes only once the
     * string is clearly off the other way.
     */
    val direction: TuningDirection?,
    val toleranceCents: Double,
    val tuned: List<Boolean>,
) {
    val isDone: Boolean get() = tuned.all { it }
    val isInTune: Boolean get() = cents != null && abs(cents) <= toleranceCents
}

/** Goes string by string, and follows the learner to another when they pluck one that's near its note. */
internal class Tuning(
    private val strings: List<Int>,
    private val inTuneCents: Double,
    now: Double,
) {
    private var heldSince: Double? = null
    private var lean: Lean? = null
    private var since = now

    var view = TuningView(cents = null, current = 0, direction = null, toleranceCents = inTuneCents, tuned = strings.map { false })
        private set

    /** Takes the steady pitch the listener reads, null while nothing holds. */
    fun read(
        midi: Double?,
        at: Double,
    ): TuningView {
        if (midi == null) {
            heldSince = null
            lean = null
            return view
        }

        val named = namedString(midi)

        // One already tuned rings on while the hand moves to the next.
        if (named != null && view.tuned[named]) return view
        if (named != null && named != view.current) moveTo(named, at, view.tuned)

        val cents = centsFrom(midi, strings[view.current])
        val tolerance = if (at - since > PATIENCE_MS) inTuneCents * 2 else inTuneCents
        view = view.copy(cents = cents, toleranceCents = tolerance)

        if (!view.isInTune) {
            heldSince = null
            turn(if (cents < 0) TuningDirection.Higher else TuningDirection.Lower, at)
            return view
        }

        lean = null
        val held = heldSince ?: at.also { heldSince = it }

        if (at - held >= HOLD_MS) {
            val tuned = view.tuned.mapIndexed { string, wasTuned -> wasTuned || string == view.current }
            moveTo(tuned.indexOf(false).takeIf { it >= 0 } ?: view.current, at, tuned)
        }

        return view
    }

    private fun moveTo(
        current: Int,
        at: Double,
        tuned: List<Boolean>,
    ) {
        since = at
        heldSince = null
        lean = null
        view = TuningView(cents = null, current = current, direction = null, toleranceCents = inTuneCents, tuned = tuned)
    }

    private fun turn(
        direction: TuningDirection,
        at: Double,
    ) {
        val current = lean?.takeIf { it.direction == direction } ?: Lean(direction, at)
        lean = current
        if (at - current.since >= SETTLE_MS) view = view.copy(direction = direction)
    }

    /** The string plucked, when the pitch is close enough to one string's own note to say. */
    private fun namedString(midi: Double): Int? = readString(midi, strings)?.takeIf { abs(it.cents) <= OWN_CENTS }?.stringIndex

    private fun centsFrom(
        midi: Double,
        open: Int,
    ): Int {
        val distance = midi - open
        return ((distance - OCTAVE * (distance / OCTAVE).roundToInt()) * CENTS).roundToInt()
    }

    private class Lean(
        val direction: TuningDirection,
        val since: Double,
    )

    private companion object {
        const val CENTS = 100
        const val HOLD_MS = 200

        /** A string sounds sharp as it's plucked, so which way to turn waits for it to settle. */
        const val SETTLE_MS = 400

        /** Cheap pegs move in jumps, so a string that takes long gets twice the room. */
        const val PATIENCE_MS = 10_000

        /** Only a string this close to its own note is taken for it, so a slack one isn't mistaken for the one below. */
        const val OWN_CENTS = 50
    }
}
