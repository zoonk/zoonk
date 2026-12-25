package com.zoonk.android.feature.questions

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.feature.audio.PlaybackEnd
import com.zoonk.android.feature.audio.SpeechClips
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.VoiceFiles
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import java.io.File

/** Practice pauses and goes on; only a mock keeps the exam's number of plays, and says so once one too many is asked for. */
@RunWith(AndroidJUnit4::class)
class ListeningPlayerTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val output = HeldOutput()
    private var played by mutableIntStateOf(0)
    private val asked = mutableListOf<Unit>()

    @Test
    fun practiceGoesOnFromWhereItPaused() {
        show(mock = false)
        play(R.string.listening_play)
        output.positionMs = 1_200
        tap(R.string.listening_pause)
        play(R.string.listening_play)

        assertEquals(listOf(0L, 1_200L), output.starts)
    }

    @Test
    fun aMockNeverPausesAndRefusesOnePlayTooMany() {
        show(mock = true)
        play(R.string.listening_play)
        node(R.string.listening_playing).assertIsNotEnabled()
        output.end()
        waitFor { node(R.string.listening_play_again).assertIsEnabled() }
        tap(R.string.listening_play_again)

        compose.onNodeWithText(appString(R.string.listening_mock_refused)).assertIsDisplayed()
        assertEquals(1, asked.size)
        assertEquals(listOf(0L), output.starts)
    }

    private fun show(mock: Boolean) {
        val speech = speech()
        compose.setContent {
            ZoonkTheme {
                ListeningStimulus(
                    listening = ItemSet.Listening(playsValue = 1.0, audio = ItemSet.Listening.Audio("https://zoonk.test/hall.mp3", 3_000)),
                    speech = speech,
                    mock =
                        ServedPlays(limit = 1, played = played) {
                            asked += Unit
                            played++
                            true
                        }.takeIf { mock },
                )
            }
        }
    }

    private fun node(label: Int) = compose.onNodeWithContentDescription(appString(label))

    private fun tap(label: Int) {
        node(label).performClick()
        compose.waitForIdle()
    }

    /** The recording comes from a background thread. */
    private fun play(label: Int) {
        val before = output.starts.size
        tap(label)
        compose.waitUntil(WAIT_MS) { output.starts.size > before }
        compose.waitForIdle()
    }

    private fun waitFor(assertion: () -> Unit) = compose.waitUntil(WAIT_MS) { runCatching(assertion).isSuccess }

    private fun speech(): SpeechPlayer {
        val http =
            OkHttpClient
                .Builder()
                .addInterceptor { chain ->
                    Response
                        .Builder()
                        .request(chain.request())
                        .protocol(Protocol.HTTP_1_1)
                        .code(200)
                        .message("")
                        .body("mp3".toResponseBody())
                        .build()
                }.build()
        val sessions = FakeSession(AuthenticatedSession("ana", "token", "local"))
        return SpeechPlayer(
            clips = SpeechClips { _, _, _, _ -> error("A recording has no text to voice") },
            files = VoiceFiles(folder.root, http, { false }, sessions),
            output = output,
            sessions = sessions,
            scope = CoroutineScope(Dispatchers.Main),
        )
    }

    private class HeldOutput : AudioOutput {
        override var positionMs = 0L
        val starts = mutableListOf<Long>()
        private var playing: CompletableDeferred<PlaybackEnd>? = null

        override suspend fun play(
            file: File,
            rate: Float,
            fromMs: Long,
            onStart: () -> Unit,
        ): PlaybackEnd {
            val end = CompletableDeferred<PlaybackEnd>().also { playing = it }
            positionMs = fromMs
            starts += fromMs
            onStart()
            return end.await()
        }

        fun end() {
            playing?.complete(PlaybackEnd.Ended)
        }

        override fun stop() {
            playing?.complete(PlaybackEnd.Stopped)
        }
    }

    private companion object {
        const val WAIT_MS = 10_000L
    }
}
