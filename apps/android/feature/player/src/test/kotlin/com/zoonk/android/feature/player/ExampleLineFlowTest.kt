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
import com.zoonk.android.feature.player.drawing.DrawnLessons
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

        rule.onNodeWithText("Idea intro").assertIsDisplayed()
        assertEquals(emptyList<String>(), api.lineWrites)
        harness.tap(appString(R.string.player_action_continue))

        rule.onNodeWithText("Idea discount").assertIsDisplayed()
        assertEquals(listOf("discount"), api.lineWrites)
        rule.onNodeWithContentDescription(appString(R.string.player_your_example)).assertDoesNotExist()

        writing.complete(Unit)
        rule.waitUntil { rule.onAllNodesWithText(shownDiscount).fetchSemanticsNodes().isNotEmpty() }
        harness.tap(appString(R.string.player_action_continue))

        rule.onNodeWithText("Idea interest").assertIsDisplayed()
        rule.onNodeWithContentDescription(appString(R.string.player_your_example)).assertDoesNotExist()
        assertEquals(listOf("discount"), api.lineWrites)
    }

    @Test
    fun endsWhatADrawnLessonIsForWithTheLearnersOwnExample() {
        val opening = DrawnLessons.lesson(DrawnLessons.GEARS).steps.take(2)
        val bakery = "Quando você pedala até a padaria, a ladeira pede uma marcha mais leve."

        harness.play(opening + summaryStep("end")) { linesToWrite = mapOf(opening[1].id to bakery) }
        harness.tap(appString(R.string.player_action_continue))

        rule.waitUntil { rule.onAllNodesWithText(bakery).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithContentDescription(appString(R.string.player_your_example)).assertExists()
        assertEquals(listOf(opening[1].id), api.lineWrites)
    }

    @Test
    fun keepsTheEverydayExampleOnScreenAndShowsTheLearnersOwnOnTheNext() {
        val writing = CompletableDeferred<Unit>()
        val slice = "Cut a pizza in four, and a 25% discount is one slice you keep."
        val bike = "Renting a bike for longer costs more, even though it's one bike."
        val guitar = "Your guitar paid in ten installments costs more than paid at once."

        harness.play(
            listOf(
                explanationStep("intro"),
                explanationStep("discount", everydayExample = slice),
                explanationStep("interest", everydayExample = bike),
                summaryStep("end"),
            ),
        ) {
            linesToWrite = mapOf("discount" to discount, "interest" to guitar)
            linesGate = writing
        }

        harness.tap(appString(R.string.player_action_continue))
        rule.onNodeWithText(slice).assertIsDisplayed()

        val readsBeforeTheWrite = api.lineReads.size
        writing.complete(Unit)
        rule.waitUntil { api.lineReads.size == readsBeforeTheWrite + 2 }
        rule.waitForIdle()
        rule.onNodeWithText(slice).assertIsDisplayed()
        harness.tap(appString(R.string.player_action_continue))

        rule.onNodeWithText(guitar).assertIsDisplayed()
        rule.onNodeWithText(bike).assertDoesNotExist()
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
        harness.tap(appString(R.string.player_action_continue))

        rule.onNodeWithText("Idea interest").assertIsDisplayed()
        rule.waitUntil { "interest" in api.lineReads }
        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()

        rule.waitUntil { rule.onAllNodesWithText(shownDiscount).fetchSemanticsNodes().isNotEmpty() }
        harness.tap(appString(R.string.player_action_continue))
        rule.onNodeWithText("Idea interest").assertIsDisplayed()
        assertEquals(listOf("discount"), api.lineWrites)
    }
}
