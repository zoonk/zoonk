package com.zoonk.android.feature.conversation

import android.Manifest
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.TestClock
import com.zoonk.android.ui.format.formatMinutes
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
import org.robolectric.Shadows.shadowOf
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
        assertEquals(0, harness.client.connects)
        compose.onNodeWithText(call).performClick()
        compose.waitForIdle()
        assertEquals(1, harness.client.connects)
    }

    @Test
    fun refusingTheMicrophoneTwiceKeepsTheChosenLengthAndLetsTheLearnerType() {
        show()
        val minutes = formatMinutes(2, compose.activity.resources.configuration.locales[0])
        compose
            .onNodeWithText(minutes)
            .performScrollTo()
            .performClick()
            .assertIsSelected()
        api.stored = api.stored.copy(minutes = 2)
        shadowOf(compose.activity.application).denyPermissions(Manifest.permission.RECORD_AUDIO)
        compose.onNodeWithText(call).performClick()
        compose.runOnIdle { compose.activity.refuseMicrophone(asksAgain = true) }
        compose.onNodeWithText(appString(R.string.conversation_try_again)).performClick()
        compose.runOnIdle { compose.activity.refuseMicrophone(asksAgain = false) }
        compose.onNodeWithText(appString(R.string.audio_open_settings)).assertExists()
        compose.onNodeWithText(minutes).assertIsSelected()
        assertTrue(api.starts.isEmpty())
        compose.onNodeWithText(appString(R.string.conversation_type_instead)).performClick()
        compose.waitForIdle()
        assertEquals(2L, (api.starts.single() as CallRequest.Practice).minutes)
        assertEquals(false, harness.transport.microphone)
    }

    @Test
    fun aDifferentScenarioCannotConnectWithPermissionFromTheFirst() {
        show()
        api.stored = api.stored.copy(situation = "At a different café.")
        compose.onNodeWithText(call).performClick()
        compose.waitForIdle()
        assertEquals(1, api.starts.size)
        assertEquals(0, harness.client.connects)
        compose.onNodeWithText(api.stored.situation).assertExists()
    }

    @Test
    fun retryingAPrivateSituationUsesTheSameIdAndNeverReadsOrConnectsWithItsText() {
        val source = CallPreparation(kind = CallPreparation.Kind.PERSONAL, goalId = UUID.randomUUID())
        val original = api.preview
        api.preview = original.copy(intro = null, previewId = null)
        show(CallPageModel(source, harness.store))
        compose.onNodeWithContentDescription(appString(R.string.speaking_topic_title)).performTextInput(SITUATION)
        api.startRefusal = ApiException(ApiError.Network)
        compose.onNodeWithText(appString(R.string.steps_continue)).performClick()
        compose.waitForIdle()
        api.startRefusal = null
        api.preview = original
        api.writings += "personal"
        compose.onNodeWithText(appString(R.string.steps_continue)).performClick()
        compose.waitForIdle()
        val saved = api.preparations.first()
        assertEquals(listOf(saved, saved), api.preparations)
        assertEquals(SITUATION, saved.situation)
        assertEquals(saved.scenarioId, api.reads.last().scenarioId)
        api.reads.forEach { assertNull(it.situation) }
        assertTrue(api.starts.isEmpty())
        assertEquals(0, harness.client.connects)
        compose.onNodeWithText(call).assertExists()
    }

    @Test
    fun aSituationWritingLimitDoesNotSayThatCallTimeRanOut() {
        val source = CallPreparation(kind = CallPreparation.Kind.PERSONAL, goalId = UUID.randomUUID())
        api.preview = api.preview.copy(intro = null, previewId = null)
        api.startRefusal =
            ApiException(
                ApiError.Unavailable,
                "CONVERSATION_LIMIT_REACHED",
                429,
                ApiJson.parseToJsonElement("""{"tier":"free","period":"day","availableAt":null}"""),
            )
        show(CallPageModel(source, harness.store))
        compose.onNodeWithContentDescription(appString(R.string.speaking_topic_title)).performTextInput(SITUATION)
        compose.onNodeWithText(appString(R.string.steps_continue)).performClick()
        compose.onNodeWithText(appString(R.string.limit_help_day)).assertExists()
        compose.onNodeWithText(appString(R.string.subscription_subscribe)).assertExists()
        assertTrue(api.starts.isEmpty())
    }

    @Test
    fun aRefusedExamStaysGatedThroughAFailedReadUntilAccessReturns() {
        val source = CallPreparation(kind = CallPreparation.Kind.SPEAKING_MOCK, goalId = UUID.randomUUID())
        val model = CallPageModel(source, harness.store)
        api.preview = api.preview.copy(intro = null, previewId = null)
        show(model)
        api.startRefusal = ApiException(ApiError.Unavailable, "PLUS_REQUIRED", 403)
        api.readFailure = ApiException(ApiError.Network)
        val prepare = appString(R.string.steps_continue)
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
        assertEquals(1, harness.client.connects)
    }
}

private const val SITUATION = "Order breakfast"
