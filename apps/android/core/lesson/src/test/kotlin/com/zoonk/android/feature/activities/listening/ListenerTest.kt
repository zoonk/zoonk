package com.zoonk.android.feature.activities.listening

import com.zoonk.android.feature.activities.listening.ListeningFixtures.ChordVerdict
import com.zoonk.android.feature.activities.listening.ListeningFixtures.NoteVerdict
import com.zoonk.android.feature.activities.listening.ListeningFixtures.expected
import org.junit.Assert.assertEquals
import org.junit.Test

class ListenerTest {
    private val none = emptyList<ListenerEvent>()

    private fun answers(
        sound: String,
        target: ListenTarget,
    ): List<ListenerEvent> {
        val recorded = ListeningFixtures.sound(sound)
        val listener = Listener(recorded.sampleRate)
        listener.setTarget(target)
        return listener.push(recorded.samples)
    }

    @Test
    fun chordsGetTheWebsAnswers() {
        for (case in expected.chords) {
            val heard = answers(case.sound, ListenTarget.Chord(case.asked)).filterIsInstance<ListenerEvent.Chord>()
            val verdicts = heard.map { ChordVerdict(it.check.foreign, it.check.isRight, it.check.missing) }

            assertEquals("${case.sound} asked for ${case.asked}", case.verdicts, verdicts)
        }
    }

    @Test
    fun notesGetTheWebsAnswers() {
        for (case in expected.notes) {
            val heard = answers(case.sound, ListenTarget.Note(case.asked)).filterIsInstance<ListenerEvent.Note>().map { it.note }
            val message = "${case.sound} asked for ${case.asked}"

            assertEquals(message, case.verdicts, heard.map { NoteVerdict(it.match.name.lowercase(), it.midi) })
            assertEquals(message, case.cents.toDouble(), heard.first().cents.toDouble(), expected.withinCents.toDouble())
        }
    }

    @Test
    fun eachStrumIsTimed() {
        val starts = answers("guitar-g-then-d", ListenTarget.Note(A3)).filterIsInstance<ListenerEvent.Start>().map { it.at }

        assertEquals(expected.strumSeconds.size, starts.size)
        expected.strumSeconds.zip(starts).forEach { (strum, start) -> assertEquals(strum, start, expected.withinSeconds) }
    }

    @Test
    fun aSoundTheAppMakesIsNeverCreditedEvenWhileItRingsOn() {
        val sound = ListeningFixtures.sound("piano-a3")
        val listener = Listener(sound.sampleRate)
        listener.setTarget(ListenTarget.Note(A3))
        listener.pause()
        val whilePlaying = listener.push(sound.firstHalf)
        listener.resume()

        assertEquals(none, whilePlaying + listener.push(sound.secondHalf))
    }

    @Test
    fun aNoteStillRingingFromTheQuestionBeforeIsNeverCredited() {
        val sound = ListeningFixtures.sound("piano-a3")
        val listener = Listener(sound.sampleRate)
        listener.setTarget(ListenTarget.Note(A3 + 1))
        listener.push(sound.firstHalf)
        listener.setTarget(ListenTarget.Note(A3))

        assertEquals(none, listener.push(sound.secondHalf))
    }

    @Test
    fun aSilentRoomGetsNoAnswer() {
        val listener = Listener(sampleRate = 48_000)
        listener.setTarget(ListenTarget.Note(A3))

        assertEquals(none, listener.push(FloatArray(48_000)))
    }

    private companion object {
        const val A3 = 57
    }
}
