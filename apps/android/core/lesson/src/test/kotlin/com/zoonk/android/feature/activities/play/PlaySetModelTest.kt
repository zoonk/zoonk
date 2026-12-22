package com.zoonk.android.feature.activities.play

import android.Manifest
import android.app.Application
import androidx.lifecycle.SavedStateHandle
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.listening.ListeningFixtures
import com.zoonk.android.feature.activities.music.ChordQuality
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowAudioRecord
import org.robolectric.shadows.ShadowLooper
import java.util.concurrent.TimeUnit

/** The set on a real microphone's thread: it hears what is played, and lets the microphone go. */
@RunWith(AndroidJUnit4::class)
class PlaySetModelTest {
    private val context = ApplicationProvider.getApplicationContext<Application>()
    private val guitar = PlaySets.named("guitar")

    /** One C chord to play, which is what the recording holds. */
    private val oneChord =
        guitar.copy(
            parts =
                guitar.parts.take(1).map { part ->
                    val chord = guitar.parts[2].steps.first() as PlayStep.Chord
                    part.copy(
                        times = 1,
                        steps = listOf(chord.copy(root = "C", quality = ChordQuality.Major, pitchClasses = listOf(0, 4, 7))),
                    )
                },
        )

    /** The recording over and over with a second's rest between, faster than a microphone gives it. */
    private class Playing : ShadowAudioRecord.AudioRecordSource {
        private val samples = ListeningFixtures.sound("guitar-c-chord-48khz").samples
        private var played = 0

        override fun readInFloatArray(
            audioData: FloatArray,
            offsetInFloats: Int,
            sizeInFloats: Int,
            isBlocking: Boolean,
        ): Int {
            Thread.sleep(1)
            for (index in 0 until sizeInFloats) {
                audioData[offsetInFloats + index] =
                    samples.getOrElse((played + index) % (samples.size + REST)) { 0f }
            }
            played += sizeInFloats
            return sizeInFloats
        }

        private companion object {
            const val REST = 48_000
        }
    }

    private val microphone = Playing()

    private fun open(set: PlaySet): PlaySetModel {
        TunedOnDevice(context).keepTuned(set.instrument)
        return PlaySetModel(context, set, work = null, SavedStateHandle())
    }

    private fun waitFor(isTrue: () -> Boolean) {
        val until = System.nanoTime() + TimeUnit.SECONDS.toNanos(20)
        while (!isTrue() && System.nanoTime() < until) {
            Thread.sleep(5)
            ShadowLooper.idleMainLooper(40, TimeUnit.MILLISECONDS)
        }
        assertTrue(isTrue())
    }

    private fun isMicrophoneOpen() = Thread.getAllStackTraces().keys.any { it.name == "InstrumentListening" && it.isAlive }

    @After
    fun stop() = ShadowAudioRecord.clearSource()

    @Test
    fun aChordPlayedFinishesItsSetAndTheMicrophoneIsLetGo() {
        shadowOf(context).grantPermissions(Manifest.permission.RECORD_AUDIO)
        ShadowAudioRecord.setSourceProvider { microphone }
        val model = open(oneChord)

        model.start()
        waitFor { model.snapshot.stage == PlayStage.Done }

        assertEquals(listOf(listOf(PlayMark.Heard)), model.played?.marks)
        waitFor { !isMicrophoneOpen() }
    }

    @Test
    fun pausingLetsTheMicrophoneGo() {
        shadowOf(context).grantPermissions(Manifest.permission.RECORD_AUDIO)
        ShadowAudioRecord.setSourceProvider { microphone }
        val model = open(guitar)
        model.start()
        waitFor { model.snapshot.stage == PlayStage.Playing }

        model.pause()

        assertEquals(PlayStage.Paused, model.snapshot.stage)
        waitFor { !isMicrophoneOpen() }
    }

    @Test
    fun aRefusedMicrophonePlaysTheSetAlong() {
        shadowOf(context).denyPermissions(Manifest.permission.RECORD_AUDIO)
        val model = open(guitar)

        model.start()

        assertTrue(model.isMicrophoneOff)
        assertTrue(model.snapshot.work.isAlong)
        assertFalse(model.snapshot.work.listened)
        assertEquals(PlayStage.Playing, model.snapshot.stage)
        model.pause()
    }
}
