package com.zoonk.android.feature.conversation

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.HeldRuns
import com.zoonk.android.data.writingWaits
import com.zoonk.android.feature.livecall.CONNECTION
import com.zoonk.android.feature.livecall.learnerSays
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class CallWritingWindowTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private var scenario: ActivityScenario<CallWritingTestActivity>? = null

    @After
    fun close() {
        scenario?.close()
        CallWritingWindow.content = {}
    }

    @Test
    fun aPracticeWaitSurvivesRecreationAndOnlyReadsTheIntro() = waitForIntro(checkpoint = false, fails = false)

    @Test
    fun aPracticeWaitSurvivesRecreationAndShowsItsFailure() = waitForIntro(checkpoint = false, fails = true)

    @Test
    fun aCheckpointWaitSurvivesRecreationAndOnlyReadsTheIntro() = waitForIntro(checkpoint = true, fails = false)

    @Test
    fun aCheckpointWaitSurvivesRecreationAndShowsItsFailure() = waitForIntro(checkpoint = true, fails = true)

    @Test
    fun stoppingBeforeTheStartAnswersDoesNotConnectOnResume() = startWhileChangingWindows(stopped = true)

    @Test
    fun rotatingBeforeTheStartAnswersConnectsJustOnce() = startWhileChangingWindows(stopped = false)

    @Test
    fun aLiveCallSurvivesFoldingButStoppingEndsItAndSavesOnce() {
        val harness = ConversationHarness()
        open { harness.Conversation() }
        harness.goLive(compose)
        harness.transport.onEvent(learnerSays("Un café", 0.0, 1000.0))

        recreate()
        assertEquals(0, harness.client.ended.size)
        assertEquals(0, harness.api.completions.size)

        val activity = requireNotNull(scenario)
        activity.moveToState(Lifecycle.State.CREATED)
        compose.waitForIdle()
        assertEquals(listOf(CONNECTION), harness.client.ended)
        activity.moveToState(Lifecycle.State.RESUMED)
        compose.waitForIdle()
        assertEquals(1, harness.client.connects.size)
        val saved = harness.api.completions.single()
        assertEquals(listOf("Un café"), saved.turns.map { it.text })
    }

    private fun startWhileChangingWindows(stopped: Boolean) {
        val harness = ConversationHarness()
        val model = previewModel(harness.store)
        val gate = CompletableDeferred<Unit>()
        harness.api.startGate = gate
        open {
            CallPageContent(model, harness.exits) { id, opened, _ ->
                harness.Conversation(id, opened?.startWith, opened?.expected)
            }
        }
        compose.runOnIdle { model.call(true, requireNotNull(harness.api.preview.intro)) }
        compose.waitForIdle()
        assertEquals(1, harness.api.starts.size)
        val activity = requireNotNull(scenario)
        if (stopped) activity.moveToState(Lifecycle.State.CREATED) else recreate()
        gate.complete(Unit)
        if (stopped) activity.moveToState(Lifecycle.State.RESUMED)
        compose.waitForIdle()
        if (stopped) assertNull(model.opened)
        assertEquals(if (stopped) 0 else 1, harness.client.connects.size)
    }

    private fun waitForIntro(
        checkpoint: Boolean,
        fails: Boolean,
    ) {
        val harness = ConversationHarness()
        val runs = HeldRuns()
        val sessions = FakeSession(AuthenticatedSession("ana", "token", "local"))
        val store = ConversationStore(harness.api, AppCache(sessions, harness.scope), writingWaits(runs, sessions))
        val model = if (checkpoint) checkpointModel(UUID.randomUUID(), store) else previewModel(store)
        harness.api.writings += "run-1"
        open {
            if (checkpoint) {
                CheckpointCallContent(model, harness.exits, { _, _, _ -> Text("Conversation") }, {})
            } else {
                CallPageContent(model, harness.exits) { _, _, _ -> Text("Conversation") }
            }
        }
        compose.runOnIdle { model.prepare() }
        compose.waitForIdle()
        recreate()
        assertEquals(0, model.visit.number)
        assertEquals("run-1", model.writing.generationId.value)
        if (fails) harness.api.readFailure = ApiException(ApiError.Network)
        runs.write()
        compose.waitForIdle()
        assertEquals(1, harness.api.preparations.size)
        assertEquals(0, harness.api.starts.size)
        assertNull(model.writing.generationId.value)
        assertNull(model.opened)
        assertEquals(if (fails) CallStart.Failed else null, model.refusal)
    }

    private fun open(content: @Composable () -> Unit) {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = CallWritingTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        CallWritingWindow.content = content
        scenario = ActivityScenario.launch(CallWritingTestActivity::class.java)
        compose.waitForIdle()
    }

    private fun recreate() {
        for (qualifiers in listOf("w1280dp-h900dp", "w411dp-h891dp")) {
            compose.waitForIdle()
            setWindowQualifiers(qualifiers)
            checkNotNull(scenario).recreate()
            compose.waitForIdle()
        }
    }
}

object CallWritingWindow {
    var content: @Composable () -> Unit = {}
}

class CallWritingTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { ZoonkTheme { CallWritingWindow.content() } }
    }
}
