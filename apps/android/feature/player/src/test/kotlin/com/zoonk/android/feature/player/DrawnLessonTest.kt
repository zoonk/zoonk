package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.pressKey
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.player.drawing.DrawnLessons
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.engine.drawnPlay
import com.zoonk.android.feature.player.engine.isDrawnBoard
import com.zoonk.android.feature.player.engine.score
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.DrawingMove
import com.zoonk.api.models.LessonStepAnswer
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class DrawnLessonTest {
    @get:Rule(order = 0)
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule(order = 1)
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val lesson = DrawnLessons.lesson(DrawnLessons.GEARS)

    private fun position() =
        harness.viewModel.state.value!!
            .position

    @Test
    fun aTryHoldsTheLessonUntilItsDoneAndReopensAsItWasLeft() {
        val read = lesson.steps.first { it.drawnPlay == null }
        val step = lesson.steps.first { it.drawnPlay is DrawnScreen.Try }
        val content = (step.drawnPlay as DrawnScreen.Try).content
        harness.play(lesson.copy(steps = listOf(read, step, lesson.steps.last())))
        harness.tap(appString(R.string.player_action_continue))

        rule.onRoot().performKeyInput { pressKey(Key.DirectionRight) }
        assertEquals(1, position())

        val right =
            lesson.drawing!!.places[content.start.toInt()].moves.first { move ->
                (move as? DrawingMove.DrawingMoveTapValue)?.value?.to in content.works.places
            }
        rule.onNodeWithContentDescription((right as DrawingMove.DrawingMoveTapValue).value.label).performClick()
        harness.tap(content.press!!)
        rule.waitUntil(FILM) {
            harness.viewModel.state.value!!
                .screen()
                .canGoForward
        }
        rule.onNodeWithText(content.works.word).assertExists()

        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()
        harness.tap(appString(R.string.player_action_continue))
        rule.onNodeWithText(content.works.word).assertExists()
        rule.onNodeWithText(appString(R.string.player_action_continue)).assertIsEnabled()
    }

    /** They put a miss right at once, so it's counted by its first tap and never asked again. */
    @Test
    fun theBoardSendsEachFirstTapAndDoesntComeBack() {
        val step = lesson.steps.first { it.isDrawnBoard }
        val fields = ((step.content as StepContent.Activity).content as CategorizeContent).value.fields
        val names = fields.groups.associate { it.id to it.label }
        val first = fields.items.first()
        val wrong = fields.groups.first { it.id != first.groupId }
        harness.play(lesson.copy(steps = listOf(step)))
        rule.onNodeWithText(appString(R.string.player_action_continue)).assertIsNotEnabled()

        rule.onNodeWithText(wrong.label).performScrollTo().performClick()
        rule.onNodeWithText(first.why, substring = true).assertExists()
        fields.items.forEach { rule.onNodeWithText(names.getValue(it.groupId)).performScrollTo().performClick() }

        rule.onNodeWithText(appString(R.string.player_all_in_place)).assertExists()
        rule.waitUntil { harness.api.checks.isNotEmpty() }
        val sent =
            (
                harness.api.checks
                    .single()
                    .second.answer as LessonStepAnswer.LessonStepAnswerActivityValue
            ).value.answer
        assertEquals(fields.items.associate { it.id to it.groupId } + (first.id to wrong.id), sent.assignmentPairs)
        assertEquals(
            1,
            harness.viewModel.state.value!!
                .queue
                .count { it == step.id },
        )
        val state = harness.viewModel.state.value!!
        assertEquals(TaskSegment.Almost, state.screen().segments.first())
        assertEquals(MomentScore(answered = fields.items.size, correct = fields.items.size - 1), state.score())
    }

    private companion object {
        const val FILM = 10_000L
    }
}
