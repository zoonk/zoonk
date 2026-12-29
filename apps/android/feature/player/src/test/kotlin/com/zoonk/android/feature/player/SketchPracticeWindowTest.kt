package com.zoonk.android.feature.player

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.core.net.toUri
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentSketch
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.decodeFromJsonElement
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class SketchPracticeWindowTest {
    @get:Rule
    val rule = createEmptyComposeRule()

    @Test
    fun aPhotoPickedInReopenedPracticeCanStillBeSubmittedAfterResizing() {
        registerTestActivity<SketchPracticeWindow>()
        SketchPracticeWindow.requests = 0
        SketchPracticeWindow.upload = CompletableDeferred()
        SketchPracticeWindow.submitted.clear()
        ActivityScenario.launch(SketchPracticeWindow::class.java).use { scenario ->
            rule.onNodeWithText(appString(R.string.player_open_practice)).performClick()
            rule.onNodeWithContentDescription(appString(R.string.player_sketch_add)).performClick()
            rule.onNodeWithText(appString(R.string.onboarding_attach_photo_library)).performClick()
            scenario.onActivity {
                val request = shadowOf(it).nextStartedActivityForResult
                it.activityResultRegistry.dispatchResult(request.requestCode, "content://pictures/sketch.jpg".toUri())
            }
            rule.waitForIdle()
            assertEquals(1, SketchPracticeWindow.requests)
            setWindowQualifiers("w1280dp-h900dp-land")
            scenario.recreate()
            rule.waitForIdle()
            setWindowQualifiers("w411dp-h891dp")
            scenario.recreate()
            rule.waitForIdle()
            SketchPracticeWindow.upload.complete("sketch.jpg")
            rule.waitForIdle()
            rule.onNodeWithText(appString(R.string.player_see_result)).performClick()
            rule.waitForIdle()
            assertEquals(listOf("sketch.jpg"), SketchPracticeWindow.submitted)
            assertEquals(1, SketchPracticeWindow.requests)
        }
    }
}

class SketchPracticeWindow : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val step = ActivityFixtures.step(PracticeFixtures.mug, LESSON_ID)
        val content = ApiJson.decodeFromJsonElement<PlayableLibraryStepActivityContentSketch>(PracticeFixtures.mug)
        setContent {
            ZoonkTheme {
                ReopenSketch(
                    playable(listOf(step)),
                    step,
                    content,
                    RUN_ID,
                    submit = { answer, _, _, _ ->
                        submitted += (answer as SketchPhotoAnswerValue).value.pathname
                        null
                    },
                    upload = {
                        requests++
                        upload.await()
                    },
                    close = {},
                    ask = {},
                    review = {},
                )
            }
        }
    }

    companion object {
        var requests = 0
        val submitted = mutableListOf<String>()
        lateinit var upload: CompletableDeferred<String?>
    }
}
