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
import com.zoonk.android.feature.player.engine.DrawnWork
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.drawnPlay
import com.zoonk.android.feature.player.engine.isDrawnBoard
import com.zoonk.android.feature.player.engine.recordPlace
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.engine.score
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.DrawingMove
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonPlaceExample
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.PracticeDraft
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.util.UUID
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

    private val board = lesson.steps.first { it.isDrawnBoard }
    private val fields = ((board.content as StepContent.Activity).content as CategorizeContent).value.fields
    private val names = fields.groups.associate { it.id to it.label }
    private val opener = fields.items.first()
    private val wrong = fields.groups.first { it.id != opener.groupId }

    private fun sentPairs(): Map<String, String>? {
        rule.waitUntil { harness.api.checks.isNotEmpty() }
        val sent = harness.api.checks.single()
        return (sent.second.answer as LessonStepAnswer.LessonStepAnswerActivityValue).value.answer.assignmentPairs
    }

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
        harness.tap(content.press)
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
        harness.play(lesson.copy(steps = listOf(board)))
        rule.onNodeWithText(appString(R.string.player_action_continue)).assertIsNotEnabled()

        rule.onNodeWithText(wrong.label).performScrollTo().performClick()
        rule.onNodeWithText(opener.why, substring = true).assertExists()
        fields.items.forEach { rule.onNodeWithText(names.getValue(it.groupId)).performScrollTo().performClick() }

        rule.onNodeWithText(appString(R.string.player_all_in_place)).assertExists()
        val sent = sentPairs()
        assertEquals(fields.items.associate { it.id to it.groupId } + (opener.id to wrong.id), sent)
        assertEquals(
            1,
            harness.viewModel.state.value!!
                .queue
                .count { it == board.id },
        )
        val state = harness.viewModel.state.value!!
        assertEquals(listOf(TaskSegment.Wrong) + fields.items.drop(1).map { TaskSegment.Right } + MAP, state.screen().segments)
        assertEquals(MomentScore(answered = fields.items.size, correct = fields.items.size - 1), state.score())
    }

    /** Any platform may have kept the place, so the board's work is read as web writes it. */
    @Test
    fun aBoardLeftHalfwayOpensOnTheSameSituationWithItsFirstMissStillCounted() {
        val made = """{"firstTaps":{"${opener.id}":"${wrong.id}"},"landed":1,"tried":[]}"""
        val place = kept(board, LessonPlace.View.EXERCISE).copy(draft = PracticeDraft(null, 2, 0, mapOf("board" to made)))
        harness.play(lesson.copy(steps = listOf(board), place = place)) { runPlace = place }

        val (second, rest) = fields.items.drop(1).let { it.first() to it.drop(1) }
        val miss = fields.groups.first { it.id != second.groupId }
        rule.onNodeWithText(miss.label).performScrollTo().performClick()
        assertEquals(
            listOf(TaskSegment.Wrong, TaskSegment.Current) + rest.map { TaskSegment.Ahead } + MAP,
            harness.viewModel.state.value!!
                .screen()
                .segments,
        )
        assertEquals(
            """{"firstTaps":{"${opener.id}":"${wrong.id}","${second.id}":"${miss.id}"},"landed":1,"tried":["${miss.id}"]}""",
            harness.viewModel.state.value!!
                .localPlace
                ?.draft
                ?.work
                ?.get("board"),
        )
        (listOf(second) + rest).forEach { rule.onNodeWithText(names.getValue(it.groupId)).performScrollTo().performClick() }

        val sent = sentPairs()
        assertEquals(
            fields.items.associate { it.id to it.groupId } + (opener.id to wrong.id) + (second.id to miss.id),
            sent,
        )
    }

    @Test
    fun aBoardWhoseAnswerWasNeverKeptShowsOnlyItsLastSituationStillToDo() {
        val taps = fields.items.joinToString(",") { """"${it.id}":"${it.groupId}"""" }
        val made = """{"firstTaps":{$taps},"landed":${fields.items.size},"tried":[]}"""
        val place = kept(board, LessonPlace.View.EXERCISE).copy(draft = PracticeDraft(null, 2, 0, mapOf("board" to made)))
        harness.play(lesson.copy(steps = listOf(board), place = place)) { runPlace = place }

        assertEquals(
            fields.items.drop(1).map { TaskSegment.Right } + TaskSegment.Current + MAP,
            harness.viewModel.state.value!!
                .screen()
                .segments,
        )
    }

    @Test
    fun aDrawingAlreadyPlayedIsKeptWithThePlaceAndOpensFinished() {
        val step = lesson.steps.first { it.drawnPlay is DrawnScreen.Watch }
        val watch = step.drawnPlay as DrawnScreen.Watch
        val played = listOf(LessonPlaceExample(shown = 1, stepId = UUID.fromString(step.id)))
        val fresh = LessonPlayerState.initial("lesson", listOf(step, lesson.steps.last()), 0)
        val action = LessonAction.DrawnWorked(step.id, DrawnWork(watch.place))
        val left = reduce(fresh, action, 1).recordPlace(fresh, action)
        assertEquals(played, left.localPlace?.examples)

        harness.play(lesson.copy(steps = listOf(step, lesson.steps.last()), place = kept(step).copy(examples = played)))

        rule.onNodeWithText(watch.content.word, ignoreCase = true).assertExists()
        rule.onNodeWithText(appString(R.string.player_action_continue)).assertIsEnabled()
    }

    private fun kept(
        step: LessonStep,
        view: LessonPlace.View? = null,
    ) = LessonPlace(
        atMap = false,
        examples = emptyList(),
        guesses = emptyList(),
        missing = emptyList(),
        samples = emptyList(),
        stepId = UUID.fromString(step.id),
        round = view?.let { 0 },
        view = view,
    )

    private companion object {
        const val FILM = 10_000L

        /** The lesson's map comes after its last question. */
        val MAP = TaskSegment.Ahead
    }
}
