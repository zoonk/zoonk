package com.zoonk.android.feature.activities.listening

import android.Manifest
import android.app.Application
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.music.MusicAudio
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowAudioRecord
import org.robolectric.shadows.ShadowLooper
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class InstrumentListeningTest {
    private val context = ApplicationProvider.getApplicationContext<Application>()
    private val music = MusicAudio(context)
    private val listening = InstrumentListening(context, music)
    private val answers = mutableListOf<ListenerEvent.Chord>()
    private var ended = 0

    /** Plays a C chord to the microphone, then nothing more until the test ends. */
    private class Chord : ShadowAudioRecord.AudioRecordSource {
        val judged = CountDownLatch(1)
        val finished = CountDownLatch(1)
        private val samples = ListeningFixtures.sound("guitar-c-chord-48khz").samples
        private var played = 0

        override fun readInFloatArray(
            audioData: FloatArray,
            offsetInFloats: Int,
            sizeInFloats: Int,
            isBlocking: Boolean,
        ): Int {
            if (played + sizeInFloats > samples.size) {
                judged.countDown()
                finished.await(TIMEOUT_SECONDS, TimeUnit.SECONDS)
                return 0
            }

            samples.copyInto(audioData, offsetInFloats, played, played + sizeInFloats)
            played += sizeInFloats
            return sizeInFloats
        }
    }

    private val microphone = Chord()

    @Before
    fun playAChord() {
        shadowOf(context).grantPermissions(Manifest.permission.RECORD_AUDIO)
        ShadowAudioRecord.setSourceProvider { microphone }
        listening.onHeard = { heard -> answers += heard.events.filterIsInstance<ListenerEvent.Chord>() }
        listening.onEnded = { ended += 1 }
        listening.setTarget(C_MAJOR)
        listening.open()
        assertTrue(microphone.judged.await(TIMEOUT_SECONDS, TimeUnit.SECONDS))
    }

    @After
    fun stop() {
        listening.close()
        microphone.finished.countDown()
        music.release()
        ShadowAudioRecord.clearSource()
    }

    @Test
    fun aChordPlayedIsHeardAndACallEndsTheMicrophoneOnce() {
        ShadowLooper.idleMainLooper()

        assertEquals(listOf(true), answers.map { it.check.isRight })
        assertEquals(InstrumentListening.Status.Listening, listening.status)

        music.onInterruption?.invoke()

        assertEquals(InstrumentListening.Status.Closed, listening.status)
        assertEquals(1, ended)
    }

    @Test
    fun anAnswerToTheQuestionBeforeNeverArrivesAfterTheNextIsAsked() {
        listening.setTarget(ListenTarget.Chord(listOf(2, 7, 11)))
        ShadowLooper.idleMainLooper()

        assertEquals(InstrumentListening.Status.Listening, listening.status)
        assertEquals(emptyList<ListenerEvent>(), answers)
    }

    @Test
    fun aStrumInTimeStillGetsItsAnswerOnceTheNextIsAsked() {
        listening.setTarget(C_MAJOR.copy(inTime = true))
        ShadowLooper.idleMainLooper()

        assertEquals(listOf(true), answers.map { it.check.isRight })
    }

    private companion object {
        const val TIMEOUT_SECONDS = 20L
        val C_MAJOR = ListenTarget.Chord(listOf(0, 4, 7))
    }
}
