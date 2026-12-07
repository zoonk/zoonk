package com.zoonk.android.feature.activities

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.steps.activityRenderers
import com.zoonk.android.feature.player.summaryStep
import com.zoonk.android.ui.testing.appString
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

/** Main's `lesson-explore` browser tests: an explanation draws the activity it explores, with nothing to check. */
@RunWith(AndroidJUnit4::class)
class ExploreFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    @Test
    fun everyActivityAnExplanationCanExploreDrawsWithNothingToCheck() {
        val names = ActivityFixtures.exploreNames.sorted()
        harness.play(names.map { ActivityFixtures.exploreStep(it) } + summaryStep("end"))

        names.forEach { name ->
            assertTrue("$name has no canvas", name.substringBefore('.') in activityRenderers)
            rule.onNodeWithText(name).assertIsDisplayed()
            rule.onNodeWithText(appString(R.string.player_action_check)).assertDoesNotExist()
            harness.tap(appString(R.string.player_action_continue))
        }
    }
}
