package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ExampleLineFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val api get() = harness.api

    private val discount = "At the pharmacy where you work, 25% off a \$40 kit saves \$10."
    private val shownDiscount = "At the pharmacy where you work, 25% off a \$40\u00A0kit saves \$10."

    @Test
    fun writesTheLessonsExamplesFromTheLearnersFirstMoveNeverFromItsOpening() {
        val writing = CompletableDeferred<Unit>()

        harness.play(
            listOf(
                explanationStep("intro"),
                explanationStep("discount", exampleIdea = "A discount on something the learner buys."),
                explanationStep("interest", exampleIdea = "Interest on an installment plan the learner pays."),
                summaryStep("end"),
            ),
        ) {
            linesToWrite = mapOf("discount" to discount)
            linesGate = writing
        }

        rule.onNodeWithText(appString(R.string.player_opening_map_idea, "intro")).assertIsDisplayed()
        assertEquals(emptyList<String>(), api.lineWrites)
        harness.tap(appString(R.string.player_action_next))

        rule.onNodeWithText(appString(R.string.player_opening_map_idea, "discount")).assertIsDisplayed()
        assertEquals(listOf("discount"), api.lineWrites)
        assertEquals(emptyList<String>(), api.lineReads)
        rule.onNodeWithContentDescription(appString(R.string.player_your_example)).assertDoesNotExist()

        writing.complete(Unit)
        rule.waitUntil { rule.onAllNodesWithText(shownDiscount).fetchSemanticsNodes().isNotEmpty() }
        assertEquals(listOf("discount"), api.lineReads)
        harness.tap(appString(R.string.player_action_next))

        rule.onNodeWithText(appString(R.string.player_opening_map_idea, "interest")).assertIsDisplayed()
        rule.waitUntil { "interest" in api.lineReads }
        rule.onNodeWithContentDescription(appString(R.string.player_your_example)).assertDoesNotExist()
        assertEquals(listOf("discount"), api.lineWrites)
    }

    @Test
    fun readsTheLinesAgainWhenTheWritesResponseIsLostAndNeverAsksAgain() {
        harness.play(
            listOf(
                explanationStep("discount", exampleIdea = "A discount on something the learner buys."),
                explanationStep("interest", exampleIdea = "Interest on an installment plan the learner pays."),
                summaryStep("end"),
            ),
        ) {
            linesToWrite = mapOf("discount" to discount)
            linesResponseLost = true
        }

        rule.waitUntil { "discount" in api.lineReads }
        rule.onNodeWithContentDescription(appString(R.string.player_your_example)).assertDoesNotExist()
        harness.tap(appString(R.string.player_action_next))

        rule.onNodeWithText(appString(R.string.player_opening_map_idea, "interest")).assertIsDisplayed()
        rule.waitUntil { "interest" in api.lineReads }
        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()

        rule.waitUntil { rule.onAllNodesWithText(shownDiscount).fetchSemanticsNodes().isNotEmpty() }
        harness.tap(appString(R.string.player_action_next))
        rule.onNodeWithText(appString(R.string.player_opening_map_idea, "interest")).assertIsDisplayed()
        assertEquals(listOf("discount"), api.lineWrites)
    }
}
