package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LibraryLessonCompletionPlanReveal
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Lesson 1's end, after the questions and with them put off, only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*LessonOneEndScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class LessonOneEndScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun personalized() = shot("14-lesson-1-end", later = false)

    @Test
    fun questionsLater() = shot("15-lesson-1-end-skipped", later = true)

    private fun shot(
        name: String,
        later: Boolean,
    ) {
        val reveal =
            ApiJson.decodeFromString<LibraryLessonCompletionPlanReveal>(
                """{"goalId":"1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d","goalTitle":"Byzantine history","planQuestions":${if (later) 2 else 0},"planReady":true,"questionsLater":$later,"testMinutes":null}""",
            )
        compose.setContent {
            ZoonkTheme {
                LessonOneEnd(
                    StoryEnd(arrives = false, back = {}, total = 3, position = 2, onClose = {}),
                    "The Byzantine Empire",
                    reveal,
                    seeing = false,
                    seeFailed = false,
                    onSeePlan = {},
                    onPersonalize = {},
                    unsaved = {},
                    offer = null,
                )
            }
        }
        compose.waitForIdle()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, compose.onNode(isRoot()).captureRender().asAndroidBitmap())
    }
}
