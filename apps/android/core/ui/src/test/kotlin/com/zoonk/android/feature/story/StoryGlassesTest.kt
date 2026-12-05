package com.zoonk.android.feature.story

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LearnerSummaryBuddy
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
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
        val title = compose.onNodeWithText(appString(R.string.ceremony_glasses_star))
        val before = title.getUnclippedBoundsInRoot()
        capture("glasses-choice-before-save-phone")

        compose.onNodeWithText(appString(R.string.ceremony_wear)).performClick()

        compose.onNodeWithText(appString(R.string.suggestion_save_failed)).assertIsDisplayed()
        assertEquals(before, title.getUnclippedBoundsInRoot())
        compose.onNodeWithText(appString(R.string.ceremony_not_now)).assertIsDisplayed()
        capture("glasses-save-failed-phone")
        compose.onNodeWithText(appString(R.string.ceremony_wear)).performClick()
        compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
        assertEquals(2, saves)
    }

    @Test
    @Config(qualifiers = "w800dp-h920dp-night-xhdpi", fontScale = 2f)
    fun aThrownSaveFailureStillLetsTheLearnerSkip() {
        showGlasses { throw IOException("offline") }

        compose.onNodeWithText(appString(R.string.ceremony_wear)).performClick()

        compose.onNodeWithText(appString(R.string.suggestion_save_failed)).assertIsDisplayed()
        capture("glasses-save-failed-expanded-dark-font200")
        compose.onNodeWithText(appString(R.string.ceremony_not_now)).performClick()
        compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
    }

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun wornGlassesShowOnlyContinueWhenTheLearnerGoesBack() {
        showGlasses { true }

        compose.onNodeWithText(appString(R.string.ceremony_wear)).performClick()
        compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
        compose.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()

        compose.onNodeWithText(appString(R.string.ceremony_wearing)).assertIsDisplayed()
        compose.onAllNodesWithText(appString(R.string.ceremony_glasses_star_detail)).assertCountEquals(0)
        compose.onAllNodesWithText(appString(R.string.ceremony_not_now)).assertCountEquals(0)
        compose.onAllNodesWithText(appString(R.string.ceremony_wear)).assertCountEquals(0)
        capture("glasses-worn-phone")
        compose.onNodeWithText(appString(R.string.steps_continue)).performClick()
        compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
    }

    @Test
    @Config(qualifiers = "w390dp-h850dp-night-xxhdpi")
    fun wornGlassesShowOnlyContinueInTheDark() {
        showGlasses { true }

        compose.onNodeWithText(appString(R.string.ceremony_wear)).performClick()
        compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
        compose.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()

        compose.onNodeWithText(appString(R.string.ceremony_wearing)).assertIsDisplayed()
        compose.onAllNodesWithText(appString(R.string.ceremony_not_now)).assertCountEquals(0)
        capture("glasses-worn-phone-dark")
    }

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun glassesLeftForNowComeOffWhenTheLearnerGoesBack() {
        showGlasses { error("Not now saves nothing") }

        compose.onNodeWithText(appString(R.string.ceremony_not_now)).performClick()
        compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
        compose.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()

        compose.onNodeWithText(appString(R.string.ceremony_glasses_star_detail)).assertIsDisplayed()
        compose.onAllNodesWithText(appString(R.string.ceremony_wearing)).assertCountEquals(0)
        compose.onNodeWithText(appString(R.string.ceremony_wear)).assertIsDisplayed()
        capture("glasses-not-now-phone")
    }

    private fun showGlasses(save: suspend () -> Boolean) = compose.setContent { GlassesStory(save) }

    private fun capture(name: String) {
        System.getProperty("zoonk.shots").orEmpty().takeIf { it.isNotEmpty() }?.let { folder ->
            val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
            writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
        }
    }
}

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w390dp-h850dp")
class StoryGlassesVisitTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    @Test fun successSurvivesRecreation() = exercise(saved = true, leaves = false)

    @Test fun failureSurvivesRecreation() = exercise(saved = false, leaves = false)

    @Test fun successStaysBehindWhenLeaving() = exercise(saved = true, leaves = true)

    @Test fun failureStaysBehindWhenLeaving() = exercise(saved = false, leaves = true)

    private fun exercise(
        saved: Boolean,
        leaves: Boolean,
    ) {
        val app = RuntimeEnvironment.getApplication()
        shadowOf(app.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = GlassesVisitActivity::class.java.name
                packageName = app.packageName
            },
        )
        val appScope = CoroutineScope(Dispatchers.Main.immediate)
        val gate = CompletableDeferred<Boolean>()
        var calls = 0
        var answered = false
        GlassesVisitFixture.visible = true
        GlassesVisitFixture.save = {
            appScope
                .async {
                    calls++
                    gate.await().also { answered = true }
                }.await()
        }
        try {
            ActivityScenario.launch(GlassesVisitActivity::class.java).use { scenario ->
                compose.onNodeWithText(appString(R.string.ceremony_wear)).performClick()
                compose.waitUntil { calls == 1 }
                compose.waitForIdle()
                if (leaves) {
                    GlassesVisitFixture.visible = false
                    compose.waitForIdle()
                } else {
                    setWindowQualifiers("w800dp-h900dp")
                    scenario.recreate()
                    compose.waitForIdle()
                    compose.onNodeWithText(appString(R.string.ceremony_not_now)).assertIsNotEnabled()
                    setWindowQualifiers("w390dp-h850dp")
                    scenario.recreate()
                    compose.waitForIdle()
                    compose.onNodeWithText(appString(R.string.ceremony_not_now)).assertIsNotEnabled()
                }

                gate.complete(saved)
                compose.waitUntil { answered }
                compose.waitForIdle()
                if (leaves) {
                    GlassesVisitFixture.visible = true
                    compose.waitForIdle()
                }

                val advanced = saved && !leaves
                val failed = !saved && !leaves
                compose.onAllNodesWithText(appString(R.string.player_lesson_complete)).assertCountEquals(if (advanced) 1 else 0)
                compose.onAllNodesWithText(appString(R.string.suggestion_save_failed)).assertCountEquals(if (failed) 1 else 0)
                if (!advanced) {
                    compose.onNodeWithText(appString(R.string.ceremony_wear)).assertIsDisplayed()
                    compose.onNodeWithText(appString(R.string.ceremony_not_now)).assertIsDisplayed()
                }
                assertEquals(1, calls)
            }
        } finally {
            appScope.cancel()
        }
    }
}

private object GlassesVisitFixture {
    var visible by mutableStateOf(true)
    lateinit var save: suspend () -> Boolean
}

class GlassesVisitActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            if (GlassesVisitFixture.visible) GlassesStory(GlassesVisitFixture.save)
        }
    }
}

@Composable
private fun GlassesStory(save: suspend () -> Boolean) {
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
    ZoonkTheme {
        CompositionLocalProvider(
            LocalStoryHost provides StoryHost(learnerBuddy = { buddy }, wearGlasses = { save() }),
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
