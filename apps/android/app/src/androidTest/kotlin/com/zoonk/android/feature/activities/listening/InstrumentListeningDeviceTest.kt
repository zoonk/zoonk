package com.zoonk.android.feature.activities.listening

import android.Manifest
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.zoonk.android.feature.activities.music.MusicAudio
import com.zoonk.android.feature.activities.music.MusicClock
import com.zoonk.android.feature.activities.music.MusicInstrument
import com.zoonk.android.feature.activities.music.MusicSound
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class InstrumentListeningDeviceTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    @Before
    fun grantMicrophone() {
        InstrumentationRegistry.getInstrumentation().uiAutomation.grantRuntimePermission(
            context.packageName,
            Manifest.permission.RECORD_AUDIO,
        )
    }

    private fun microphoneThread() = Thread.getAllStackTraces().keys.firstOrNull { it.name == "InstrumentListening" }

    @Test
    fun theMicrophoneKeepsUpWhileTheAppPlaysAndIsLetGoOnClose() =
        runBlocking {
            var newest: Heard? = null
            var ended = 0
            val music = withContext(Dispatchers.Main) { MusicAudio(context) }
            val listening = withContext(Dispatchers.Main) { InstrumentListening(context, music) }

            withContext(Dispatchers.Main) {
                listening.onHeard = { newest = it }
                listening.onEnded = { ended += 1 }
                listening.setTarget(ListenTarget.Chord(listOf(0, 4, 7)))
                listening.open()
                music.play(MusicSound.together(listOf(60, 64, 67)), MusicInstrument.Piano)
            }
            delay(4_000)

            withContext(Dispatchers.Main) {
                val heard = requireNotNull(newest)
                val behind = MusicClock.now() - heard.openedAt - heard.reading.seconds
                Log.i("InstrumentListening", "Heard ${heard.reading.seconds} s, $behind s behind")

                assertEquals(InstrumentListening.Status.Listening, listening.status)
                assertEquals(0, ended)
                assertTrue("${heard.reading.seconds} s", heard.reading.seconds > 2)
                assertTrue("$behind s behind", behind in 0.0..0.5)

                listening.close()
                music.release()
            }
            delay(500)
            assertEquals(null, microphoneThread())
        }
}
