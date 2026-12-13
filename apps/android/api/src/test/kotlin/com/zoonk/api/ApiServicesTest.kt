package com.zoonk.api

import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.GoalNextPreparationInput
import com.zoonk.api.models.GoalStopStartInput
import com.zoonk.api.models.GoalStopWriting
import com.zoonk.api.models.LanguageConversationStartInput
import com.zoonk.api.models.LanguageConversationStartInputSpeakingMock
import com.zoonk.api.models.MeUpdate
import com.zoonk.api.models.StudyBlockStart
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.net.InetAddress
import java.util.UUID

class ApiServicesTest {
    private val server = MockWebServer()
    private lateinit var services: ApiServices
    private val goalId = UUID.fromString("0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c001")

    @Before
    fun start() {
        server.start(InetAddress.getByName("127.0.0.1"), 0)
        services = ApiServices(server.url("/v1/"), OkHttpClient())
    }

    @After
    fun stop() {
        server.close()
    }

    @Test
    fun aPatchSendsOnlyTheFieldsItSets() =
        runTest {
            server.enqueue(MockResponse.Builder().code(500).build())
            server.enqueue(MockResponse.Builder().code(500).build())
            services.account.updateCurrentUser(MeUpdate(name = "Ana"))
            services.account.updateCurrentUser(MeUpdate(username = "ana"))
            assertEquals("""{"name":"Ana"}""", server.takeRequest().body?.utf8())
            assertEquals("""{"username":"ana"}""", server.takeRequest().body?.utf8())
        }

    @Test
    fun aMultipartAnswerSendsItsFieldsAsPlainText() =
        runTest {
            server.enqueue(MockResponse.Builder().code(500).build())
            val attemptId = UUID.randomUUID()
            val audio = MultipartBody.Part.createFormData("audio", "answer.m4a", byteArrayOf(1, 2).toRequestBody("audio/mp4".toMediaType()))
            services.language.createSpokenAnswer(
                goalId,
                durationMs = 1200,
                audio = audio,
                attemptId = attemptId,
                studySessionId = goalId,
                timeZone = "America/Sao_Paulo",
            )
            val body = server.takeRequest().body!!.utf8()
            assertTrue(body.contains("\r\n\r\n$attemptId\r\n"))
            assertTrue(body.contains("\r\n\r\n1200\r\n"))
            assertTrue(body.contains("\r\n\r\n$goalId\r\n"))
            assertTrue(body.contains("\r\n\r\nAmerica/Sao_Paulo\r\n"))
        }

    @Test
    fun aRunWritingWhatTheRequestNeedsArrivesAsItsAnswer() =
        runTest {
            server.enqueue(json("""{"generationId":"wrun_1","status":"generating"}""", code = 202))
            val answer = runCatching { services.language.startLanguageConversation(speakingMock()) }.exceptionOrNull()
            assertEquals("wrun_1", (answer as ContentWritingAnswer).generationId)
        }

    @Test
    fun aStartStillPreparedArrivesAsItsAnswer() =
        runTest {
            server.enqueue(json("""{"status":"preparing"}""", code = 202))
            val answer = runCatching { services.studySessions.startChallenge(goalId, StudyBlockStart(timeZone = "UTC")) }.exceptionOrNull()
            assertTrue(answer is PreparingAnswer)
        }

    @Test
    fun aStopStillWrittenArrivesWithWhatItWaitsFor() =
        runTest {
            val input = GoalStopStartInput(setId = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5002"), stopKey = "mock")
            server.enqueue(json("""{"generationId":null,"kind":"mock","status":"preparing"}""", code = 202))
            val answer = runCatching { services.goalSets.startGoalStop(goalId, input) }.exceptionOrNull()
            assertEquals(GoalStopWriting.Kind.MOCK, (answer as StopWritingAnswer).writing.kind)
            assertEquals("""{"setId":"2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5002","stopKey":"mock"}""", server.takeRequest().body?.utf8())
        }

    @Test
    fun askingForWhatsNextReadsAsItBeingWrittenOnceARunStarts() =
        runTest {
            server.enqueue(json("""{"generationId":"wrun_1","status":"preparing"}""", code = 202))
            server.enqueue(json("""{"status":"preparing","writing":false}"""))
            val next = { answer: GoalNext? -> (answer as GoalNext.GoalNextPreparingValue).value.writing }
            assertEquals(true, next(services.goalSets.prepareGoalNext(goalId, GoalNextPreparationInput()).body()))
            assertEquals(false, next(services.goalSets.getGoalNext(goalId).body()))
        }

    @Test
    fun aFinishedAnswerIsReadAsTheOperationsOwn() =
        runTest {
            server.enqueue(json("""{"conversationId":"$goalId"}""", code = 201))
            assertEquals(
                goalId,
                services.language
                    .startLanguageConversation(speakingMock())
                    .body()!!
                    .conversationId,
            )
        }

    private fun speakingMock() =
        LanguageConversationStartInput.LanguageConversationStartInputSpeakingMockValue(
            LanguageConversationStartInputSpeakingMock(goalId, LanguageConversationStartInputSpeakingMock.Kind.SPEAKING_MOCK),
        )

    private fun json(
        body: String,
        code: Int = 200,
    ) = MockResponse
        .Builder()
        .code(code)
        .addHeader("Content-Type", "application/json")
        .body(body)
        .build()
}
