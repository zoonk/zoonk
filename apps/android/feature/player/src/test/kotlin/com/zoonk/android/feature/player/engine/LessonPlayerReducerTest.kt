package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.checkStep
import com.zoonk.android.feature.player.explanationStep
import com.zoonk.android.feature.player.hookGuessStep
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PictureDescription
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.shownVerdict
import com.zoonk.android.feature.player.spokenStep
import com.zoonk.android.feature.player.summaryStep
import com.zoonk.android.feature.player.typedAnswerStep
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.ScreenPicture
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.time.Instant

private val STARTED_AT = Instant.parse("2026-10-05T10:00:00Z")
private val NO_HYPERDRIVE = HyperdriveStart(emptySet(), 0)

private fun play(
    steps: List<LessonStep>,
    vararg actions: LessonAction,
): LessonPlayerState = actions.fold(LessonPlayerState.initial("lesson", steps, now = 0)) { state, action -> reduce(state, action, 0) }

private fun LessonPlayerState.then(action: LessonAction) = reduce(this, action, 0)

private fun started() = LessonAction.RunStarted("run", emptyList(), NO_HYPERDRIVE, STARTED_AT)

private val LessonPlayerState.currentId get() = currentStep?.id

class LessonPlayerReducerTest {
    @Test
    fun revealsTheGuessWithoutAPickOrAVerdictWhenTheLearnerDoesNotKnowYet() {
        val steps = listOf(hookGuessStep("hook"), explanationStep("e1"))
        val shown = play(steps, LessonAction.DontKnow("hook"))

        assertEquals(LessonPhase.Feedback, shown.phase)
        assertNull(shown.answers["hook"])
        assertEquals(StepResult(isCorrect = false, correctAnswer = "No", feedback = "No, and here's why."), shown.results["hook"])
        assertEquals(emptyMap<String, Boolean>(), shown.firstVerdicts)
        assertEquals(emptyList<Miss>(), shown.misses)
        assertEquals(emptyList<String>(), shown.skippedWritingStepIds)
        assertEquals(TaskSegment.Done, shown.screen().segments.first())
        assertEquals("e1", shown.then(LessonAction.Continue).currentId)
    }

    @Test
    fun aSkippedSpokenReplayUsesTheAnswerInTheLanguageTheLearnerWasAskedFor() {
        val step = spokenStep("say", heardInstead = true, targetText = "Veo un gato.")

        fun sample(
            cantTalk: Boolean,
            fromServer: String,
        ): String? {
            val result = StepResult(isCorrect = false, checked = false, correctAnswer = fromServer)
            val skipped = play(listOf(step), LessonAction.CheckResolved("say", result, counts = false))
            return skipped.shownVerdict(cantTalk, cantListen = false)?.result?.correctAnswer
        }

        assertEquals("I see a cat.", sample(cantTalk = true, fromServer = "Veo un gato."))
        assertEquals("Veo un gato.", sample(cantTalk = false, fromServer = "I see a cat."))
    }

    @Test
    fun saysWhyAnAnswerWasNotGradedUntilTheNextTry() {
        val guestLimit = CheckIssue.Refused(LessonRefusal.Limited(Limit.Reached(LimitTier.Guest, LimitPeriod.Day)))
        listOf(guestLimit, CheckIssue.NoSpeech).forEach { issue ->
            val refused =
                play(listOf(typedAnswerStep("spoken")), LessonAction.CheckStarted("spoken"), LessonAction.CheckFailed("spoken", issue))
            assertEquals(LessonPhase.Playing, refused.phase)
            assertTrue(refused.checkFailed)
            assertEquals(issue, refused.checkIssue)

            val retried = refused.then(LessonAction.CheckStarted("spoken"))
            assertNull(retried.checkIssue)
            assertNull(retried.then(LessonAction.CheckFailed("spoken")).checkIssue)
        }
    }

    @Test
    fun aQuestionWaitsForItsPictureAndPlaysOnceItComes() {
        val drawing = numberedCheckStep("parts").copy(imagePending = true, pictureWaitStartedAt = 0)
        val waiting = play(listOf(drawing, summaryStep("end")), started(), LessonAction.SelectAnswer("parts", LessonAnswer.Check("right")))

        assertEquals(false, waiting.screen().primary?.enabled)

        val drawn = waiting.then(LessonAction.PicturesRead(listOf(numberedCheckStep("parts").copy(image = PICTURE)), openedAt = 0))

        assertEquals(PICTURE, drawn.currentStep?.image)
        assertEquals(true, drawn.screen().primary?.enabled)
    }

    @Test
    fun aQuestionTakesAnswersWhileAnOptionalPictureIsDrawnAndKeepsThemWhenItLands() {
        val drawing = checkWithPicture("q").copy(imagePending = true, pictureWaitStartedAt = 0)
        val waiting = play(listOf(drawing, summaryStep("end")), started(), LessonAction.SelectAnswer("q", LessonAnswer.Check("right")))

        assertEquals(true, waiting.screen().primary?.enabled)

        val drawn = waiting.then(LessonAction.PicturesRead(listOf(checkWithPicture("q").copy(image = PICTURE)), openedAt = 0))

        assertEquals(PICTURE, drawn.currentStep?.image)
        assertEquals(LessonAnswer.Check("right"), drawn.answers["q"])
    }

    @Test
    fun anActivityAskingAboutAPicturesNumberedPartsWaitsForIt() {
        val timeline = ActivityFixtures.step("timeline", id = "parts")
        val drawing = timeline.copy(picture = ScreenPicture(alt = "A cell", required = true), imagePending = true, pictureWaitStartedAt = 0)
        val answer = LessonAnswer.Activity(checkNotNull(ActivityFixtures.rightAnswer("timeline")))

        val waiting = play(listOf(drawing, summaryStep("end")), started(), LessonAction.SelectAnswer("parts", answer))

        assertEquals(false, waiting.screen().primary?.enabled)
    }

    @Test
    fun aLabeledDiagramWhosePictureNeverCameIsLeftOut() {
        val diagram =
            ActivityFixtures
                .step(
                    "labeledDiagram",
                    id = "diagram",
                ).copy(image = null, imagePending = true, pictureWaitStartedAt = 0)
        val opened = play(listOf(explanationStep("idea"), diagram, summaryStep("end")), started())

        val waitOver = reduce(opened, LessonAction.PicturesRead(emptyList(), openedAt = 0), 300_000)
        assertEquals(listOf("idea", "end"), waitOver.queue)
    }

    @Test
    fun aNumberedPictureQuestionWhosePictureNeverCameIsLeftOut() {
        val drawing = numberedCheckStep("parts").copy(imagePending = true, pictureWaitStartedAt = 0)
        val opened = play(listOf(explanationStep("idea"), drawing, summaryStep("end")), started())

        val stillWaiting = reduce(opened, LessonAction.PicturesRead(emptyList(), openedAt = 0), 60_000)
        assertEquals(listOf("idea", "parts", "end"), stillWaiting.queue)

        val waitOver = reduce(opened, LessonAction.PicturesRead(emptyList(), openedAt = 0), 300_000)
        assertEquals(listOf("idea", "end"), waitOver.queue)
    }
}

private val PICTURE = StepImage("picture", "https://api.zoonk.test/v1/files/picture", "A cell", 800, 1000)

private fun numberedCheckStep(id: String) = checkWithPicture(id, parts = listOf("Nucleus", "Wall"))

private fun checkWithPicture(
    id: String,
    parts: List<String>? = null,
): LessonStep {
    val check = checkStep(id)
    val content = (check.content as StepContent.Check).content
    return check.copy(
        content =
            StepContent.Check(
                content.copy(image = PictureDescription(alt = "A cell", prompt = "A cell", parts = parts)),
            ),
        picture = ScreenPicture(alt = "A cell", required = parts != null),
    )
}
