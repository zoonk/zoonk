package com.zoonk.android.feature.player

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.core.net.toUri
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.ActivityReadings
import com.zoonk.api.models.ExplanationLessonDeferredPractice
import com.zoonk.api.models.LessonStepAnswer.LessonStepAnswerActivityValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue
import com.zoonk.api.models.SketchReadings
import com.zoonk.api.models.SketchUpload
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.cancel
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class SketchPracticeWindowTest {
    @get:Rule
    val rule = createEmptyComposeRule()

    @get:Rule val folder = TemporaryFolder()

    @Test
    fun reopenedPracticeKeepsThePhotoThroughResizingAndTheResultThroughALessonRefresh() {
        registerTestActivity<SketchPracticeWindow>()
        val step = ActivityFixtures.step(PracticeFixtures.mug, LESSON_ID)
        val finished = playable(listOf(step))
        val practice = ExplanationLessonDeferredPractice(runId = RUN_ID, stepId = step.id)
        val api = FakeLessonPlayerApi(LessonLoad.Ready(finished.copy(deferredPractice = practice)))
        api.grade = { _, _ ->
            api.load = LessonLoad.Ready(finished)
            val reading = SketchReadings(SketchReadings.Kind.SKETCH, emptyList())
            checkResult(isCorrect = false, checked = false).copy(readings = ActivityReadings.SketchReadingsValue(reading))
        }
        val upload = CompletableDeferred<String?>()
        var requests = 0
        val photos =
            object : LessonPlayerApi by api {
                override suspend fun uploadSketch(
                    session: AuthenticatedSession,
                    file: PickedFile,
                    sketch: SketchUpload,
                ): String? {
                    requests++
                    return upload.await()
                }
            }
        val window = LessonPlayerWindow(photos, folder)
        SketchPracticeWindow.player = window
        val path = "sources/demo/sketch-$RUN_ID.jpg"
        ActivityScenario.launch(SketchPracticeWindow::class.java).use { scenario ->
            rule.onNodeWithText(appString(R.string.player_open_practice)).performClick()
            rule.onNodeWithContentDescription(appString(R.string.player_sketch_add)).performClick()
            rule.onNodeWithText(appString(R.string.onboarding_attach_photo_library)).performClick()
            scenario.onActivity {
                val request = shadowOf(it).nextStartedActivityForResult
                it.activityResultRegistry.dispatchResult(request.requestCode, "content://pictures/sketch.jpg".toUri())
            }
            // The picked photo is read off the main thread, and its upload starts back on it.
            rule.waitUntil(5_000) {
                rule.waitForIdle()
                requests == 1
            }
            setWindowQualifiers("w1280dp-h900dp-land")
            scenario.recreate()
            rule.waitForIdle()
            setWindowQualifiers("w411dp-h891dp")
            scenario.recreate()
            rule.waitForIdle()
            upload.complete(path)
            rule.waitForIdle()
            rule.onNodeWithText(appString(R.string.player_see_result)).performClick()
            rule.waitForIdle()
            val answer =
                (
                    api.checks
                        .single()
                        .second.answer as LessonStepAnswerActivityValue
                ).value.answer
            assertEquals(path, (answer as SketchPhotoAnswerValue).value.pathname)
            assertEquals(1, requests)
            rule.onNodeWithText(appString(R.string.player_action_try_again)).assertExists()
            assertEquals(
                LessonLoad.Ready(finished),
                window.store
                    .lesson(LESSON_ID)
                    .state.value.value,
            )
            setWindowQualifiers("w1280dp-h900dp-land")
            scenario.recreate()
            rule.waitForIdle()
            rule.onNodeWithText(appString(R.string.player_action_try_again)).assertExists()
            assertEquals(1, api.checks.size)
        }
        window.scope.cancel()
    }
}

class SketchPracticeWindow : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val load by player.store.lesson(LESSON_ID).collectShown()
                val lesson = (load.value as? LessonLoad.Ready)?.lesson ?: return@ZoonkTheme
                val model = player.viewModel
                val state by model.state.collectAsState()
                val ending by model.ending.collectAsState()
                LaunchedEffect(lesson) { model.open(lesson) }
                LessonPlayer(lesson, state, ending, model, EXITS, rememberAppNavigator(), testTutor)
            }
        }
    }

    companion object {
        internal lateinit var player: LessonPlayerWindow
    }
}
