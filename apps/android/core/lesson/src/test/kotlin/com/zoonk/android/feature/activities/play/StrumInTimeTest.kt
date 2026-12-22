package com.zoonk.android.feature.activities.play

import com.zoonk.android.feature.activities.listening.ListenTarget
import com.zoonk.android.feature.activities.listening.Listener
import com.zoonk.android.feature.activities.listening.ListeningFixtures
import com.zoonk.api.models.PlayMark
import org.junit.Assert.assertEquals
import org.junit.Test

/** The cases of main's `strum-in-time.test.ts`: the recorded C chord on every strum of a part that keeps time. */
class StrumInTimeTest {
    private val chord = ListeningFixtures.sound("guitar-c-chord-48khz")

    private class Silent : PlaySound {
        override fun click(inMs: Double) = Unit

        override fun play(notes: List<PlayNote>) = 0.0

        override fun stop() = Unit
    }

    private class Ear(
        private val listener: Listener,
    ) : PlayEar {
        override fun setTarget(target: ListenTarget?) = listener.setTarget(target)

        override fun pause() = listener.pause()

        override fun resume() = listener.resume()
    }

    /** Two strums to a beat, then a rest: the least time a chord has to be judged in. */
    private fun setAsking(pitchClasses: List<Int>): PlaySet {
        val guitar = PlaySets.named("guitar")
        val part = guitar.parts.first { part -> part.steps.any { it is PlayStep.Chord } }
        val asked = part.steps.first { it is PlayStep.Chord } as PlayStep.Chord
        val strums = listOf(1.0, 0.5, 0.5, 1.0).map { asked.copy(beats = it, pitchClasses = pitchClasses) }
        return guitar.copy(parts = listOf(part.copy(keepsTime = true, tempo = 50, times = 2, steps = strums + PlayStep.Rest(1.0))))
    }

    private fun heard(
        pitchClasses: List<Int>,
        offsets: List<Int>,
    ): Double {
        val set = setAsking(pitchClasses)
        val listener = Listener(chord.sampleRate)
        var clock = 0.0
        val session = PlaySession(set, sound = Silent(), work = PlayWork.start(set), now = { clock })
        session.start(Ear(listener), tunes = false)

        val timeline = requireNotNull(session.snapshot.timeline)
        val input = FloatArray(((timeline.endsAt + TAIL_MS) * chord.sampleRate / MS).toInt())

        timeline.starts.forEachIndexed { index, start ->
            if (set.parts[0].sequence[index] is PlayStep.Chord) {
                val at = (start + offsets[index % offsets.size] - STRUCK_MS) * chord.sampleRate / MS
                chord.samples.copyInto(input, at.toInt())
            }
        }

        for (from in input.indices step CHUNK) {
            clock = (from + CHUNK) * MS / chord.sampleRate
            val events = listener.push(input.copyOfRange(from, minOf(input.size, from + CHUNK)))
            session.hear(events.map { HeardEvent(it.at * MS, it) }, listener.reading.midi)
            session.tick()
        }

        val sounds =
            session.snapshot.work.marks[0]
                .filter { it != PlayMark.REST }
        return sounds.count { it == PlayMark.HEARD }.toDouble() / sounds.size
    }

    @Test
    fun everyChordStrummedOnTheBeatEarlyLateOrUnevenlyIsHeard() {
        listOf(listOf(0), listOf(-40), listOf(150), listOf(-90, 110, -30, 140, 60)).forEach { offsets ->
            assertEquals("$offsets ms from the beat", 1.0, heard(listOf(0, 4, 7), offsets), 0.0)
        }
    }

    @Test
    fun anotherChordIsNotTakenForTheOneAsked() {
        assertEquals(0.0, heard(listOf(0, 4, 9), listOf(0)), 0.0)
    }

    private companion object {
        const val CHUNK = 1024
        const val MS = 1000.0

        /** Where the recorded C chord is struck. */
        const val STRUCK_MS = 60
        const val TAIL_MS = 1500
    }
}
