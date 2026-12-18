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

    private val drawing =
        """
        {"template":"formulaModel","fields":{
          "outputs":[{"id":"distance","label":"Distance","formula":"2*x","unit":"m"}],
          "variables":[{"name":"x","label":"Position","min":0,"max":10,"step":1,"initial":2,"unit":"m"}]
        }}
        """.trimIndent()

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
                val otherStep = UUID.randomUUID()
                val initial =
                    """
                    {
                      "available":["table"],"lead":"scene","original":"scene","ready":[],"stepId":"$step","worldLine":"In the park.",
                      "suppressedPictureStepIds":["$step","$otherStep"],
                      "applied":[{"changeId":"$lesson","stepId":"$otherStep","form":"explorable","explore":$drawing}]
                    }
                    """.trimIndent()

                fun reply(body: String) {
                    server.enqueue(
                        MockResponse
                            .Builder()
                            .addHeader("Content-Type", "application/json")
                            .body(body)
                            .build(),
                    )
                }

                reply(initial)
                view.load()
                val original = requireNotNull(view.state.value.value)
                assertEquals("scene", original.lead?.value)
                assertEquals("In the park.", original.worldLine)
                assertEquals(otherStep, original.applied?.single()?.stepId)
                val path = "/v1/goals/${key.goal}/lessons/$lesson/presentation"
                assertEquals(path, server.takeRequest().url.encodedPath)
                server.enqueue(MockResponse.Builder().code(404).build())
                assertFalse(store.prepare(key, step, form))
                assertEquals(original, view.state.value.value)
                val table = """{"form":"table","table":{"headings":["A","B"],"rows":[["1","2"]]}}"""

                fun ready(id: UUID) {
                    val body = """{"available":[],"lead":null,"original":null,"ready":[$table],"stepId":"$id","worldLine":null}"""
                    reply(body)
                }
                ready(UUID.randomUUID())
                assertFalse(store.prepare(key, step, form))
                assertEquals(original, view.state.value.value)
                ready(step)
                assertTrue(store.prepare(key, step, form))
                val prepared = requireNotNull(view.state.value.value)
                assertEquals(original.applied, prepared.applied)
                assertEquals(listOf(step, otherStep), prepared.suppressedPictureStepIds)
                assertEquals("table", prepared.ready.single().name)
                ready(step)
                store.picked(key, step, form)
                assertEquals(5, server.requestCount)
                for (action in listOf("prepare", "prepare", "prepare", "picked")) {
                    val request = server.takeRequest()
                    assertEquals("POST", request.method)
                    assertEquals(path, request.url.encodedPath)
                    val body = ApiJson.decodeFromString<ChangeLessonPresentationRequest>(requireNotNull(request.body).utf8())
                    assertEquals(action, body.action.value)
                    assertEquals(step, body.stepId)
                    assertEquals(form, body.form)
                }
            } finally {
                server.close()
            }
        }

    @Test
    fun replayStartsBeforeThisLessonsFirstKeepEvenIfThatWasAnEmptyWorld() {
        val before = SituationCarriedWorld(emptyList(), mapOf("reserve" to 1000.0))
        val first = SituationWorldDecision(emptyList(), Instant.DISTANT_PAST, "Buy", lesson, "April", null, step, "April")
        val later = first.copy(start = before)
        val world =
            SituationWorld(
                decisions = listOf(first, later),
                dropped = emptyList(),
                pending = emptyList(),
                rules = emptyList(),
                title = "Home",
                propertyValues = emptyList(),
                worldId = "home",
            )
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
                  "figure":{"id":"$step","form":"explorable","status":"ready","content":$drawing},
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
