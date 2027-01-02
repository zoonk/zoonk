package com.zoonk.android.feature.audio

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.ui.components.Limit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

@OptIn(ExperimentalCoroutinesApi::class)
class SpeechPlayerTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val http = InProcessHttp()
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val bia = AuthenticatedSession("bia", "token-b", "local-b")
    private val sessions = FakeSession(ana)
    private val output = FakeOutput()
    private val asked = mutableListOf<String>()
    private var refusal: ApiException? = null
    private val checking = mutableSetOf<String>()

    private fun TestScope.player(): SpeechPlayer {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val files = VoiceFiles(folder.root, http.client(), ::isPrivate, sessions, dispatcher)
        val clips =
            SpeechClips { session, _, spoken ->
                val (text, _, personal) = spoken
                asked += "${session.accountId}:$text"
                refusal?.let { throw it }
                val url = http.url(if (personal) "/v1/files/clips/${session.accountId}/$text.mp3" else "/blob/$text.mp3")
                SpeechClip(url, checking = text in checking)
            }
        return SpeechPlayer(clips, files, output, sessions, CoroutineScope(SupervisorJob() + dispatcher))
    }

    private fun isPrivate(url: HttpUrl) = url.encodedPath.startsWith("/v1/files/")

    @Test
    fun aTakePlaysAfterTheLineEvenWhenTheLineWontAndNotOnceStopped() =
        runTest {
            val player = player()
            val take = VoiceRecording(byteArrayOf(1, 2), 900)
            val play = { player.playTake("line", take, 0, 900, after = "https://audio.zoonk.test/line.mp3") {} }

            play()
            advanceUntilIdle()
            assertEquals(SpeechPlayback("line", SpeechState.Playing, 0), player.playback.value)
            assertEquals(emptyList<Any>(), output.cuts)
            output.finish(PlaybackEnd.Ended)
            advanceUntilIdle()
            assertEquals(SpeechPlayback("line", SpeechState.Playing, 1), player.playback.value)
            output.finish(PlaybackEnd.Ended)
            advanceUntilIdle()
            assertEquals(1, output.cuts.size)

            play()
            advanceUntilIdle()
            output.finish(PlaybackEnd.Failed)
            advanceUntilIdle()
            assertEquals(2, output.cuts.size)
            player.stop("line")

            play()
            advanceUntilIdle()
            output.finish(PlaybackEnd.Stopped)
            advanceUntilIdle()
            assertEquals(2, output.cuts.size)
            assertNull(player.playback.value)
        }

    @Test
    fun anotherTapCancelsTheTakeAndItsFollowUpWithoutAskingForSpeech() =
        runTest {
            val player = player()
            val take = VoiceRecording(byteArrayOf(1, 2), 900)
            val finished = mutableListOf<String>()
            player.playTake("panel", take, 0, 300) { finished += "first" }
            advanceUntilIdle()
            player.playTake("panel", take, 300, 750) { finished += "second" }
            advanceUntilIdle()
            output.finish(PlaybackEnd.Ended)
            advanceUntilIdle()

            player.playTake("panel", take, 600, 900) { finished += "left" }
            advanceUntilIdle()
            player.stop("panel")
            advanceUntilIdle()

            assertEquals(listOf(0L to 300L, 300L to 750L, 600L to 900L), output.cuts)
            assertEquals(listOf("second"), finished)
            assertEquals(emptyList<String>(), asked)
            assertNull(player.playback.value)
        }

    @Test
    fun speakingForAnotherOwnerStopsTheSoundBefore() =
        runTest {
            repeat(2) { http.enqueue() }
            val player = player()
            player.speak("word", "it", listOf(SpokenText("ciao")))
            advanceUntilIdle()
            assertEquals(SpeechState.Playing, player.state("word"))

            player.stop("other")
            assertEquals(SpeechState.Playing, player.state("word"))

            player.speak("sentence", "it", listOf(SpokenText("grazie")))
            advanceUntilIdle()
            assertEquals(SpeechState.Idle, player.state("word"))
            assertEquals(SpeechState.Playing, player.state("sentence"))
            assertEquals(2, output.stops.size)

            player.stop("sentence")
            assertNull(player.playback.value)
        }

    @Test
    fun segmentsPlayInOrderAndEachTextIsVoicedOncePerSession() =
        runTest {
            repeat(2) { http.enqueue() }
            val player = player()
            var done = 0
            val segments = listOf(SpokenText("uno"), SpokenText("due"))
            repeat(2) {
                player.speak("dialogue", "it", segments, rate = SpeechPlayer.SLOW_RATE) { done += 1 }
                advanceUntilIdle()
                assertEquals(0, player.playback.value?.segment)
                output.finish(PlaybackEnd.Ended)
                advanceUntilIdle()
                assertEquals(1, player.playback.value?.segment)
                output.finish(PlaybackEnd.Ended)
                advanceUntilIdle()
            }
            assertEquals(2, done)
            assertNull(player.playback.value)
            assertEquals(listOf("ana:uno", "ana:due"), asked)
            assertEquals(2, http.requests.size)
            assertEquals(listOf(0.7f, 0.7f, 0.7f, 0.7f), output.rates)

            sessions.session = bia
            http.enqueue()
            player.speak("dialogue", "it", segments.take(1))
            advanceUntilIdle()
            assertEquals("bia:uno", asked.last())
        }

    @Test
    fun aClipStillBeingCheckedIsAskedForAgainOnReplay() =
        runTest {
            http.enqueue()
            checking += "vivo in"
            val player = player()
            repeat(2) {
                player.speak("word", "it", listOf(SpokenText("vivo in")))
                advanceUntilIdle()
                output.finish(PlaybackEnd.Ended)
                advanceUntilIdle()
            }
            checking.clear()
            repeat(2) {
                player.speak("word", "it", listOf(SpokenText("vivo in")))
                advanceUntilIdle()
                output.finish(PlaybackEnd.Ended)
                advanceUntilIdle()
            }
            assertEquals(listOf("ana:vivo in", "ana:vivo in", "ana:vivo in"), asked)
        }

    @Test
    fun aRecordingThatWontLoadOrPlayIsReadAloudInstead() =
        runTest {
            http.enqueue(404)
            http.enqueue()
            val player = player()
            player.speak("word", "it", listOf(SpokenText("ciao", recording = http.url("/native/ciao.mp3"))))
            advanceUntilIdle()
            assertEquals(listOf("ana:ciao"), asked)
            assertEquals(SpeechState.Playing, player.state("word"))

            repeat(2) { http.enqueue() }
            player.speak("word", "it", listOf(SpokenText("pane", recording = http.url("/native/pane.mp3"))))
            advanceUntilIdle()
            output.finish(PlaybackEnd.Failed)
            advanceUntilIdle()
            assertEquals("ana:pane", asked.last())
            assertEquals(SpeechState.Playing, player.state("word"))
        }

    @Test
    fun aRecordingWithoutTextNeverAsksForAClip() =
        runTest {
            http.enqueue(404)
            val player = player()
            player.speak("prompt", "it", listOf(SpokenText(null, recording = http.url("/native/ciao.mp3"))))
            advanceUntilIdle()
            assertEquals(emptyList<String>(), asked)
            assertEquals(SpeechState.Failed(null), player.state("prompt"))
        }

    @Test
    fun aRefusedClipSaysWhyAndIsAskedForAgainOnRetry() =
        runTest {
            refusal = ApiException(ApiError.Unavailable, "SIGN_UP_REQUIRED", 403)
            val player = player()
            player.speak("word", "it", listOf(SpokenText("ciao")))
            advanceUntilIdle()
            assertEquals(SpeechState.Failed(Limit.SignUpRequired), player.state("word"))

            refusal = null
            http.enqueue()
            player.speak("word", "it", listOf(SpokenText("ciao")))
            advanceUntilIdle()
            assertEquals(SpeechState.Playing, player.state("word"))
            assertEquals(2, asked.size)
        }

    @Test
    fun aRejectedSessionSignsOut() =
        runTest {
            refusal = ApiException(ApiError.Unauthorized, status = 401)
            val player = player()
            player.speak("word", "it", listOf(SpokenText("ciao")))
            advanceUntilIdle()
            assertEquals(listOf(ana), sessions.expired)
            assertEquals(SpeechState.Failed(null), player.state("word"))
        }

    @Test
    fun onlyTheLearnersOwnClipCarriesTheirSessionAndLeavesWithIt() =
        runTest {
            repeat(2) { http.enqueue() }
            val player = player()
            player.speak("better", "it", listOf(SpokenText("io vado", personal = true)))
            advanceUntilIdle()
            player.speak("word", "it", listOf(SpokenText("ciao")))
            advanceUntilIdle()
            assertEquals("Bearer token-a", http.requests[0].header("Authorization"))
            assertNull(http.requests[1].header("Authorization"))

            val files = VoiceFiles(folder.root, apiHttpClient(), ::isPrivate, sessions)
            assertEquals(1, File(folder.root, ana.localId).listFiles()?.size)
            files.forget(ana)
            assertEquals(false, File(folder.root, ana.localId).exists())
            assertEquals(1, folder.root.listFiles { file -> file.isFile }?.size)
        }

    @Test
    fun aSoundAskedForByOneLearnerNeverUsesTheNextLearnersSession() =
        runTest {
            http.enqueue()
            val player = player()
            player.speak("word", "it", listOf(SpokenText("ciao")))
            sessions.session = bia
            advanceUntilIdle()
            assertEquals(listOf("ana:ciao"), asked)
            assertEquals(SpeechState.Idle, player.state("word"))
            assertEquals(emptyList<Float>(), output.rates)
        }

    @Test
    fun aPrivateClipTheFilesRouteRejectsSignsThatSessionOut() =
        runTest {
            http.enqueue(401)
            val player = player()
            player.speak("better", "it", listOf(SpokenText("io vado", personal = true)))
            advanceUntilIdle()
            assertEquals(listOf(ana), sessions.expired)
            assertEquals(SpeechState.Failed(null), player.state("better"))
        }

    @Test
    fun aPrivateClipThatFinishesAfterItsLearnerLeftIsNotKept() =
        runTest {
            http.enqueue()
            val signsOutMidDownload =
                http.client {
                    addInterceptor { chain ->
                        chain.proceed(chain.request()).also { sessions.session = bia }
                    }
                }
            val files = VoiceFiles(folder.root, signsOutMidDownload, ::isPrivate, sessions, StandardTestDispatcher(testScheduler))
            val url = http.url("/v1/files/clips/ana/io.mp3")
            val refused = runCatching { files.file(url, ana) }.exceptionOrNull() as ApiException
            assertEquals(ApiError.Unauthorized, refused.error)
            assertEquals(false, File(folder.root, ana.localId).exists())
            assertEquals(0, folder.root.listFiles()?.size)
        }

    /**
     * Answers downloads in process, in the order they're asked for. A real socket made these tests
     * wait on the clock, which a loaded machine can stretch past runTest's 60 seconds.
     */
    private class InProcessHttp : Interceptor {
        private val statuses = ArrayDeque<Int>()
        val requests = mutableListOf<Request>()

        fun enqueue(status: Int = 200) {
            statuses += status
        }

        fun url(path: String) = "http://clips.test$path"

        fun client(configure: OkHttpClient.Builder.() -> Unit = {}) =
            apiHttpClient {
                configure()
                addInterceptor(this@InProcessHttp)
            }

        override fun intercept(chain: Interceptor.Chain): Response {
            requests += chain.request()
            return Response
                .Builder()
                .request(chain.request())
                .protocol(Protocol.HTTP_1_1)
                .code(statuses.removeFirst())
                .message("")
                .body("mp3".toResponseBody())
                .build()
        }
    }

    private class FakeOutput : AudioOutput {
        val cuts = mutableListOf<Pair<Long, Long>>()

        override suspend fun playTake(
            bytes: ByteArray,
            startMs: Long,
            endMs: Long,
        ): PlaybackEnd {
            cuts += startMs to endMs
            return CompletableDeferred<PlaybackEnd>().also { playing = it }.await()
        }

        val rates = mutableListOf<Float>()
        val stops = mutableListOf<Unit>()
        private var playing: CompletableDeferred<PlaybackEnd>? = null

        override suspend fun play(
            file: File,
            rate: Float,
            fromMs: Long,
            onStart: () -> Unit,
        ): PlaybackEnd {
            rates += rate
            val end = CompletableDeferred<PlaybackEnd>().also { playing = it }
            onStart()
            return end.await()
        }

        fun finish(end: PlaybackEnd) {
            playing?.complete(end)
        }

        override fun stop() {
            stops += Unit
            playing?.complete(PlaybackEnd.Stopped)
        }
    }
}
