package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.TestClock
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CallPreparation
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class PracticeConversationTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val harness = ConversationHarness()
    private val api = harness.api
    private val clock by lazy { TestClock(compose.mainClock) }
    private val offset by lazy { Duration.between(clock.start, Instant.now()) }
    private var shown by mutableStateOf(true)
    private val call get() = appString(R.string.conversation_call, "Lucía")

    private fun show(model: CallPageModel = previewModel(harness.store)) {
        compose.setContent {
            if (shown) {
                CompositionLocalProvider(LocalClock provides Clock.offset(clock, offset)) {
                    ZoonkTheme {
                        CallPageContent(model, harness.exits) { id, opened, _ ->
                            harness.Conversation(id, opened?.startWith, opened?.expected)
                        }
                    }
                }
            }
        }
    }

    @Test
    fun aStartAnsweredAfterLeavingOpensNothingOnReturn() {
        val gate = CompletableDeferred<Unit>().also { api.startGate = it }
        show()
        compose.onNodeWithText(call).performClick()
        compose.waitForIdle()
        shown = false
        compose.waitForIdle()
        shown = true
        gate.complete(Unit)
        compose.waitForIdle()
        assertEquals(1, api.starts.size)
        assertTrue(harness.client.connects.isEmpty())
        compose.onNodeWithText(call).performClick()
        compose.waitForIdle()
        assertEquals(1, harness.client.connects.size)
    }

    @Test
    fun aDifferentScenarioCannotConnectWithPermissionFromTheFirst() {
        show()
        api.stored = api.stored.copy(situation = "At a different café.")
        compose.onNodeWithText(call).performClick()
        compose.waitForIdle()
        assertEquals(1, api.starts.size)
        assertTrue(harness.client.connects.isEmpty())
        compose.onNodeWithText(api.stored.situation).assertExists()
    }

    @Test
    fun retryingAPrivateSituationUsesTheSameIdAndNeverReadsOrConnectsWithItsText() {
        val source = CallPreparation(kind = CallPreparation.Kind.PERSONAL, goalId = UUID.randomUUID())
        val original = api.preview
        api.preview = original.copy(intro = null, previewId = null)
        show(CallPageModel(source, harness.store))
        compose.onNodeWithText(appString(R.string.speaking_breakfast)).performClick()
        api.startRefusal = ApiException(ApiError.Network)
        compose.onNodeWithText(appString(R.string.conversation_get_ready)).performClick()
        compose.waitForIdle()
        api.startRefusal = null
        api.preview = original
        api.writings += "personal"
        compose.onNodeWithText(appString(R.string.conversation_get_ready)).performClick()
        compose.waitForIdle()
        val saved = api.preparations.first()
        assertEquals(listOf(saved, saved), api.preparations)
        assertEquals(appString(R.string.speaking_breakfast), saved.situation)
        assertEquals(saved.scenarioId, api.reads.last().scenarioId)
        api.reads.forEach { assertNull(it.situation) }
        assertTrue(api.starts.isEmpty())
        assertTrue(harness.client.connects.isEmpty())
        compose.onNodeWithText(call).assertExists()
    }

    @Test
    fun aRefusedExamStaysGatedThroughAFailedReadUntilAccessReturns() {
        val source = CallPreparation(kind = CallPreparation.Kind.SPEAKING_MOCK, goalId = UUID.randomUUID())
        val model = CallPageModel(source, harness.store)
        api.preview = api.preview.copy(intro = null, previewId = null)
        show(model)
        api.startRefusal = ApiException(ApiError.Unavailable, "PLUS_REQUIRED", 403)
        api.readFailure = ApiException(ApiError.Network)
        val prepare = appString(R.string.conversation_get_ready)
        compose.onNodeWithText(prepare).performClick()
        compose.waitForIdle()
        shown = false
        compose.waitForIdle()
        shown = true
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertExists()
        compose.onNodeWithText(prepare).assertDoesNotExist()
        api.readFailure = null
        compose.runOnIdle { harness.scope.launch { model.page.refresh() } }
        compose.onNodeWithText(prepare).assertExists()
        assertEquals(1, api.preparations.size)
        assertTrue(api.starts.isEmpty())
    }

    @Test
    fun aRefusedStartComesBackOnceItsDayComes() {
        api.startRefusal =
            ApiException(
                ApiError.Unavailable,
                "CONVERSATION_LIMIT_REACHED",
                429,
                ApiJson.parseToJsonElement("""{"tier":"free","period":"rolling30Days","availableAt":"${clock.opening.plus(offset)}"}"""),
            )
        show()
        compose.onNodeWithText(call).performClick()
        compose.onNodeWithText(appString(R.string.limit_call_time_used)).assertExists()
        api.startRefusal = null
        clock.passOpening()
        compose.waitUntil(5000) { compose.onAllNodesWithText(call).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText(call).performClick()
        compose.waitForIdle()
        assertEquals(2, api.starts.size)
        assertEquals(1, harness.client.connects.size)
    }
}
