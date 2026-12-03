package com.zoonk.android.feature.story

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LearnerSummaryBuddy
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.io.IOException
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StoryGlassesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun aFailedSaveKeepsTheChoiceAndRetryAdvances() {
        var saves = 0
        showGlasses { ++saves > 1 }
        val title = compose.onNodeWithText("Star glasses!")
        val before = title.getUnclippedBoundsInRoot()
        capture("glasses-choice-before-save-phone")

        compose.onNodeWithText("Wear them").performClick()

        compose.onNodeWithText("That didn't save. Try again.").assertIsDisplayed()
        assertEquals(before, title.getUnclippedBoundsInRoot())
        compose.onNodeWithText("Not now").assertIsDisplayed()
        capture("glasses-save-failed-phone")
        compose.onNodeWithText("Wear them").performClick()
        compose.onNodeWithText("Lesson complete").assertIsDisplayed()
        assertEquals(2, saves)
    }

    @Test
    @Config(qualifiers = "w800dp-h920dp-night-xhdpi", fontScale = 2f)
    fun aThrownSaveFailureStillLetsTheLearnerSkip() {
        showGlasses { throw IOException("offline") }

        compose.onNodeWithText("Wear them").performClick()

        compose.onNodeWithText("That didn't save. Try again.").assertIsDisplayed()
        capture("glasses-save-failed-expanded-dark-font200")
        compose.onNodeWithText("Not now").performClick()
        compose.onNodeWithText("Lesson complete").assertIsDisplayed()
    }

    private fun showGlasses(save: suspend () -> Boolean) {
        val buddy =
            LearnerSummaryBuddy(
                LearnerSummaryBuddy.BeltColor.YELLOW,
                energy = null,
                LearnerSummaryBuddy.Glasses.ROUND,
                LearnerSummaryBuddy.Kind.ZU,
                name = null,
                studiedToday = true,
            )
        val milestone = StoryBeat.Milestone("glasses", UUID(0, 1), MilestoneKind.Glasses, "star", null)
        compose.setContent {
            ZoonkTheme {
                CompositionLocalProvider(
                    LocalStoryHost provides
                        StoryHost(learnerBuddy = { buddy }, wearGlasses = { save() }),
                ) {
                    Story(
                        beats = listOf(milestone, StoryBeat.Done("done", StoryTask.Learn, 10, 1, 1)),
                        live = true,
                        onClose = {},
                        navigate = {},
                    )
                }
            }
        }
    }

    private fun capture(name: String) {
        System.getProperty("zoonk.shots").orEmpty().takeIf { it.isNotEmpty() }?.let { folder ->
            val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
            writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
        }
    }
}
