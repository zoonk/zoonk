package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.guide.PracticeGuides
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepAnswer.LessonStepAnswerActivityValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerTurnsValue
import com.zoonk.api.models.PlayableLibraryStep
import com.zoonk.api.models.PlayedTurn
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class GuidedPracticeTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val next get() = appString(R.string.player_action_continue)

    @Test
    fun aPracticeLeftHalfDoneComesBackOnItsTurnAndSendsEveryPressOnce() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(PracticeGuides.step("plants"), summaryStep("end")), restoration) {
            grade = { _, _ -> checkResult(false) }
        }
        harness.tap(next)
        harness.tap("Water it")
        rule.onNodeWithText("Nine days sounds long. Look at the soil again.").assertExists()
        harness.tap("Wait")
        harness.tap(next)
        harness.tap("Water it")
        assertEquals(emptyList<Any>(), harness.api.checks)

        harness.api.runPlace =
            harness.api.places
                .last()
                .place
        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithText("The soil is dry, so the roots have nothing to drink.").assertExists()
        harness.tap(next)
        harness.tap("Water it")
        harness.tap(next)
        harness.tap("Wait")
        harness.tap(next)
        harness.tap(next)

        val sent =
            harness.api.checks
                .single()
                .second.answer as LessonStepAnswerActivityValue
        assertEquals(
            listOf(
                PlayedTurn("case:fern", listOf("water", "wait"), false),
                PlayedTurn("case:basil", listOf("water"), false),
                PlayedTurn("case:ivy", listOf("water"), false),
                PlayedTurn("case:lily", listOf("wait"), false),
            ),
            (sent.value.answer as LessonStepAnswerActivityAnswerTurnsValue).value.turns,
        )
        // Its misses were corrected as they were made, so the practice isn't asked again.
        assertEquals(
            "end",
            harness.viewModel.state.value
                ?.currentStep
                ?.id,
        )
        assertNull(
            harness.viewModel.state.value
                ?.queue
                ?.drop(2)
                ?.firstOrNull(),
        )
    }

    @Test
    fun aPracticeEndingInAChoiceHearsItsHandleMove() {
        val sample =
            PracticeGuides.all
                .getValue("distributionExplorer")
                .getValue("step")
                .jsonObject
        val content = sample.getValue("content").jsonObject
        val check =
            PracticeGuides.all
                .getValue("mapExplorer")
                .getValue("step")
                .jsonObject
                .getValue("content")
                .jsonObject
                .getValue("check")
        val step = JsonObject(sample + ("content" to JsonObject(content + ("check" to check))) + ("roundedAnswer" to JsonNull))
        harness.play(listOf(ApiJson.decodeFromJsonElement(PlayableLibraryStep.serializer(), step).toLessonStep()))
        harness.tap(next)

        val handles = rule.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress))
        handles.onFirst().performSemanticsAction(SemanticsActions.SetProgress) { check(it(70f)) }
        rule.mainClock.advanceTimeBy(1_000)

        rule.onNodeWithText(next).assertIsEnabled()
    }

    @Test
    fun whatWasDoneWithTheWholeToolIsThereAfterLookingBackAScreen() {
        harness.play(listOf(PracticeGuides.step("board")))
        val run = appString(R.string.activities_code_run)
        listOf(run, next, run, next, next).forEach(harness::tap)

        val dayOne = appString(R.string.player_board_day, 1, 5)
        rule.onNodeWithText(appString(R.string.player_board_advance)).performScrollTo().performClick()
        rule.onNodeWithText(dayOne).assertExists()
        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()
        harness.tap(next)

        rule.onNodeWithText(dayOne).assertExists()
    }
}
