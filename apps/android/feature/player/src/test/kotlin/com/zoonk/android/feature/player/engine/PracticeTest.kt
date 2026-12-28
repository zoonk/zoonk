package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.code.revealedAnswer
import com.zoonk.android.feature.activities.controlAnswer
import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.activities.sketchAnswer
import com.zoonk.android.feature.player.checkStep
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.model.toStepResult
import com.zoonk.android.feature.player.shownVerdict
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityReadings
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.SketchPoint
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.time.Instant

class PracticeTest {
    private val id = "00000000-0000-4000-8000-000000000001"
    private val email = ActivityFixtures.step(PracticeFixtures.email, id)
    private val target = ActivityFixtures.step(PracticeFixtures.ohmsLaw, id)
    private val neutral = StepResult(false, checked = false)

    private fun LessonPlayerState.act(action: LessonAction) = reduce(this, action, 1).recordPlace(this, action)

    private fun LessonPlayerState.write(
        subject: String,
        opening: String,
    ) = act(LessonAction.SelectAnswer(id, LessonAnswer.Activity(assignmentAnswer(mapOf("subject" to subject, "opening" to opening)))))

    @Test fun workKeptBeforeAStartIsNewerThanTheServersOnTheSamePracticeScreen() {
        fun place(
            revision: Long,
            work: String,
        ) = ApiJson.decodeFromString<LessonPlace>(
            """{"atMap":false,"examples":[{"stepId":"$STEP","shown":$revision}],"guesses":[],"missing":[],"samples":[],"stepId":"$STEP","round":0,"view":"exercise",
               "draft":{"answer":null,"revision":$revision,"shown":0,"work":{"canvas":"$work"}}}""",
        )

        val merged = place(1, "saved").adding(place(2, "kept"), listOf(STEP))

        assertEquals(mapOf("canvas" to "kept"), merged?.draft?.work)
        assertEquals("the most revealed parts of an example count", listOf(2L), merged?.examples?.map { it.shown })
        assertEquals(mapOf("canvas" to "kept"), place(2, "kept").adding(place(1, "saved"), listOf(STEP))?.draft?.work)
    }

    @Test
    fun sketchDraftKeepsPenLiftsOnReturn() {
        val step = ActivityFixtures.step(PracticeFixtures.mug, id)
        val initial = LessonPlayerState.initial("lesson", listOf(step), 0)
        val pad = initial.act(LessonAction.Continue)
        val lines = listOf(listOf(SketchPoint(0.0, 0.0), SketchPoint(0.1, 0.0)), listOf(SketchPoint(0.9, 1.0), SketchPoint(1.0, 1.0)))
        val answer = LessonAnswer.Activity(sketchAnswer(lines))
        val edit = pad.act(LessonAction.SelectAnswer(id, answer))
        assertFalse(step.practiceReady(answer))
        assertTrue(
            step.practiceReady(LessonAnswer.Activity(sketchAnswer(lines + listOf(listOf(SketchPoint(0.0, 0.0), SketchPoint(1.0, 1.0)))))),
        )
        assertEquals(answer, initial.resume(emptyList(), 1, edit.localPlace).answers[id])
    }

    @Test
    fun sketchPhotoSurvivesWithoutAnAssessment() {
        val result =
            ApiJson.decodeFromString<LessonStepCheckResult>(
                """{"checked":false,"isCorrect":false,"savedMistake":false,"corrections":[],
                  "correctAnswer":null,"expected":null,"feedback":null,"keyPoints":null,"score":null,"spelling":null,
                  "readings":{"kind":"sketch","strokes":[],"thumbnail":"YWJj"}}""",
            )
        val drawing = (result.toStepResult(null).readings as ActivityReadings.SketchReadingsValue).value
        assertEquals("YWJj", drawing.thumbnail)
        assertNull(drawing.assessment)
    }

    @Test
    fun leavingTheRecordingForLaterAdvancesWithoutScoringTheTake() {
        val step = ActivityFixtures.step(PracticeFixtures.libraryVolunteers, id)
        val initial = LessonPlayerState.initial("lesson", listOf(step, checkStep("after")), 0)
        assertFalse(initial.bridge)
        val next = initial.act(LessonAction.SkipSteps(listOf(id)))
        assertEquals("after", next.currentStep?.id)
        assertTrue(next.firstVerdicts.isEmpty())
        assertTrue(next.answers.isEmpty())
    }

    @Test
    fun newerPartialWorkReopensTheCanvasEvenWhenBothAnswersAreStillBlank() {
        val step = ActivityFixtures.step("categorize", id)
        val task = step.content as StepContent.Activity
        val sorting = step.copy(content = task.copy(frame = task.frame.copy(practice = email.practice)))
        val initial = LessonPlayerState.initial("lesson", listOf(sorting), 0)
        val start = initial.act(LessonAction.Continue)
        val placed = """{"placements":{"i1":"chemical"},"history":["i1"]}"""
        val edit = start.act(LessonAction.PracticeEdit(id, "state", placed))
        val opened = initial.resume(emptyList(), 1, start.localPlace)
        val started =
            opened.act(
                LessonAction.RunStarted(
                    "run",
                    emptyList(),
                    HyperdriveStart(emptySet(), 0),
                    Instant.fromEpochMilliseconds(2),
                    place = edit.localPlace,
                ),
            )
        assertEquals(edit.practiceWork, started.practiceWork)
        assertTrue(started.round(id) > opened.round(id))
    }

    @Test
    fun aWrongTouchIsNeverAnAnswerToComeBackTo() {
        val step = ActivityFixtures.step("findError", id)
        val task = step.content as StepContent.Activity
        val hunt = step.copy(content = task.copy(frame = task.frame.copy(practice = email.practice)))
        val initial = LessonPlayerState.initial("lesson", listOf(hunt), 0)
        val touched =
            initial
                .copy(startedPractices = setOf(id))
                .act(LessonAction.SelectAnswer(id, LessonAnswer.Activity(selectionAnswer(listOf("s1")))))

        assertTrue(id in touched.answers)
        assertFalse(id in initial.resume(emptyList(), 1, requireNotNull(touched.localPlace)).answers)
    }

    @Test
    fun newestUnsentFieldsSurviveReopeningButNeverReplaceFeedback() {
        val initial = LessonPlayerState.initial("lesson", listOf(email), 0)
        val start = initial.write("June", "")
        val old = requireNotNull(start.localPlace)
        val edit = start.act(LessonAction.PracticeEdit(id, "state", "partial"))
        val fresh = requireNotNull(edit.localPlace)
        val steps = listOf(id)
        val reopened = initial.resume(emptyList(), 1, old.withPendingPractice(fresh, steps))
        assertEquals("partial", reopened.practiceWork["state"])
        assertEquals(fresh, fresh.withPendingPractice(old, steps))
        val tooLarge = edit.act(LessonAction.PracticeEdit(id, "state", "€".repeat(17000)))
        assertEquals(fresh, tooLarge.localPlace)
        val checked = edit.write("June sales", "Can you send it?").act(LessonAction.CheckResolved(id, neutral, false)).localPlace
        assertEquals(checked, checked.withPendingPractice(fresh, steps))
    }

    @Test
    fun restoresUnfinishedWritingAndHelpThenKeepsTheLastResult() {
        val initial = LessonPlayerState.initial("lesson", listOf(email, checkStep("after")), 0)
        val start = initial.write("June", "")
        val mid = start.write("June sales", "").act(LessonAction.PracticeHint(id))
        val draft = requireNotNull(mid.localPlace?.draft)
        assertTrue(draft.revision > requireNotNull(start.localPlace?.draft).revision)
        val restored = initial.resume(emptyList(), 1, mid.localPlace)
        assertEquals(mid.answers, restored.answers)
        assertTrue(id in restored.helped)
        assertFalse(
            restored
                .write("Numbers", "Can you send it?")
                .screen()
                .primary!!
                .enabled,
        )
        assertFalse(
            restored
                .write("June sales", "June sales")
                .screen()
                .primary!!
                .enabled,
        )
        val ready = restored.write("June sales", "Can you send it?")
        assertTrue(ready.screen().primary!!.enabled)
        val result = ready.act(LessonAction.CheckResolved(id, neutral, false))
        assertNull(result.localPlace?.draft)
        assertNull(result.shownVerdict(false, false))
        val revision = result.act(LessonAction.TryAgain).write("Report for June", "Could you send it?")
        val saved = RunAnswer(id, false, Instant.fromEpochMilliseconds(1), result.answers[id], neutral)
        val reopened = initial.resume(listOf(saved), 1, revision.localPlace)
        assertEquals(result.answers, reopened.answers)
        val retained = reopened.act(LessonAction.TryAgain)
        assertEquals(revision.answers, retained.answers)
        val second = retained.act(LessonAction.CheckResolved(id, neutral, false))
        assertEquals(result.localPlace, second.localPlace?.copy(retry = null))
        assertNull(second.localPlace?.retry?.draft)
        val back = second.act(LessonAction.Continue).act(LessonAction.GoBack)
        assertEquals(second.answers, back.answers)
        assertTrue(back.firstVerdicts.isEmpty())
        assertEquals(initial.queue, back.queue)
    }

    @Test
    fun onlyAScoredMissEarnsAnotherRoundAndReopeningItKeepsItsOwnControls() {
        val initial = LessonPlayerState.initial("lesson", listOf(target), 0)
        val reveal = RunAnswer(id, false, Instant.fromEpochMilliseconds(1), LessonAnswer.Activity(revealedAnswer()), neutral)
        val shown = initial.resume(listOf(reveal), 1)
        assertEquals(LessonPhase.Feedback, shown.phase)
        assertEquals(initial.queue, shown.queue)
        assertTrue(shown.firstVerdicts.isEmpty())
        val miss = reveal.copy(answer = LessonAnswer.Activity(controlAnswer(mapOf("R" to 20.0))), result = StepResult(false))
        val retry = initial.resume(listOf(miss), 1).act(LessonAction.Continue)
        assertFalse(retry.bridge)
        assertNull(retry.answers[id])
        val hit = LessonAnswer.Activity(controlAnswer(mapOf("R" to 12.0)))
        val edited = retry.act(LessonAction.SelectAnswer(id, hit))
        assertEquals(1L, edited.localPlace?.round)
        assertEquals(LessonPlace.View.EXERCISE, edited.localPlace?.view)
        val resumed = initial.resume(listOf(miss), 1, edited.localPlace)
        assertEquals(hit, resumed.answers[id])
        assertEquals(miss.answer, resumed.act(LessonAction.GoBack).showAttemptInView().answers[id])
    }

    /** Nothing a learner tries on a tool counts against them. */
    @Test
    fun aMissedTryStaysOnTheToolAndTheNextTouchTakesItsVerdictAway() {
        val tried = LessonPlayerState.initial("lesson", listOf(target), 0).tune(20.0).act(LessonAction.TryMissed(id, StepResult(false)))
        assertEquals(LessonPhase.Playing, tried.phase)
        assertNull(tried.shownVerdict(false, false))
        assertTrue(tried.results.isEmpty() && tried.firstVerdicts.isEmpty() && tried.misses.isEmpty())
        assertEquals(listOf(id), tried.queue)

        val next = tried.tune(12.0)
        assertNull(next.missedTry)
        assertTrue(next.screen().primary!!.enabled)
    }

    private fun LessonPlayerState.tune(ohms: Double) =
        act(LessonAction.SelectAnswer(id, LessonAnswer.Activity(controlAnswer(mapOf("R" to ohms)))))

    private companion object {
        const val STEP = "00000000-0000-4000-8000-000000000301"
    }
}
