package com.zoonk.android.feature.activities.play

import com.zoonk.android.feature.activities.listening.ChordCheck
import com.zoonk.android.feature.activities.listening.HeardNote
import com.zoonk.android.feature.activities.listening.ListenTarget
import com.zoonk.android.feature.activities.listening.ListenerEvent
import com.zoonk.android.feature.activities.listening.NoteMatch
import com.zoonk.api.models.PlayMark
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The cases of main's `play-session.test.ts`: a clock moved by hand, and an ear that hears what the test says was played. */
class PlaySessionTest {
    private class OpenSet(
        val set: PlaySet,
        private val tunes: Boolean = false,
        work: PlayWork = PlayWork.start(set),
    ) : PlayEar,
        PlaySound {
        var clock = 0.0
        val shown = mutableListOf<List<PlayNote>>()
        val clicks = mutableListOf<Double>()
        var isDeaf = false
        var asked: ListenTarget? = null
        val session = PlaySession(set, sound = this, work = work, now = { clock })

        val read get() = session.snapshot
        val played get() = read.work.toPlayedSet(set)

        init {
            start()
        }

        fun start() = session.start(this, tunes)

        override fun setTarget(target: ListenTarget?) {
            asked = target
        }

        override fun pause() {
            isDeaf = true
        }

        override fun resume() {
            isDeaf = false
        }

        override fun click(inMs: Double) {
            clicks += clock + inMs
        }

        override fun play(notes: List<PlayNote>): Double {
            shown += notes
            return 0.0
        }

        override fun stop() = Unit

        fun wait(
            ms: Double,
            midi: Double? = null,
        ) {
            val until = clock + ms

            while (clock < until) {
                clock += TICK_MS
                session.tick()
                session.hear(emptyList(), midi)
            }
        }

        fun right() = hear(NoteMatch.Right)

        fun hear(
            match: NoteMatch,
            missing: List<Int> = emptyList(),
        ) {
            wait(SECOND)
            session.hear(listOf(HeardEvent(clock, toEvent(match, missing))), null)
        }

        fun strike() {
            wait(SECOND)
            session.hear(listOf(HeardEvent(clock, ListenerEvent.Start(0.0))), null)
        }

        /** The listener names the note again, from a start [ms] ago. */
        fun swell(ms: Double) = session.hear(listOf(HeardEvent(clock - ms, toEvent(NoteMatch.Right, emptyList()))), null)

        private fun toEvent(
            match: NoteMatch,
            missing: List<Int>,
        ): ListenerEvent =
            when (val target = asked) {
                is ListenTarget.Chord -> {
                    val isRight = match == NoteMatch.Right
                    ListenerEvent.Chord(0.0, 0.0, ChordCheck(foreign = emptyList(), isRight, missing, sounding = emptyList()))
                }

                else -> {
                    ListenerEvent.Note(0.0, 0.0, HeardNote(0, match, (target as? ListenTarget.Note)?.midi ?: 0))
                }
            }
    }

    private val guitar = PlaySets.named("guitar")
    private val beat = PlaySets.named("onTheBeat")

    @Test
    fun everyInstrumentsSetPlaysFromStartToEnd() {
        PlaySets.names.forEach { name ->
            val set = OpenSet(PlaySets.named(name))
            if (set.read.stage == PlayStage.Humming) set.wait(SECOND, midi = 53.0)

            repeat(400) { if (set.read.stage == PlayStage.Playing) set.right() }

            assertEquals(name, PlayStage.Done, set.read.stage)
        }
    }

    @Test
    fun movesOnByItselfAsEachThingIsPlayedToTheEnd() {
        val set = OpenSet(guitar)

        repeat(NOTES + CHORDS) { set.right() }

        assertEquals(PlayStage.Done, set.read.stage)
        assertEquals(emptyList<List<PlayNote>>(), set.shown)
        assertTrue(set.played.listened)
        assertEquals(List(NOTES + CHORDS) { PlayMark.HEARD }, set.played.parts.flatMap { it.marks })
    }

    @Test
    fun asksForARepeatedNoteToBePlayedAgainHoweverTheHeldOneSwells() {
        val violin = PlaySets.named("violin")
        val note =
            violin.parts
                .first()
                .steps
                .filterIsInstance<PlayStep.Note>()
                .first()
                .copy(beats = 4.0)
        val set = OpenSet(violin.copy(parts = listOf(violin.parts.first().copy(pickup = 0.0, keepsTime = false, steps = List(3) { note }))))
        set.right()

        set.wait(SECOND)
        set.swell(2 * SECOND)

        assertEquals(1, set.read.step)

        set.right()

        assertEquals(2, set.read.step)
    }

    @Test
    fun countsANoteInAnotherOctave() {
        val set = OpenSet(guitar)

        set.hear(NoteMatch.Octave)

        assertEquals(1, set.read.step)
    }

    @Test
    fun playsTheTargetOnceAfterASilenceDeafToItselfThenWaitsAndPauses() {
        val set = OpenSet(guitar)

        set.wait(8.1 * SECOND)

        assertEquals(1, set.shown.size)
        assertTrue(set.isDeaf)

        set.wait(2 * SECOND)

        assertFalse(set.isDeaf)

        set.wait(100 * SECOND)

        assertEquals(1, set.shown.size)
        assertEquals(PlayStage.Playing to 0, set.read.stage to set.read.step)

        set.wait(20 * SECOND)

        assertEquals(PlayStage.Paused, set.read.stage)
    }

    @Test
    fun goesOnAfterAPauseFromTheStepItStoppedAt() {
        val set = OpenSet(guitar)
        set.right()
        set.session.pause()

        set.start()
        set.right()

        assertEquals(PlayStage.Playing to 2, set.read.stage to set.read.step)
    }

    @Test
    fun anUnfinishedSetOpensAgainWhereItWasAndOneOfAnotherSetDoesNot() {
        val set = OpenSet(guitar)
        repeat(NOTES + 1) { set.right() }

        val kept = set.read.work.encode()
        val again = PlaySession(guitar, sound = set, work = requireNotNull(PlayWork.decode(kept, guitar)), now = { set.clock })

        assertEquals(1 to 1, again.snapshot.work.part to again.snapshot.step)
        assertNull(PlayWork.decode(kept, beat))
    }

    @Test
    fun aSetLeftOnTheWebOrAnIphoneGoesOnAtTheSameStepAndIsKeptAsTheyKeepIt() {
        val left = Json.parseToJsonElement(File(System.getProperty("zoonk.playWork")!!).readText()).jsonObject

        left.forEach { (name, kept) ->
            val set = PlaySets.named(name)
            val saved = kept.jsonObject.getValue("work")
            val work = requireNotNull(PlayWork.decode(saved.toString(), set)) { name }
            val read = OpenSet(set, work = work).read

            assertEquals(name, saved, Json.parseToJsonElement(work.encode()))
            assertEquals(
                name,
                Triple(
                    PlayStage.Playing,
                    work.part,
                    kept.jsonObject
                        .getValue("step")
                        .jsonPrimitive.int,
                ),
                Triple(read.stage, read.work.part, read.step),
            )
        }
    }

    @Test
    fun aSetPlayedToItsEndOpensAgainOnWhatWasPlayed() {
        val set = OpenSet(beat)
        set.wait(FIRST_BEAT + 20 * SECOND)
        val kept = set.read.toKeep

        val again = PlaySession(beat, sound = set, work = kept, now = { set.clock })

        assertEquals(PlayStage.Done to kept, again.snapshot.stage to again.snapshot.work)
    }

    @Test
    fun letsAStepPassAfterEnoughMissesAndSaysSoInTheAnswer() {
        val set = OpenSet(guitar)

        repeat(5) { set.hear(NoteMatch.Other) }

        assertEquals(PlayHint(null) to 0, set.read.hint to set.read.step)

        set.hear(NoteMatch.Other)
        repeat(NOTES + CHORDS - 1) { set.right() }

        assertEquals(PlayStage.Done, set.read.stage)
        assertEquals(listOf(PlayMark.HELPED) + List(NOTES - 1) { PlayMark.HEARD }, set.played.parts[0].marks)
    }

    @Test
    fun playsAPartAlongAfterTwoPassedInARowAndListensAgainFromTheNext() {
        val set = OpenSet(guitar)

        repeat(12) { set.hear(NoteMatch.Other) }

        assertTrue(set.read.work.isAlong)
        assertFalse(set.read.toKeep.isAlong)
        assertTrue(set.isDeaf)

        while (set.read.work.part == 0) set.wait(100.0)
        set.wait(SECOND)

        assertEquals(PlayStage.Playing to false, set.read.stage to set.read.work.isAlong)
        assertFalse(set.isDeaf)

        repeat(CHORDS) { set.right() }

        assertEquals(PlayStage.Done, set.read.stage)
        assertEquals(List(2) { PlayMark.HELPED } + List(NOTES - 2) { PlayMark.ALONG }, set.played.parts[0].marks)
        assertEquals(
            setOf(PlayMark.HEARD),
            set.played.parts
                .drop(1)
                .flatMap { it.marks }
                .toSet(),
        )
    }

    @Test
    fun playsTheWholeSetAlongWhenThereIsNoMicrophone() {
        val set = OpenSet(guitar)
        set.session.pause()

        set.session.start(ear = null)
        set.wait(120 * SECOND)

        assertEquals(PlayStage.Done, set.read.stage)
        assertEquals(3, set.shown.size)
    }

    @Test
    fun ringsTheOneStringThatCarriesANoteMissingTwiceAndNoneWhenTwoShareIt() {
        val set = OpenSet(guitar)
        repeat(NOTES) { set.right() }

        repeat(3) { set.hear(NoteMatch.Other, missing = listOf(LOW_G % 12)) }

        assertEquals(PlayHint(LOW_G), set.read.hint)

        set.right()
        repeat(3) { set.hear(NoteMatch.Other, missing = listOf(4)) }

        assertEquals(PlayHint(null), set.read.hint)
    }

    @Test
    fun countsInWithTheEarClosedThenGoesOnWhetherOrNotAnythingIsHeard() {
        val set = OpenSet(beat)

        assertEquals(4, set.clicks.size)
        assertTrue(set.isDeaf)

        set.wait(FIRST_BEAT)

        assertFalse(set.isDeaf)

        set.wait(20 * SECOND)

        assertEquals(PlayStage.Done, set.read.stage)
        assertEquals(
            setOf(PlayMark.MISSED),
            set.played.parts[0]
                .marks
                .toSet(),
        )
    }

    @Test
    fun countsANoteStruckAgainWhileItRingsAndNotSomeoneTalking() {
        val set = OpenSet(beat)
        set.wait(FIRST_BEAT - SECOND)

        set.strike()
        set.wait(BEAT_MS / 2, midi = 59.0)
        set.wait(BEAT_MS / 2)
        set.wait(2 * BEAT_MS, midi = 60.0)

        assertEquals(
            listOf(PlayMark.HEARD, PlayMark.MISSED),
            set.read.work.marks[0]
                .take(2),
        )
    }

    @Test
    fun startsAPartThatKeepsTimeOverAfterAPause() {
        val set = OpenSet(beat)
        set.wait(FIRST_BEAT + 2 * BEAT_MS)

        set.session.pause()

        assertEquals(emptyList<PlayMark>() to 0, set.read.work.marks[0] to set.read.step)
    }

    @Test
    fun startsAPartThatKeepsTimeOverWhenTheSetIsOpenedAgain() {
        val work =
            PlayWork.start(beat).let { start ->
                start.copy(
                    listened = true,
                    marks =
                        start.marks.mapIndexed { index, _ ->
                            if (index ==
                                0
                            ) {
                                List(2) { PlayMark.MISSED }
                            } else {
                                emptyList()
                            }
                        },
                )
            }

        val set = OpenSet(beat, work = work)

        assertEquals(emptyList<PlayMark>() to 0, set.read.work.marks[0] to set.read.step)
    }

    @Test
    fun tunesStringByStringTakingNeitherOneThatRingsOnNorASlackOneForAnother() {
        val set = OpenSet(guitar, tunes = true)

        set.wait(SECOND, midi = 40.0)

        assertEquals(null to 1, set.read.tuning?.let { it.cents to it.current })

        set.wait(SECOND, midi = 42.0)

        assertEquals(-300 to 1, set.read.tuning?.let { it.cents to it.current })
        assertEquals(TuningDirection.Higher, set.read.tuning?.direction)

        set.wait(SECOND, midi = 45.2)

        assertEquals(TuningDirection.Lower, set.read.tuning?.direction)

        listOf(45.0, 50.0, 55.0, 59.0, 64.0).forEach { set.wait(SECOND, midi = it) }

        assertEquals(PlayStage.Playing to null, set.read.stage to set.read.tuning)
    }

    @Test
    fun asksASingerForTheNotesOfTheirOwnKey() {
        val set = OpenSet(PlaySets.named("voice"))

        set.wait(SECOND, midi = 53.0)

        assertEquals(PlayStage.Playing to -7, set.read.stage to set.read.work.transpose)
        assertEquals(ListenTarget.Note(57), set.asked)
        assertEquals(
            listOf(57),
            set.shown
                .last()
                .first()
                .midis,
        )
    }

    private companion object {
        const val TICK_MS = 50.0
        const val SECOND = 1000.0
        const val BEAT_MS = 750.0
        const val FIRST_BEAT = 1500 + 4 * BEAT_MS
        const val NOTES = 6
        const val CHORDS = 10
        const val LOW_G = 55
    }
}
