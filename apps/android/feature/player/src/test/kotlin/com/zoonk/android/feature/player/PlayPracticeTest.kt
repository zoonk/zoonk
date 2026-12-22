package com.zoonk.android.feature.player

import android.content.pm.PackageManager
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.play.PlaySets
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.PlayScorePart
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf

/** A set played to its end is the lesson's answer, and none of it is lost when the answer can't be sent. */
@RunWith(AndroidJUnit4::class)
class PlayPracticeTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule val tempFolder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { tempFolder.newFolder() }

    /** Three notes, as fast as a set goes. */
    private fun shortSet(): LessonStep {
        val step = PlaySets.step("trombone")
        val content = step.content as StepContent.Activity
        val score = requireNotNull(content.score)
        val part = score.parts.first().copy(beatsPerBar = 2, pace = PlayScorePart.Pace.BEAT, tempo = 160, times = 1)
        return step.copy(content = content.copy(score = score.copy(parts = listOf(part))))
    }

    @Test
    fun aSetPlayedAlongIsSentOnceItEndsAndAgainAfterAFailure() {
        val step = shortSet()
        harness.play(listOf(step, summaryStep("end"))) { checkFailures = 1 }

        harness.tap(appString(R.string.activities_play_along))
        rule.waitUntil(
            WAIT_MILLIS,
        ) { rule.onAllNodesWithText(appString(R.string.player_practice_error)).fetchSemanticsNodes().isNotEmpty() }

        rule.onNodeWithText(appString(R.string.activities_play_played_along)).assertIsDisplayed()

        harness.tap(appString(R.string.activities_play_continue))
        rule.waitUntil(WAIT_MILLIS) {
            harness.viewModel.state.value
                ?.phase == LessonPhase.Feedback
        }

        val sent = harness.api.checks.map { (id, input) -> id to input.answer }
        assertEquals(2, sent.size)
        assertEquals(sent[0], sent[1])
        val answer = (sent.first().second as LessonStepAnswer.LessonStepAnswerActivityValue).value.answer
        val played = (answer as LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerPlayedValue).value
        assertFalse(played.listened)
        assertEquals(listOf("three-notes/up"), played.parts.map { it.key })

        harness.viewModel.dispatch(LessonAction.Continue)
        rule.waitUntil(WAIT_MILLIS) {
            harness.viewModel.state.value
                ?.currentStep
                ?.id != step.id
        }
        assertTrue(
            harness.viewModel.state.value
                ?.results
                ?.containsKey(step.id) == true,
        )
    }

    @Test
    fun againStartsTheSetOverOnceForALearnerWhoRefusesTheMicrophone() {
        harness.play(listOf(shortSet(), summaryStep("end")))
        harness.tap(appString(R.string.activities_play_along))
        val again = hasText(appString(R.string.activities_play_again)) and isEnabled()
        rule.waitUntil(WAIT_MILLIS) { rule.onAllNodes(again).fetchSemanticsNodes().isNotEmpty() }

        harness.tap(appString(R.string.activities_play_again))
        rule.mainClock.advanceTimeBy(ANSWERING_MILLIS)
        rule.waitForIdle()

        assertEquals(1, harness.api.checks.size)

        val asked = shadowOf(rule.activity).lastRequestedPermission
        rule.runOnUiThread {
            @Suppress("DEPRECATION")
            rule.activity.onRequestPermissionsResult(
                asked.requestCode,
                asked.requestedPermissions,
                intArrayOf(PackageManager.PERMISSION_DENIED),
            )
        }
        rule.mainClock.advanceTimeBy(300)

        rule.onNodeWithContentDescription(appString(R.string.activities_play_pause)).assertIsDisplayed()
    }

    private companion object {
        /** How long the learner looks at Android's permission question. */
        const val ANSWERING_MILLIS = 2_000L
        const val WAIT_MILLIS = 20_000L
    }
}
