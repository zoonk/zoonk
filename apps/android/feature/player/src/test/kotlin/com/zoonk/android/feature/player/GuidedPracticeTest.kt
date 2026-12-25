package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.guide.PracticeGuides
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.LessonStepAnswer.LessonStepAnswerActivityValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerTurnsValue
import com.zoonk.api.models.PlayedTurn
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
}
