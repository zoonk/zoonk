package com.zoonk.android.feature.audio

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.errorResponse
import com.zoonk.android.data.startOnLoopback
import com.zoonk.android.feature.maps.UnreachableBaseMaps
import com.zoonk.android.feature.mistakes.LiveMistakesApi
import com.zoonk.android.feature.mistakes.PracticeKey
import com.zoonk.android.feature.player.LiveLessonPlayerApi
import com.zoonk.android.feature.practice.block.BlockKey
import com.zoonk.android.feature.practice.block.LiveQuestionBlockApi
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID

/**
 * One operation grades every recording, and its fields alone say which answer it is: a wrong one files the take under another lesson
 * or leaves the learner's words where they were.
 */
class SpokenTakeFieldsTest {
    private val server = MockWebServer()
    private val session = AuthenticatedSession(ANA, "token", "local")
    private val take = VoiceRecording(byteArrayOf(1, 2), 1200)
    private val clients by lazy { ApiClients(server.url("/v1/"), apiHttpClient()) }

    @Before
    fun start() = server.startOnLoopback()

    @After
    fun close() = server.close()

    /** The form's text fields as the API reads them. */
    private suspend fun sent(speak: suspend () -> Unit): Map<String, String> {
        server.enqueue(errorResponse(500, "INTERNAL"))
        assertTrue(runCatching { speak() }.isFailure)
        val body = requireNotNull(server.takeRequest().body).utf8()
        return Regex("name=\"(\\w+)\"(?!; filename).*?\r\n\r\n(.*?)\r\n", RegexOption.DOT_MATCHES_ALL)
            .findAll(body)
            .associate { it.groupValues[1] to it.groupValues[2] } - setOf("durationMs", "timeZone")
    }

    @Test
    fun aLessonsOwnLineNamesNoRunAndAnOpenerNamesTheRunItOpens() =
        runTest {
            val lessons = LiveLessonPlayerApi(clients, UnreachableBaseMaps)
            val attempt = mapOf("attemptId" to take.attemptId.toString())

            assertEquals(attempt, sent { lessons.speak(session, STEP.toString(), take, studySessionId = null) })
            assertEquals(
                attempt + mapOf("runId" to RUN.toString(), "usedHelp" to "false"),
                sent { lessons.speak(session, STEP.toString(), take, studySessionId = null, usedHelp = false, openedRunId = RUN) },
            )
        }

    @Test
    fun aBlocksLineNamesItsBlockAndNeverAMistakeOrARun() =
        runTest {
            val blocks = LiveQuestionBlockApi(clients, UnreachableBaseMaps)
            val block =
                mapOf("attemptId" to take.attemptId.toString(), "blockId" to BLOCK.toString(), "studySessionId" to SESSION.toString())

            assertEquals(block, sent { blocks.speakScreen(session, BlockKey(SESSION, BLOCK), STEP, take, usedHelp = null, "UTC") })
            assertEquals(
                block + ("usedHelp" to "false"),
                sent { blocks.speakScreen(session, BlockKey(SESSION, BLOCK), STEP, take, usedHelp = false, "UTC") },
            )
        }

    @Test
    fun aNotebooksCoveredLineSaysItWasntLookedAt() =
        runTest {
            val mistakes = LiveMistakesApi(clients, UnreachableBaseMaps)
            val key = PracticeKey(goalId = null)
            val fields =
                sent { mistakes.speak(session, MISTAKE, STEP, take, take.attemptId, key, ROUND, emptyList(), "UTC", 900, usedHelp = false) }

            assertEquals("false", fields["usedHelp"])
            assertEquals(MISTAKE.toString(), fields["mistakeId"])
        }

    private companion object {
        val STEP: UUID = UUID.fromString("00000000-0000-4000-8000-000000000001")
        val RUN: UUID = UUID.fromString("00000000-0000-4000-8000-000000000002")
        val SESSION: UUID = UUID.fromString("00000000-0000-4000-8000-000000000003")
        val BLOCK: UUID = UUID.fromString("00000000-0000-4000-8000-000000000004")
        val MISTAKE: UUID = UUID.fromString("00000000-0000-4000-8000-000000000005")
        val ROUND: UUID = UUID.fromString("00000000-0000-4000-8000-000000000006")
    }
}
