package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.drawing.DrawnLessons
import com.zoonk.android.feature.player.engine.isDrawnBoard
import com.zoonk.android.feature.player.language.reading
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/** An unfolded book foldable's spread: the screen on the page before the fold, the learner's turn on the page after it. */
@RunWith(AndroidJUnit4::class)
class LessonSpreadTest {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule(order = 2)
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    private fun described(description: String): DpRect = rule.onNodeWithContentDescription(description).getUnclippedBoundsInRoot()

    private fun assertAfterFold(
        what: String,
        bounds: DpRect,
    ) = assertTrue("$what starts after the fold: $bounds", bounds.left >= FOLD)

    /** With only a title, the page before the fold would hold nothing but the progress. */
    @Test
    @Config(qualifiers = BOOK)
    fun aQuestionWithNothingToFaceLeadsAndItsAnswersFaceIt() {
        harness.play(listOf(checkStep("quiz"), summaryStep("end")))
        rule.onNodeWithText(RIGHT_OPTION).performClick()
        rule.unfoldBook(folds)

        val question = rule.onNodeWithText("What is a cloud made of?").getUnclippedBoundsInRoot()
        assertTrue("the question stays before the fold: $question", question.right <= FOLD)
        assertAfterFold("the answer", rule.onNodeWithText(RIGHT_OPTION).getUnclippedBoundsInRoot())
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled()
    }

    /** A sentence half built isn't the player's answer yet, only the screen's own state: opening or closing the book keeps it. */
    @Test
    @Config(qualifiers = BOOK)
    fun wordsPlacedStayPlacedAsTheBookOpensAndCloses() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(reading("read"), summaryStep("end")), restoration = restoration)
        rule
            .onAllNodesWithText("gato.")
            .onFirst()
            .performClick()

        rule.unfoldBook(folds)
        assertAfterFold("the placed word", described(PLACED))

        // Android recreates the screen as the book folds; window-testing tells the new one of no fold, so it's one column.
        restoration.emulateSavedInstanceStateRestore()
        assertTrue("the placed word is in the one column", described(PLACED).left < FOLD)

        rule.unfoldBook(folds)
        assertAfterFold("the placed word", described(PLACED))
    }

    /** A drawn board's question is on the page before the fold and its endings on the other, and both ask about the same situation. */
    @Test
    @Config(qualifiers = BOOK)
    fun aDrawnBoardsQuestionGoesOnWithItAsTheBookOpensAndCloses() {
        val lesson = DrawnLessons.lesson(DrawnLessons.GEARS)
        val step = lesson.steps.first { it.isDrawnBoard }
        val board = step.content as StepContent.Activity
        val fields = (board.content as CategorizeContent).value.fields
        val asks = checkNotNull(board.drawn).content.asks
        val home = fields.items.first { it.id == asks.first().itemId }.groupId
        val restoration = StateRestorationTester(rule)
        harness.play(lesson.copy(steps = listOf(step)), restoration = restoration)
        rule.unfoldBook(folds)

        rule.onNodeWithText(fields.groups.first { it.id == home }.label).performClick()
        rule.onNodeWithText(asks[1].ask).assertExists()

        restoration.emulateSavedInstanceStateRestore()
        rule.onNodeWithText(asks[1].ask).assertExists()
    }

    /** A chart the question asks about sits before the fold in a spread and in the one column otherwise: what the learner moved goes with it. */
    @Test
    @Config(qualifiers = BOOK)
    fun aMovedSliderStaysAsTheBookFoldsAndOpens() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("formulaModel"), summaryStep("end")), restoration = restoration)
        rule.unfoldBook(folds)
        val rate = rule.onNode(hasContentDescription("Rate per year") and SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress))
        rate.performScrollTo().requestFocus()
        repeat(2) { rate.performKeyInput { pressKey(Key.DirectionRight) } }
        val moved =
            SemanticsMatcher.expectValue(
                SemanticsProperties.StateDescription,
                rate.fetchSemanticsNode().config[SemanticsProperties.StateDescription],
            )

        restoration.emulateSavedInstanceStateRestore()
        rate.assert(moved)

        rule.unfoldBook(folds)
        rate.assert(moved)
    }

    /** The cards sorted so far, the card in hand and what Undo takes back stay as the book opens, closes and opens again. */
    @Test
    @Config(qualifiers = BOOK)
    fun halfSortedCardsAndTheirUndoStayAsTheBookFoldsAndOpens() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("categorize"), summaryStep("end")), restoration = restoration)
        rule.onNodeWithText("Same substance").performScrollTo().performClick()

        for (change in listOf({ rule.unfoldBook(folds) }, restoration::emulateSavedInstanceStateRestore, { rule.unfoldBook(folds) })) {
            change()
            rule.onNodeWithText(appPlural(R.plurals.activities_sorting_sorted_count, 1, 1, 3)).assertExists()
            rule.onNodeWithText("Rusting iron").assertExists()
        }

        rule.onNodeWithText(appString(R.string.activities_sorting_undo)).performScrollTo().performClick()
        rule.onNodeWithText(appPlural(R.plurals.activities_sorting_sorted_count, 0, 0, 3)).assertExists()
        rule.onNodeWithText("Melting ice").assertExists()
    }

    private companion object {
        /** A Galaxy Z Fold's inner display, whose fold runs down its middle: without one it's one column, as a narrower book. */
        const val BOOK = "w707dp-h823dp"
        val FOLD: Dp = 353.5.dp
        val PLACED get() = appString(R.string.player_language_position, 1, "gato.")
    }
}
