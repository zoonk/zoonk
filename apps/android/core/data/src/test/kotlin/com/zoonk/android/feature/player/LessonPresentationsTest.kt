package com.zoonk.android.feature.player

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.startOnLoopback
import com.zoonk.android.data.value
import com.zoonk.android.feature.player.model.lessonDrawing
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ChangeLessonPresentationRequest
import com.zoonk.api.models.LessonPresentation
import com.zoonk.api.models.SituationCarriedWorld
import com.zoonk.api.models.SituationWorld
import com.zoonk.api.models.SituationWorldDecision
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TeachingChangeDecision
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID
import kotlin.time.Instant

class LessonPresentationsTest {
    private val lesson = UUID.randomUUID()
    private val step = UUID.randomUUID()

    @Test
    fun onlyAReadyFormOnThisStepReplacesTheOriginal() =
        runTest {
            val server = MockWebServer()
            server.startOnLoopback()
            try {
                val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), backgroundScope)
                val store = LessonPresentations(ApiClients(server.url("/v1/"), apiHttpClient()), cache)
                val key = LessonViewKey(UUID.randomUUID(), lesson)
                val form = ChangeLessonPresentationRequest.Form.TABLE
                val view = store.views[key]
                val original = LessonPresentation(listOf(LessonPresentation.Available.TABLE), null, null, emptyList(), step, null)
                view.replace(original)
                server.enqueue(MockResponse.Builder().code(404).build())
                assertFalse(store.prepare(key, step, form))
                assertEquals(original, view.state.value.value)
                val table = """{"form":"table","table":{"headings":["A","B"],"rows":[["1","2"]]}}"""

                fun ready(id: UUID) {
                    val body = """{"available":[],"lead":null,"original":null,"ready":[$table],"stepId":"$id","worldLine":null}"""
                    server.enqueue(
                        MockResponse
                            .Builder()
                            .addHeader("Content-Type", "application/json")
                            .body(body)
                            .build(),
                    )
                }
                ready(UUID.randomUUID())
                assertFalse(store.prepare(key, step, form))
                assertEquals(original, view.state.value.value)
                ready(step)
                assertTrue(store.prepare(key, step, form))
                assertEquals(
                    "table",
                    view.state.value.value
                        ?.ready
                        ?.single()
                        ?.name,
                )
            } finally {
                server.close()
            }
        }

    @Test
    fun replayStartsBeforeThisLessonsFirstKeepEvenIfThatWasAnEmptyWorld() {
        val before = SituationCarriedWorld(emptyList(), mapOf("reserve" to 1000.0))
        val first = SituationWorldDecision(emptyList(), Instant.DISTANT_PAST, "Buy", lesson, "April", null, step, "April")
        val later = first.copy(start = before)
        val world = SituationWorld(listOf(first, later), emptyList(), emptyList(), "Home", emptyList(), "home")
        assertNull(world.lessonStart(lesson.toString()))
        assertEquals(before, world.copy(decisions = listOf(later)).lessonStart(lesson.toString()))
        assertEquals(SituationCarriedWorld(emptyList(), emptyMap()), world.lessonStart(UUID.randomUUID().toString()))
    }

    @Test
    fun undoRemovesOnlyThatDrawingOnTheOriginalStep() {
        val view = LessonPresentation(emptyList(), null, null, emptyList(), step, null)
        val decision =
            ApiJson.decodeFromString<TeachingChangeDecision>(
                """
                {
                  "change":{"id":"$lesson","canApply":false,"status":"applied","forms":["explorable"],"reach":["screen"],"text":"Draw it"},
                  "figure":{"id":"$step","form":"explorable","status":"ready","content":{"template":"formulaModel","fields":{
                    "outputs":[{"id":"distance","label":"Distance","formula":"2*x","unit":"m"}],
                    "variables":[{"name":"x","label":"Position","min":0,"max":10,"step":1,"initial":2,"unit":"m"}]
                  }}},
                  "planChange":null
                }
                """.trimIndent(),
            )
        val old = view.afterDecision(step, decision)
        val next = decision.copy(change = decision.change.copy(id = UUID.randomUUID()))
        val both = old.afterDecision(step, next)
        val first = requireNotNull(both.applied).first()
        assertEquals(next.change.id, first.changeId)
        assertEquals(step, first.stepId)
        assertNotNull(lessonDrawing(first.explore))
        val undo = next.copy(change = next.change.copy(status = TeachingChange.Status.UNDONE), figure = null)
        assertEquals(old, both.afterDecision(step, undo))
    }
}
