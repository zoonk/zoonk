package com.zoonk.android.feature.player

import android.Manifest
import android.app.Application
import android.media.MediaRecorder
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepCheckInput.PracticeAction
import com.zoonk.api.models.LessonStepCheckResult.PracticeStatus
import com.zoonk.api.models.PlayableLibraryStepActivityContentSpeak
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowLooper
import org.robolectric.shadows.ShadowMediaRecorder
import java.io.FileDescriptor
import java.io.FileOutputStream

/** A take goes on, with its Stop, while the window turns; the microphone is off once the learner leaves. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp", shadows = [ShadowMediaRecorderWithAudio::class])
class SpeakPracticeWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<SpeakPracticeTestActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun aTakeGoesOnThroughARotationAndIsSentOnceStopped() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO)
        registerTestActivity<SpeakPracticeTestActivity>()
        SpeakPracticeWindow.sent.clear()
        scenario = ActivityScenario.launch(SpeakPracticeTestActivity::class.java)
        rule.onNodeWithText(appString(R.string.audio_record)).performClick()
        waitForStop()

        setWindowQualifiers("w891dp-h411dp")
        scenario.recreate()
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.audio_record_stop)).assertIsDisplayed()
        // Robolectric's recorder writes no audio, so the take's file is written here.
        FileOutputStream(requireNotNull(ShadowMediaRecorderWithAudio.sound)).write(ByteArray(8))
        rule.onNodeWithText(appString(R.string.audio_record_stop)).performClick()
        waitUntil { PracticeAction.RECORD in SpeakPracticeWindow.sent }
        assertEquals(listOf(PracticeAction.PREPARE, PracticeAction.RECORD), SpeakPracticeWindow.sent)

        waitUntil { rule.onAllNodesWithText(appString(R.string.audio_record)).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText(appString(R.string.audio_record)).performClick()
        waitForStop()
        scenario.moveToState(Lifecycle.State.CREATED)
        assertTrue(SpeakPracticeWindow.model.recorder.state.value is VoiceRecorder.Status.Idle)
    }

    private fun waitForStop() =
        waitUntil { rule.onAllNodesWithText(appString(R.string.audio_record_stop)).fetchSemanticsNodes().isNotEmpty() }

    /** The microphone opens and closes on its own thread, and what it answers waits for the main looper. */
    private fun waitUntil(condition: () -> Boolean) =
        rule.waitUntil(WAIT_MILLIS) {
            ShadowLooper.idleMainLooper()
            condition()
        }

    private companion object {
        const val WAIT_MILLIS = 20_000L
    }
}

@Implements(MediaRecorder::class)
class ShadowMediaRecorderWithAudio : ShadowMediaRecorder() {
    @Implementation
    override fun setOutputFile(sound: FileDescriptor?) {
        super.setOutputFile(sound)
        Companion.sound = sound
    }

    companion object {
        var sound: FileDescriptor? = null
    }
}

/** What outlives [SpeakPracticeTestActivity]'s recreations: what the practice sent and the microphone it holds. */
internal object SpeakPracticeWindow {
    val sent = mutableListOf<PracticeAction>()
    lateinit var model: SpeakPracticeModel

    val content: PlayableLibraryStepActivityContentSpeak =
        ApiJson.decodeFromString(
            """{"template":"speak","prompt":"Order a coffee.","fields":{"situation":"You are at a café.","sample":"A coffee, please."},
            "check":{"kind":"choice","question":"Q","options":[
            {"id":"a","isCorrect":true,"reason":"r","text":"a"},{"id":"b","isCorrect":false,"reason":"r","text":"b"}]}}""",
        )
    val step = explanationStep("speak")
    val lesson = playable(listOf(step))
}

class SpeakPracticeTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val window = SpeakPracticeWindow
        setContent {
            ZoonkTheme {
                window.model =
                    speakPracticeModel(window.step.id, reopened = null, retried = false) { action, _, _ ->
                        window.sent += action
                        checkResult(isCorrect = false).copy(practiceStatus = PracticeStatus.READY)
                    }
                SpeakPractice(
                    lesson = window.lesson,
                    state = LessonPlayerState(window.lesson.id, mapOf(window.step.id to window.step), listOf(window.step.id)),
                    step = window.step,
                    content = window.content,
                    previous = null,
                    dispatch = {},
                    model = window.model,
                    close = {},
                    reopened = null,
                    backEnabled = false,
                    ask = {},
                    review = {},
                )
            }
        }
    }
}
