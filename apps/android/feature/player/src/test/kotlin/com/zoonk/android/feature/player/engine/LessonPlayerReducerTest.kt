package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.RIGHT_OPTION
import com.zoonk.android.feature.player.checkStep
import com.zoonk.android.feature.player.explanationStep
import com.zoonk.android.feature.player.fillBlankStep
import com.zoonk.android.feature.player.hookGuessStep
import com.zoonk.android.feature.player.lessonMapStep
import com.zoonk.android.feature.player.model.Decision
import com.zoonk.android.feature.player.model.GuessHook
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PictureDescription
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.numberAnswerStep
import com.zoonk.android.feature.player.shownVerdict
import com.zoonk.android.feature.player.spokenStep
import com.zoonk.android.feature.player.stepResult
import com.zoonk.android.feature.player.summaryStep
import com.zoonk.android.feature.player.typedAnswerStep
import com.zoonk.android.feature.player.workedExampleStep
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonOrder
import com.zoonk.api.models.ScreenPicture
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.time.Instant

private val STARTED_AT = Instant.parse("2026-10-05T10:00:00Z")
private val ANSWERED_AT = Instant.parse("2026-10-05T10:01:00Z")
private val NO_HYPERDRIVE = HyperdriveStart(emptySet(), 0)

private fun play(
    steps: List<LessonStep>,
    vararg actions: LessonAction,
): LessonPlayerState = actions.fold(LessonPlayerState.initial("lesson", steps, now = 0)) { state, action -> reduce(state, action, 0) }

private fun LessonPlayerState.then(action: LessonAction) = reduce(this, action, 0)

private fun answerCheck(
    stepId: String,
    isCorrect: Boolean,
    attemptId: String = "$stepId-attempt",
): Array<LessonAction> =
    arrayOf(
        LessonAction.SelectAnswer(stepId, LessonAnswer.Check(if (isCorrect) "right" else "wrong")),
        LessonAction.CheckResolved(stepId, stepResult(isCorrect, attemptId), counts = true),
    )

/** A check's saved answer: the right or wrong option, with its verdict. */
private fun saved(
    stepId: String,
    isCorrect: Boolean,
    answeredAt: Instant = ANSWERED_AT,
) = RunAnswer(stepId, isCorrect, answeredAt, LessonAnswer.Check(if (isCorrect) "right" else "wrong"), stepResult(isCorrect))

private fun started(
    vararg answers: RunAnswer,
    hyperdrive: HyperdriveStart = NO_HYPERDRIVE,
) = LessonAction.RunStarted("run", answers.toList(), hyperdrive, STARTED_AT)

private val LessonPlayerState.currentId get() = currentStep?.id

class LessonPlayerReducerTest {
    @Test
    fun aDecisionShowsItsConsequenceAndReopensWithoutAnAttempt() {
        fun decision(
            id: String,
            position: Int,
            situation: String,
        ): LessonStep {
            val guess =
                ApiJson.decodeFromString<GuessHook>(
                    """
                    {
                      "variant":"guess","context":"At the shop","question":"What will you do?","reveal":"Unused",
                      "options":[
                        {"id":"yes","text":"Buy it","isCorrect":false,"consequence":{"kind":"computed","text":"You owe 20."}},
                        {"id":"no","text":"Wait","isCorrect":true,"consequence":{"kind":"shown","text":"The account stays full."}}
                      ],
                      "situation":$situation
                    }
                    """.trimIndent(),
                )
            return LessonStep(id, null, StepContent.Guess(guess), position = position)
        }
        val steps =
            listOf(
                decision("shop", 1, "{}"),
                explanationStep("why", explains = 1).copy(position = 2),
                decision("again", 3, """{"replays":1}"""),
            )
        val picked = LessonAnswer.Hook("yes")
        val shown = play(steps, LessonAction.SelectAnswer("shop", picked), LessonAction.Continue)
        assertEquals("shop" to 1, shown.currentId to shown.revealed["shop"])
        assertFalse(requireNotNull(shown.currentStep).isAnswerable)
        assertFalse(shown.canSwitchOrder)
        val again = shown.then(LessonAction.Continue).then(LessonAction.Continue)
        assertEquals("again", again.currentId)
        assertEquals("yes", again.lastMoveId(requireNotNull(again.currentStep)))
        assertFalse("again" in again.answers)
        assertFalse(requireNotNull(again.screen().primary).enabled)
        assertEquals(PrimaryLabel.SeeHowItWent, again.screen().primary?.label)
        assertTrue(again.results.isEmpty() && again.firstVerdicts.isEmpty() && again.retried.isEmpty())
    }

    @Test
    fun aRuleBoardInsideASituationGivesLocalFeedbackWithoutRecordingAnAttempt() {
        val board = ActivityFixtures.step("ruleBoard")
        val content = board.content as StepContent.Activity
        val move = board.copy(content = content.copy(frame = content.frame.copy(situation = Decision())))
        val answer = LessonAnswer.Activity(requireNotNull(ActivityFixtures.rightAnswer("ruleBoard")))
        val picked = play(listOf(move, explanationStep("why")), LessonAction.SelectAnswer(move.id, answer))
        val primary = requireNotNull(picked.screen().primary)
        assertTrue(primary.enabled)
        assertFalse(primary.isCheck)
        val shown = picked.then(LessonAction.Continue)
        assertEquals(1, shown.revealed[move.id])
        assertEquals(answer, shown.then(LessonAction.SelectAnswer(move.id, null)).answers[move.id])
        val next = shown.then(LessonAction.Continue)
        assertEquals("why", next.currentId)
        assertTrue(next.results.isEmpty() && next.firstVerdicts.isEmpty() && next.retried.isEmpty())
    }

    @Test
    fun theLearnersOwnRuleInASituationIsNeverGradedAndCanBeLeftForNow() {
        val slots = ActivityFixtures.step("slots")
        val content = slots.content as StepContent.Activity
        val rule = slots.copy(content = content.copy(frame = content.frame.copy(situation = Decision())))
        val steps = listOf(rule, explanationStep("why"))
        val empty = play(steps)
        val primary = requireNotNull(empty.screen().primary)
        assertEquals(PrimaryLabel.Continue, primary.label)
        assertFalse(primary.enabled || primary.isCheck)
        val skipped = empty.then(LessonAction.Continue)
        assertEquals("why", skipped.currentId)
        val answer = LessonAnswer.Activity(requireNotNull(ActivityFixtures.rightAnswer("slots")))
        val kept = play(steps, LessonAction.SelectAnswer(rule.id, answer))
        assertTrue(requireNotNull(kept.screen().primary).enabled)
        val next = kept.then(LessonAction.Continue)
        assertEquals("why", next.currentId)
        assertTrue(next.results.isEmpty() && next.firstVerdicts.isEmpty() && next.retried.isEmpty() && next.revealed.isEmpty())
    }

    @Test
    fun onlyAnEarlySwitchKeptForTheLessonChangesTheReportedOrder() {
        val steps =
            listOf(
                checkStep("first").copy(position = 1),
                explanationStep("why", explains = 1).copy(position = 2),
                checkStep("second").copy(position = 3),
                explanationStep("how", explains = 3).copy(position = 4),
            )
        val early = play(steps, LessonAction.SwitchOrder)
        assertEquals(listOf("why", "first", "how", "second"), early.queue)
        assertEquals(JsonPrimitive(LessonOrder.EXPLAIN_FIRST.value), early.order.overrideValue)
        val late = play(steps, *answerCheck("first", true), LessonAction.SwitchOrder)
        assertEquals(listOf("first", "why", "how", "second"), late.queue)
        assertEquals(JsonNull, late.order.overrideValue)
        assertNull(play(listOf(checkStep("first"))).order.overrideValue)
    }

    @Test
    fun showsTheSampleAnswerOfAnOpenAnswerTheLearnerDoesNotKnowWithoutAVerdict() {
        val steps = listOf(typedAnswerStep("first"), explanationStep("tip"), typedAnswerStep("last"))
        val shown = play(steps, LessonAction.DontKnow("first"))

        assertEquals(LessonPhase.Feedback, shown.phase)
        assertNull(shown.notice)
        assertEquals(listOf("first", "tip", "last"), shown.queue)
        assertEquals(listOf("first"), shown.skippedWritingStepIds)
        assertEquals(emptyMap<String, Boolean>(), shown.firstVerdicts)
        val result = shown.results.getValue("first")
        assertFalse(result.checked)
        assertNull(result.answerText)
        assertEquals("Because it maps chances.", result.correctAnswer)

        val next = shown.then(LessonAction.Continue)
        assertEquals("tip", next.currentId)
        assertEquals(listOf("first", "tip", "last"), next.queue)
    }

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
    fun endsWithTheLessonMapOnlyOnceTheMissedCheckCameBack() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), explanationStep("e2"), lessonMapStep())
        val missed = arrayOf(LessonAction.Continue, *answerCheck("q1", false))
        val missedState = play(steps, *missed)

        assertEquals(listOf("e1", "q1", "e2", "q1"), missedState.queue)
        assertEquals(5, missedState.screen().segments.size)

        val onMap = play(steps, *missed, LessonAction.Continue, LessonAction.Continue, *answerCheck("q1", true), LessonAction.Continue)

        assertEquals(LESSON_MAP_STEP_ID, onMap.currentId)
        assertEquals(LessonPhase.Playing, onMap.phase)
        assertEquals(listOf("e1", "q1", "e2", "q1", LESSON_MAP_STEP_ID), onMap.queue)
        assertEquals(PrimaryLabel.Continue, onMap.screen().primary?.label)

        val back = onMap.then(LessonAction.GoBack)
        assertEquals("q1" to LessonPhase.Feedback, back.currentId to back.phase)
        assertEquals(LESSON_MAP_STEP_ID, back.then(LessonAction.Continue).currentId)

        val done = onMap.then(LessonAction.Continue)
        assertEquals(LessonPhase.Completed to CompletionStatus.Saving, done.phase to done.completion?.status)
    }

    @Test
    fun opensAResumedRunWithEveryScreenAnsweredOnTheMapWhoseContinueSaves() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), lessonMapStep())
        val resumed = play(steps, started(saved("q1", true)))

        assertEquals(LESSON_MAP_STEP_ID to LessonPhase.Playing, resumed.currentId to resumed.phase)
        assertNull(resumed.completion)

        val back = resumed.then(LessonAction.GoBack)
        assertEquals("q1" to LessonPhase.Feedback, back.currentId to back.phase)
        assertEquals(LessonAnswer.Check("right") to true, back.answers["q1"] to back.results["q1"]?.isCorrect)
        assertEquals(LESSON_MAP_STEP_ID, back.then(LessonAction.Continue).currentId)

        val done = resumed.then(LessonAction.Continue)
        assertEquals(LessonPhase.Completed to CompletionStatus.Saving, done.phase to done.completion?.status)

        val resynced = done.then(LessonAction.RunResynced(null, listOf(saved("q1", true))))
        assertEquals(LessonPhase.Completed to CompletionStatus.Failed, resynced.phase to resynced.completion?.status)
        assertNull(resynced.notice)
    }

    @Test
    fun skipsTheLessonMapWhenIKnowThisGetsEveryCheckRight() {
        val steps = listOf(explanationStep("e"), checkStep("q1"), lessonMapStep())
        val state = play(steps, LessonAction.KnowThis, *answerCheck("q1", true), LessonAction.Continue)

        assertEquals(LessonCompletion(CompletionStatus.Saving, testedOut = true), state.completion)
        assertFalse(LESSON_MAP_STEP_ID in state.queue)
    }

    @Test
    fun goesBackOneScreenAtATimeShowingAnAnsweredQuestionsResultAgain() {
        val steps = listOf(checkStep("quiz"), explanationStep("a"), explanationStep("b"))
        val atB = play(steps, *answerCheck("quiz", true), LessonAction.Continue, LessonAction.Continue)
        assertEquals("b", atB.currentId)

        val backToA = atB.then(LessonAction.GoBack)
        assertEquals("a" to LessonPhase.Playing, backToA.currentId to backToA.phase)

        val backToQuiz = backToA.then(LessonAction.GoBack)
        assertEquals(LessonPhase.Feedback, backToQuiz.phase)
        assertEquals(0, backToQuiz.position)
        assertTrue(backToQuiz.reviewing)
        assertEquals(true, backToQuiz.results["quiz"]?.isCorrect)

        assertEquals(0, backToQuiz.then(LessonAction.GoBack).position)

        val forward = backToQuiz.then(LessonAction.Continue)
        assertEquals("a", forward.currentId)
        assertFalse(forward.reviewing)
        assertEquals(mapOf("quiz" to true), forward.firstVerdicts)
    }

    /** Previous works from an answered question's result too, back through earlier answered questions, which only show again. */
    @Test
    fun goesBackFromAResultThroughEarlierAnsweredQuestions() {
        val steps = listOf(checkStep("q1"), explanationStep("tip"), checkStep("q2"))
        val atResult = play(steps, *answerCheck("q1", true), LessonAction.Continue, LessonAction.Continue, *answerCheck("q2", true))
        assertEquals(LessonPhase.Feedback to true, atResult.phase to atResult.canGoBack)

        val atTip = atResult.then(LessonAction.GoBack)
        assertEquals("tip" to LessonPhase.Playing, atTip.currentId to atTip.phase)

        val atQ1 = atTip.then(LessonAction.GoBack)
        assertEquals(Triple(0, LessonPhase.Feedback, true), Triple(atQ1.position, atQ1.phase, atQ1.reviewing))
        assertEquals(listOf(TaskSegment.Right, TaskSegment.Done, TaskSegment.Right), atQ1.screen().segments)

        val again = atQ1.then(LessonAction.Continue).then(LessonAction.Continue)
        assertEquals(Triple(2, LessonPhase.Feedback, true), Triple(again.position, again.phase, again.reviewing))
        assertEquals(atResult.answers to atResult.results, again.answers to again.results)
    }

    /** A retry starts over only the first time the learner reaches it; coming back to it after Previous shows its answer. */
    @Test
    fun keepsARetriedQuestionsAnswerWhenTheLearnerGoesBackPastItAndReturns() {
        val steps = listOf(checkStep("quiz"), explanationStep("tip"))
        val retried = play(steps, *answerCheck("quiz", false), LessonAction.Continue, LessonAction.Continue, *answerCheck("quiz", true))
        assertEquals(listOf("quiz", "tip", "quiz") to 2, retried.queue to retried.position)

        val returned =
            retried
                .then(LessonAction.GoBack)
                .then(LessonAction.GoBack)
                .then(LessonAction.Continue)
                .then(LessonAction.Continue)
        assertEquals(Triple(2, LessonPhase.Feedback, true), Triple(returned.position, returned.phase, returned.reviewing))
        assertEquals(retried.results["quiz"] to retried.rounds, returned.results["quiz"] to returned.rounds)

        val atFirst = retried.then(LessonAction.GoBack).then(LessonAction.GoBack)
        assertEquals(0 to false, atFirst.position to atFirst.showAttemptInView().results["quiz"]?.isCorrect)
        assertEquals(listOf(TaskSegment.Wrong, TaskSegment.Done, TaskSegment.Right), atFirst.screen().segments)
    }

    /** Going back is looking, not undoing: Previous and Explain first keep a screen's answer, revealed steps and round. */
    @Test
    fun previousAndSwitchOrderKeepTheScreenAsTheLearnerLeftIt() {
        val steps = listOf(explanationStep("intro"), checkStep("quiz"), explanationStep("after"))
        val picked = play(steps, LessonAction.Continue, LessonAction.SelectAnswer("quiz", LessonAnswer.Check("right")))
        val returned = picked.then(LessonAction.GoBack).then(LessonAction.Continue)
        assertEquals("quiz", returned.currentId)
        assertEquals(LessonAnswer.Check("right") to 0, returned.answers["quiz"] to returned.round("quiz"))

        val revealing = play(listOf(explanationStep("intro"), workedExampleStep("worked")), LessonAction.Continue, LessonAction.Continue)
        val reread = revealing.then(LessonAction.GoBack).then(LessonAction.Continue)
        assertEquals(2 to 0, reread.revealed["worked"] to reread.round("worked"))

        val explained =
            play(
                listOf(checkStep("quiz"), explanationStep("e1", explains = 0).copy(position = 1)),
                LessonAction.SwitchOrder,
                LessonAction.Continue,
            )
        assertEquals("quiz" to 0, explained.currentId to explained.round("quiz"))
    }

    /** Only a checked attempt coming back starts a screen over, and its canvas with it. */
    @Test
    fun aScreenStartsOverOnlyWhenACheckedAttemptComesBack() {
        val missed = play(listOf(checkStep("quiz"), explanationStep("after")), *answerCheck("quiz", false), LessonAction.Continue)
        val comesBack = missed.then(LessonAction.Continue)

        assertEquals("quiz" to 1, comesBack.currentId to comesBack.round("quiz"))
        assertNull(comesBack.answers["quiz"])
        assertNull(comesBack.results["quiz"])
    }

    /** Previous goes back past a retry still to answer: its earlier copy shows the first attempt, and the retry still asks. */
    @Test
    fun goesBackPastARetryStillToAnswerShowingItsFirstAttempt() {
        val steps = listOf(checkStep("quiz"), explanationStep("after"))
        val picked = LessonAnswer.Check("right")
        val retry =
            play(
                steps,
                *answerCheck("quiz", false),
                LessonAction.Continue,
                LessonAction.Continue,
                LessonAction.SelectAnswer("quiz", picked),
            )
        assertEquals(Triple(2, LessonPhase.Playing, true), Triple(retry.position, retry.phase, retry.canGoBack))

        val atFirst = retry.then(LessonAction.GoBack).then(LessonAction.GoBack)
        assertEquals(Triple(0, LessonPhase.Feedback, true), Triple(atFirst.position, atFirst.phase, atFirst.reviewing))
        val shown = atFirst.showAttemptInView()
        assertEquals(LessonAnswer.Check("wrong") to false, shown.answers["quiz"] to shown.results["quiz"]?.isCorrect)

        val returned = atFirst.then(LessonAction.Continue).then(LessonAction.Continue)
        assertEquals(Triple(2, LessonPhase.Playing, false), Triple(returned.position, returned.phase, returned.reviewing))
        assertEquals(picked to null, returned.answers["quiz"] to returned.results["quiz"])
        assertEquals(retry.rounds, returned.rounds)
        assertEquals(returned, returned.showAttemptInView())

        val straightBack = play(listOf(checkStep("last")), *answerCheck("last", false), LessonAction.Continue)
        assertEquals(1 to true, straightBack.position to straightBack.canGoBack)
        assertEquals(
            false,
            straightBack
                .then(LessonAction.GoBack)
                .showAttemptInView()
                .results["last"]
                ?.isCorrect,
        )
    }

    @Test
    fun aScreenWaitingForItsSelfCorrectionComesBackOpenToFix() {
        val built = LessonAnswer.FillBlank(listOf("wrong"))
        val wrong = LessonAction.CheckResolved("order", stepResult(false), counts = true)
        val steps = listOf(explanationStep("intro"), fillBlankStep("order"), summaryStep("end"))
        val correcting = play(steps, LessonAction.Continue, LessonAction.SelectAnswer("order", built), wrong)
        assertNotNull(correcting.missedTry)

        val returned = correcting.then(LessonAction.GoBack).then(LessonAction.Continue)
        assertEquals(Triple(null, LessonPhase.Playing, built), Triple(returned.missedTry, returned.phase, returned.answers["order"]))
        assertEquals(PrimaryLabel.Check, returned.screen().primary?.label)
    }

    @Test
    fun leavesOutTheRestOfTheWritingAndGoesOnFromWhereTheLearnerIs() {
        val steps = listOf(typedAnswerStep("write-1"), explanationStep("tip"), typedAnswerStep("write-2"), summaryStep("end"))
        val skipped = play(steps, LessonAction.SkipSkill(DaySkill.Writing))

        assertEquals(listOf("tip", "end"), skipped.queue)
        assertEquals("tip", skipped.currentId)
        assertEquals(listOf("write-1", "write-2"), skipped.skippedWritingStepIds)
        assertEquals(LessonNotice.SkillSkipped, skipped.notice)
        assertNull(skipped.then(LessonAction.Continue).notice)
    }

    @Test
    fun keepsNumberQuestionsWhenTheRestOfTheWritingIsLeftOut() {
        val skipped =
            play(listOf(typedAnswerStep("write"), numberAnswerStep("count"), summaryStep("end")), LessonAction.SkipSkill(DaySkill.Writing))

        assertEquals(listOf("count", "end"), skipped.queue)
        assertEquals("count", skipped.currentId)
        assertEquals(listOf("write"), skipped.skippedWritingStepIds)
    }

    @Test
    fun putsTheWritingBackWithTurnBackOnUntilTheLearnerMovesOn() {
        val steps = listOf(explanationStep("tip"), typedAnswerStep("write"), summaryStep("end"))
        val skipped = play(steps, LessonAction.SkipSkill(DaySkill.Writing, opening = true))
        assertEquals(LessonNotice.SkillSkipped, skipped.notice)
        assertEquals(listOf("tip", "end"), skipped.queue)

        val restored = skipped.then(LessonAction.RestoreSkill)
        assertNull(restored.notice)
        assertEquals(0, restored.position)
        assertEquals(listOf("tip", "write", "end"), restored.queue)
        assertEquals(emptyList<String>(), restored.skippedWritingStepIds)

        val movedOn = skipped.then(LessonAction.Continue)
        assertSame(movedOn, movedOn.then(LessonAction.RestoreSkill))
    }

    @Test
    fun keepsTodaysWritingNoticeAndUndoWhenTheRunStartReconcilesStaleProgress() {
        val steps = listOf(checkStep("quiz"), typedAnswerStep("write"), explanationStep("tip"), summaryStep("end"))
        val resumed = play(steps, LessonAction.SkipSkill(DaySkill.Writing, opening = true), started(saved("quiz", true)))

        assertEquals(LessonNotice.SkillSkipped, resumed.notice)
        assertEquals("tip", resumed.currentId)
        assertEquals(listOf("write"), resumed.skippedWritingStepIds)

        val restored = resumed.then(LessonAction.RestoreSkill)
        assertEquals("write", restored.currentId)
        assertEquals(listOf("quiz", "write", "tip", "end"), restored.queue)
        assertEquals(emptyList<String>(), restored.skippedWritingStepIds)
        assertEquals(mapOf("quiz" to true), restored.firstVerdicts)
        assertEquals("run", (restored.run as LessonRun.Started).runId)
    }

    @Test
    fun bringsTheLearnerBackToTheScreenTheyLeftWithCantWriteNow() {
        val restored =
            play(
                listOf(typedAnswerStep("write"), explanationStep("tip")),
                LessonAction.SkipSkill(DaySkill.Writing),
                LessonAction.RestoreSkill,
            )
        assertEquals("write" to LessonPhase.Playing, restored.currentId to restored.phase)
    }

    @Test
    fun waitsForFinishWhenWritingLeftOutAsTheLessonOpensLeavesNothingToDo() {
        val opened = play(listOf(typedAnswerStep("write")), LessonAction.SkipSkill(DaySkill.Writing, opening = true))
        assertEquals(LessonPhase.Completed, opened.phase)
        assertEquals(CompletionStatus.Ready, opened.completion?.status)
    }

    @Test
    fun leavesOutTheSpeakingThereIsNothingToHearInsteadAndGoesOnFromWhereTheLearnerIs() {
        val steps = listOf(spokenStep("say-1"), spokenStep("heard", heardInstead = true), spokenStep("say-2"), summaryStep("end"))
        val skipped = play(steps, LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false)))

        assertEquals(listOf("heard", "end"), skipped.queue)
        assertEquals("heard", skipped.currentId)
        assertEquals(listOf("say-1", "say-2"), skipped.unavailableStepIds)
        assertEquals(emptyList<String>(), skipped.skippedWritingStepIds)
        assertEquals(LessonNotice.SkillSkipped to DaySkill.Speaking(cantListen = false), skipped.notice to skipped.skillRestore?.skill)
    }

    @Test
    fun leavesOutTheSpeakingHeardInsteadOnceTheLearnerCantListenEither() {
        val steps = listOf(spokenStep("heard", heardInstead = true), explanationStep("tip"), spokenStep("later", heardInstead = true))
        val hearing = play(steps, LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false)))
        assertEquals("heard" to null, hearing.currentId to hearing.notice)

        val unheard = hearing.then(LessonAction.SkipSkill(DaySkill.Speaking(cantListen = true)))
        assertEquals(listOf("tip"), unheard.queue)
        assertEquals("tip", unheard.currentId)
        assertEquals(listOf("heard", "later"), unheard.unavailableStepIds)
        assertEquals(LessonNotice.SkillSkipped, unheard.notice)
    }

    @Test
    fun turnBackOnPutsBackBothSpeakingSkipsMadeOnTheSameScreen() {
        val steps = listOf(spokenStep("heard", heardInstead = true), spokenStep("say"), summaryStep("end"))
        val unheard =
            play(
                steps,
                LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false)),
                LessonAction.SkipSkill(DaySkill.Speaking(cantListen = true)),
            )
        assertEquals(listOf("end"), unheard.queue)

        val restored = unheard.then(LessonAction.RestoreSkill)
        assertEquals(listOf("heard", "say", "end"), restored.queue)
        assertEquals("heard", restored.currentId)
        assertEquals(emptyList<String>(), restored.unavailableStepIds)
    }

    @Test
    fun turnBackOnKeepsOutADictationLeftOutBetweenTwoSpeakingSkips() {
        val steps = listOf(spokenStep("heard", heardInstead = true), checkStep("dictation"), spokenStep("say"), summaryStep("end"))
        val unheard =
            play(
                steps,
                LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false)),
                LessonAction.SkipSteps(listOf("dictation")),
                LessonAction.SkipSkill(DaySkill.Speaking(cantListen = true)),
            )
        assertEquals(listOf("end"), unheard.queue)

        val restored = unheard.then(LessonAction.RestoreSkill)
        assertEquals(listOf("heard", "say", "end"), restored.queue)
        assertEquals("heard", restored.currentId)
        assertEquals(listOf("dictation"), restored.unavailableStepIds)
    }

    @Test
    fun putsTheSpeakingBackWithTurnBackOnUntilTheLearnerMovesOn() {
        val steps = listOf(explanationStep("tip"), spokenStep("say"), summaryStep("end"))
        val skipped = play(steps, LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false), opening = true))
        assertEquals(listOf("tip", "end"), skipped.queue)

        val restored = skipped.then(LessonAction.RestoreSkill)
        assertNull(restored.notice)
        assertEquals(listOf("tip", "say", "end"), restored.queue)
        assertEquals(emptyList<String>(), restored.unavailableStepIds)

        val movedOn = skipped.then(LessonAction.Continue)
        assertEquals("end", movedOn.currentId)
        assertSame(movedOn, movedOn.then(LessonAction.RestoreSkill))
    }

    @Test
    fun turnBackOnKeepsOutTheScreensThatCantBePlayed() {
        val steps = listOf(spokenStep("say"), typedAnswerStep("numbered"), explanationStep("tip"))
        val skipped =
            play(steps, LessonAction.SkipSteps(listOf("numbered")), LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false)))

        assertEquals(listOf("numbered", "say"), skipped.unavailableStepIds)
        assertEquals(listOf("numbered"), skipped.then(LessonAction.RestoreSkill).unavailableStepIds)
    }

    @Test
    fun keepsTodaysSpeakingNoticeAndUndoWhenTheRunStartReconcilesStaleProgress() {
        val steps = listOf(checkStep("quiz"), spokenStep("say"), explanationStep("tip"), summaryStep("end"))
        val resumed =
            play(steps, LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false), opening = true), started(saved("quiz", true)))

        assertEquals(LessonNotice.SkillSkipped, resumed.notice)
        assertEquals("tip", resumed.currentId)
        assertEquals(listOf("say"), resumed.unavailableStepIds)

        val restored = resumed.then(LessonAction.RestoreSkill)
        assertEquals("say", restored.currentId)
        assertEquals(listOf("quiz", "say", "tip", "end"), restored.queue)
        assertEquals(emptyList<String>(), restored.unavailableStepIds)
    }

    @Test
    fun keepsSpeakingLeftOutWhenAMissingAnswerResyncsTheSameLesson() {
        val steps = listOf(checkStep("quiz"), spokenStep("say"), summaryStep("end"))
        val skip = LessonAction.SkipSkill(DaySkill.Speaking(cantListen = false))
        val done = play(steps, *answerCheck("quiz", true), LessonAction.Continue, skip, LessonAction.Continue)

        val resumed = done.then(LessonAction.RunResynced(runId = null, answers = emptyList()))
        assertEquals(listOf("quiz", "end"), resumed.queue)
        assertEquals(listOf("say"), resumed.unavailableStepIds)
    }

    @Test
    fun leavesOutScreensThatCantBePlayedTheOneInViewTooAndKeepsTheOnesBefore() {
        val steps = listOf(explanationStep("tip"), typedAnswerStep("numbered"), explanationStep("next"), summaryStep("end"))
        val left = play(steps, LessonAction.Continue, LessonAction.SkipSteps(listOf("numbered")))

        assertEquals(listOf("tip", "next", "end"), left.queue)
        assertEquals("next", left.currentId)
    }

    @Test
    fun finishesALessonWhoseOnlyScreensLeftWereSkipped() {
        val done =
            play(listOf(explanationStep("tip"), typedAnswerStep("write")), LessonAction.Continue, LessonAction.SkipSkill(DaySkill.Writing))
        assertEquals(LessonPhase.Completed to CompletionStatus.Saving, done.phase to done.completion?.status)
    }

    @Test
    fun keepsWritingSkippedWhenAMissingNonWritingAnswerResyncsTheSameLesson() {
        val steps = listOf(checkStep("quiz"), typedAnswerStep("write"), summaryStep("end"))
        val done =
            play(steps, *answerCheck("quiz", true), LessonAction.Continue, LessonAction.SkipSkill(DaySkill.Writing), LessonAction.Continue)

        val resumed = done.then(LessonAction.RunResynced(runId = null, answers = emptyList()))
        assertEquals("quiz", resumed.currentId)
        assertEquals(listOf("quiz", "end"), resumed.queue)
        assertEquals(listOf("write"), resumed.skippedWritingStepIds)
    }

    @Test
    fun waitsForFinishWhenTheLastScreenDisappearsWithoutALearnerAction() {
        val done = play(listOf(typedAnswerStep("numbered")), LessonAction.SkipSteps(listOf("numbered")))
        assertEquals(LessonPhase.Completed to CompletionStatus.Ready, done.phase to done.completion?.status)
        assertEquals(CompletionStatus.Saving, done.then(LessonAction.CompletionRetried).completion?.status)
    }

    @Test
    fun revealsAWorkedExampleOneStepAtATimeBeforeMovingOn() {
        val steps = listOf(workedExampleStep("worked"), summaryStep("summary"))
        val shown = (0..2).map { count -> play(steps, *Array(count) { LessonAction.Continue }).revealed["worked"] ?: 1 }

        assertEquals(listOf(1, 2, 3), shown)
        assertEquals("summary", play(steps, LessonAction.Continue, LessonAction.Continue, LessonAction.Continue).currentId)
    }

    @Test
    fun showsFeedbackAfterACheckAndCountsOnlyTheFirstVerdict() {
        val state = play(listOf(checkStep("quiz"), summaryStep("s")), *answerCheck("quiz", true))
        assertEquals(LessonPhase.Feedback, state.phase)
        assertEquals(mapOf("quiz" to true), state.firstVerdicts)

        val next = state.then(LessonAction.Continue)
        assertEquals(LessonPhase.Playing to "s", next.phase to next.currentId)
    }

    @Test
    fun sendsAMissedCheckToTheEndOfTheLessonOnceFresh() {
        val steps = listOf(checkStep("quiz"), explanationStep("e"))
        val missed = play(steps, *answerCheck("quiz", false), LessonAction.Continue, LessonAction.Continue)

        assertEquals(listOf("quiz", "e", "quiz"), missed.queue)
        assertEquals("quiz", missed.currentId)
        assertNull(missed.answers["quiz"])
        assertNull(missed.results["quiz"])

        val missedAgain = missed.then(answerCheck("quiz", false)[0]).then(answerCheck("quiz", false)[1])
        assertEquals(listOf("quiz", "e", "quiz"), missedAgain.queue)
        assertEquals(mapOf("quiz" to false), missedAgain.firstVerdicts)

        val done = missedAgain.then(LessonAction.Continue)
        assertEquals(LessonPhase.Completed, done.phase)
        assertEquals(LessonCompletion(CompletionStatus.Saving, testedOut = false), done.completion)
    }

    @Test
    fun letsALanguageAnswerSelfCorrectOnceBeforeTheAnswerShowsCountingTheFirstTry() {
        val wrong = LessonAction.CheckResolved("order", stepResult(false), counts = true)
        val firstTry = play(listOf(fillBlankStep("order"), summaryStep("end")), wrong)

        assertNull(firstTry.notice)
        assertNotNull(firstTry.missedTry)
        assertEquals(LessonPhase.Playing, firstTry.phase)
        assertTrue(firstTry.results.isEmpty())
        assertEquals(PrimaryLabel.TryAgain, firstTry.screen().primary?.label)

        val secondTry = firstTry.then(LessonAction.TryAgain).then(wrong)
        assertNull(secondTry.missedTry)
        assertEquals(LessonPhase.Feedback, secondTry.phase)
        assertEquals(RIGHT_OPTION, secondTry.results["order"]?.correctAnswer)
        assertEquals(mapOf("order" to false), secondTry.firstVerdicts)
    }

    @Test
    fun listeningInsteadOfSpeakingKeepsTheFirstMissAndLetsTheLearnerCorrectItOnce() {
        val step = spokenStep("say", heardInstead = true)
        val built = LessonAnswer.Listening(listOf("hungry.", "I'm"))
        val miss = LessonAction.CheckResolved("say", stepResult(false), counts = true)
        val checked = play(listOf(step), LessonAction.SelectAnswer("say", built), miss)
        assertEquals(PrimaryLabel.TryAgain, checked.screen().primary?.label)
        assertEquals(built, checked.answers["say"])

        val again = checked.then(LessonAction.TryAgain).then(miss)
        assertEquals(LessonPhase.Feedback, again.phase)
        assertEquals(mapOf("say" to false), again.firstVerdicts)
    }

    @Test
    fun resumesTheLastWordBankMissWithTheSameWordsAndNoSecondCorrection() {
        val steps = listOf(spokenStep("say", heardInstead = true), checkStep("next"))
        val answer = LessonAnswer.Listening(listOf("the", "the", "cat."))
        val missed = RunAnswer("say", false, ANSWERED_AT, answer, stepResult(false))
        val disputed = missed.copy(answer = null, result = missed.result.copy(disputed = true))
        assertEquals(PrimaryLabel.TryAgain, play(steps, started(disputed, missed)).screen().primary?.label)
        val back = play(steps, started(missed))
        assertEquals("say", back.currentId)
        assertEquals(answer, back.answers["say"])
        assertEquals(LessonPhase.Playing, back.phase)
        assertEquals(mapOf("say" to false), back.firstVerdicts)
        assertEquals(PrimaryLabel.TryAgain, back.screen().primary?.label)
        val cleared = back.then(LessonAction.SelectAnswer("say", LessonAnswer.Listening(emptyList())))
        assertEquals(SpokenMode.Listen, cleared.spokenMode(steps.first(), cantTalk = false, cantListen = false))
        assertEquals(false, cleared.screen().primary?.enabled)
        val again = back.then(LessonAction.TryAgain).then(LessonAction.CheckResolved("say", stepResult(false), counts = true))
        assertEquals(LessonPhase.Feedback, again.phase)
        assertEquals("next", play(steps, started(missed, missed)).currentId)
        assertEquals("next", back.then(started(missed, missed)).currentId)
        assertEquals(LessonPhase.Completed, play(steps, started(missed, saved("next", true))).phase)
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
    fun revealsAHooksGuessWithoutCountingIt() {
        val state =
            play(
                listOf(hookGuessStep("hook"), explanationStep("e")),
                LessonAction.SelectAnswer("hook", LessonAnswer.Hook("yes")),
                LessonAction.CheckResolved("hook", stepResult(false), counts = false),
            )

        assertEquals(LessonPhase.Feedback, state.phase)
        assertTrue(state.firstVerdicts.isEmpty())
        assertEquals(listOf("hook", "e"), state.queue)
    }

    @Test
    fun waitsForTheServerOnATypedAnswerAndLetsTheLearnerRetryWhenItFails() {
        val typed = LessonAction.SelectAnswer("typed", LessonAnswer.Typed("A map"))
        val checking = play(listOf(typedAnswerStep("typed")), typed, LessonAction.CheckStarted("typed"))
        assertEquals(LessonPhase.Checking, checking.phase)
        assertEquals(PrimaryAction(isCheck = true, label = PrimaryLabel.Check, busy = true, enabled = false), checking.screen().primary)

        val failed = checking.then(LessonAction.CheckFailed("typed"))
        assertEquals(LessonPhase.Playing, failed.phase)
        assertTrue(failed.checkFailed)
        assertEquals(typed.answer, failed.answers["typed"])

        val graded =
            failed
                .then(
                    LessonAction.CheckStarted("typed"),
                ).then(LessonAction.CheckResolved("typed", stepResult(true), counts = true))
        assertEquals(LessonPhase.Feedback, graded.phase)
        assertFalse(graded.checkFailed)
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
    fun bringsTheExplanationInFrontOfAQuestionWithSwitchOrderAndCountsOnlyTheKeptSwitch() {
        val state =
            play(
                listOf(
                    checkStep("quiz").copy(position = 1),
                    explanationStep("e1", explains = 1).copy(position = 2),
                    workedExampleStep("w", explains = 1).copy(position = 3),
                    checkStep("quiz2").copy(position = 4),
                ),
                LessonAction.SwitchOrder,
            )
        assertEquals(listOf("e1", "w", "quiz", "quiz2"), state.queue)
        assertEquals("e1", state.currentId)
        assertEquals(
            "explainFirst",
            state.order.overrideValue
                ?.toString()
                ?.trim('"'),
        )
        val back = state.switchOrder(1)
        assertEquals("quiz", back.currentId)
        assertEquals(kotlinx.serialization.json.JsonNull, back.order.overrideValue)

        val noExplanation = play(listOf(checkStep("quiz"), checkStep("quiz2")), LessonAction.SwitchOrder)
        assertEquals(listOf("quiz", "quiz2"), noExplanation.queue)
    }

    @Test
    fun endsTheLessonWhenIKnowThisGetsEveryCheckRight() {
        val steps = listOf(explanationStep("e"), checkStep("q1"), explanationStep("e2"), checkStep("quiz2"))
        val state =
            play(
                steps,
                LessonAction.KnowThis,
                *answerCheck("q1", true),
                LessonAction.Continue,
                *answerCheck("quiz2", true),
                LessonAction.Continue,
            )

        assertEquals(LessonPhase.Completed, state.phase)
        assertEquals(LessonCompletion(CompletionStatus.Saving, testedOut = true), state.completion)
        assertEquals(mapOf("q1" to true, "quiz2" to true), state.firstVerdicts)
    }

    @Test
    fun returnsToTheLessonWhenIKnowThisMissesACheckWhichComesBackAtTheEnd() {
        val steps = listOf(explanationStep("e"), checkStep("q1"), explanationStep("e2"), checkStep("quiz2"), explanationStep("e3"))
        val quick =
            arrayOf(
                LessonAction.KnowThis,
                *answerCheck("q1", true),
                LessonAction.Continue,
                *answerCheck("quiz2", false),
                LessonAction.Continue,
            )
        val state = play(steps, *quick)

        assertNull(state.notice)
        assertEquals(LessonPhase.Playing, state.phase)
        assertEquals(listOf("e", "e2", "e3", "quiz2"), state.queue)
        assertNull(state.quickCheck)
        assertEquals(listOf("quiz2"), state.retried)
        assertEquals("e", state.currentId)
        assertEquals(mapOf("q1" to true, "quiz2" to false), state.firstVerdicts)

        val retry = play(steps, *quick, LessonAction.Continue, LessonAction.Continue, LessonAction.Continue)
        assertEquals("quiz2", retry.currentId)
        assertNull(retry.quickCheck)
        assertNull(retry.answers["quiz2"])
        assertFalse(retry.canSwitchOrder)
    }

    @Test
    fun opensARunTheLearnerComesBackToAtTheFirstScreenStillToAnswer() {
        val steps =
            listOf(
                hookGuessStep("hook"),
                explanationStep("e1"),
                checkStep("q1"),
                explanationStep("e2"),
                checkStep("q2"),
                summaryStep("sum"),
            )
        val resumed = play(steps, started(saved("q1", false)))

        assertEquals(mapOf("q1" to false), resumed.firstVerdicts)
        assertEquals(LessonPhase.Playing, resumed.phase)
        assertEquals(listOf("hook", "e1", "q1", "e2", "q2", "sum", "q1"), resumed.queue)
        assertEquals(listOf("q1"), resumed.retried)
        assertEquals("run", (resumed.run as LessonRun.Started).runId)
        assertEquals("e2", resumed.currentId)
        assertFalse(resumed.enteredByContinue)
        assertTrue(resumed.then(LessonAction.Continue).enteredByContinue)
    }

    /** #2293: Previous after a reopen shows the question as the learner left it: their answer and its verdict. */
    @Test
    fun previousAfterAReopenShowsTheAnsweredQuestionAsTheLearnerLeftIt() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2"))
        val resumed = play(steps, started(saved("q1", false)))
        assertEquals("e2", resumed.currentId)

        val back = resumed.then(LessonAction.GoBack)
        assertEquals("q1" to LessonPhase.Feedback, back.currentId to back.phase)
        assertTrue(back.reviewing)
        assertEquals(LessonAnswer.Check("wrong") to stepResult(false), back.answers["q1"] to back.results["q1"])
        assertEquals(PrimaryLabel.Continue, back.screen().primary?.label)

        val forward = back.then(LessonAction.Continue)
        assertEquals("e2" to LessonPhase.Playing, forward.currentId to forward.phase)
        assertEquals(mapOf("q1" to false), forward.firstVerdicts)
    }

    @Test
    fun continueOpensAScreenAnsweredInAnEarlierSittingAsAnswered() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), checkStep("q2"), summaryStep("end"))
        val resumed = play(steps, started(saved("q2", true)))
        assertEquals("e1", resumed.currentId)

        val answered = answerCheck("q1", true).fold(resumed.then(LessonAction.Continue), LessonPlayerState::then)
        val onQ2 = answered.then(LessonAction.Continue)

        assertEquals("q2" to LessonPhase.Feedback, onQ2.currentId to onQ2.phase)
        assertTrue(onQ2.reviewing)
        assertEquals(LessonAnswer.Check("right") to resumed.round("q2"), onQ2.answers["q2"] to onQ2.round("q2"))
        assertEquals("end", onQ2.then(LessonAction.Continue).currentId)
    }

    @Test
    fun aReopenedMissComesBackAtTheEndStartedOver() {
        val resumed = play(listOf(checkStep("q1"), explanationStep("e1"), checkStep("q2")), started(saved("q1", false)))
        assertEquals(listOf("q1", "e1", "q2", "q1"), resumed.queue)

        val retry = answerCheck("q2", true).fold(resumed.then(LessonAction.Continue), LessonPlayerState::then).then(LessonAction.Continue)

        assertEquals("q1" to LessonPhase.Playing, retry.currentId to retry.phase)
        assertFalse(retry.reviewing)
        assertNull(retry.answers["q1"])
        assertNull(retry.results["q1"])
    }

    @Test
    fun iAlreadyKnowThisAfterAReopenAsksEachCheckAfreshAndAMissStartsOverWhenItComesBack() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2"))
        val quick = play(steps, started(saved("q1", false)), LessonAction.KnowThis)

        assertEquals("q1" to LessonPhase.Playing, quick.currentId to quick.phase)
        assertNull(quick.answers["q1"])
        assertNull(quick.results["q1"])

        val left = answerCheck("q1", false).fold(quick, LessonPlayerState::then).then(LessonAction.Continue)
        assertEquals("e2", left.currentId)
        assertEquals(listOf("e1", "q1", "e2", "q2", "q1"), left.queue)
        assertNull(left.results["q1"])
    }

    /** #2074: each screen the server lacks says why; Continue goes from one to the next, then its retry, then the end. */
    @Test
    fun aRecoveryTakesTheLearnerToEachMissingScreenInTurnWithItsOwnReason() {
        val steps =
            listOf(
                explanationStep("e1"),
                checkStep("q1"),
                explanationStep("e2"),
                numberedCheckStep("parts"),
                explanationStep("e3"),
                checkStep("q3"),
                summaryStep("end"),
            )
        val finished =
            play(
                steps,
                started(),
                LessonAction.SkipSteps(listOf("parts")),
                LessonAction.Continue,
                *answerCheck("q1", true),
                LessonAction.Continue,
                LessonAction.Continue,
                LessonAction.Continue,
                *answerCheck("q3", true),
                LessonAction.Continue,
                LessonAction.Continue,
            )
        assertEquals(LessonPhase.Completed, finished.phase)

        val resynced = finished.then(LessonAction.RunResynced(null, listOf(saved("q1", true)), pictures = mapOf("parts" to PICTURE)))
        assertEquals("parts" to LessonNotice.PictureReady, resynced.currentId to resynced.notice)
        assertEquals(steps.map(LessonStep::id), resynced.queue)

        val back = resynced.then(LessonAction.GoBack)
        assertEquals("e2" to null, back.currentId to back.notice)
        assertEquals(LessonNotice.PictureReady, back.then(LessonAction.Continue).notice)

        val failed = resynced.then(LessonAction.CheckStarted("parts")).then(LessonAction.CheckFailed("parts"))
        assertEquals(LessonNotice.PictureReady, failed.notice)

        val answered = answerCheck("parts", true).fold(failed, LessonPlayerState::then)
        assertNull(answered.notice)

        val missing = answered.then(LessonAction.Continue)
        assertEquals("q3" to LessonNotice.AnswerNotSaved, missing.currentId to missing.notice)

        val retry = answerCheck("q3", false).fold(missing, LessonPlayerState::then).then(LessonAction.Continue)
        assertEquals("q3" to LessonPhase.Playing, retry.currentId to retry.phase)
        assertNull(retry.notice)

        val done = answerCheck("q3", true).fold(retry, LessonPlayerState::then).then(LessonAction.Continue)
        assertEquals(LessonPhase.Completed to CompletionStatus.Saving, done.phase to done.completion?.status)
    }

    @Test
    fun aPartRightMissShowsAsAlmostAndTheScreenItComesBackOnAsAnOutline() {
        val steps = listOf(checkStep("q1"), explanationStep("e1"))
        val partRight = stepResult(isCorrect = false).copy(score = 0.5)

        val missed =
            play(
                steps,
                LessonAction.SelectAnswer("q1", LessonAnswer.Check("wrong")),
                LessonAction.CheckResolved("q1", partRight, counts = true),
            )

        assertEquals(listOf("q1", "e1", "q1"), missed.queue)
        assertEquals(listOf(TaskSegment.Almost, TaskSegment.Ahead, TaskSegment.Returns), missed.screen().segments)
    }

    @Test
    fun aRecoveryWithNoSavedAnswersStartsAtTheFirstQuestionAndKeepsTheGuess() {
        val steps = listOf(hookGuessStep("hook"), explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2"))
        val guess = revealGuess(steps.first(), "yes")!!
        val finished =
            play(
                steps,
                started(),
                LessonAction.SelectAnswer("hook", LessonAnswer.Hook("yes")),
                LessonAction.CheckResolved("hook", guess, counts = false),
                LessonAction.Continue,
                LessonAction.Continue,
                *answerCheck("q1", true),
                LessonAction.Continue,
                LessonAction.Continue,
                *answerCheck("q2", true),
                LessonAction.Continue,
            )

        val resynced = finished.then(LessonAction.RunResynced(null, emptyList()))
        assertEquals("q1" to LessonNotice.AnswerNotSaved, resynced.currentId to resynced.notice)
        assertEquals(steps.map(LessonStep::id), resynced.queue)
        assertEquals(LessonAnswer.Hook("yes") to guess, resynced.answers["hook"] to resynced.results["hook"])
        assertEquals("e1", resynced.then(LessonAction.GoBack).currentId)
    }

    @Test
    fun iAlreadyKnowThisDuringARecoveryAsksEveryCheckAndBringsItsMissesBack() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2"))
        val finished =
            play(
                steps,
                LessonAction.Continue,
                *answerCheck("q1", true),
                LessonAction.Continue,
                LessonAction.Continue,
                *answerCheck("q2", true),
                LessonAction.Continue,
            )
        val quick =
            finished
                .then(LessonAction.RunResynced(null, listOf(saved("q2", false))))
                .then(LessonAction.GoBack)
                .then(LessonAction.KnowThis)
        assertEquals("q1", quick.currentId)

        val second = answerCheck("q1", true).fold(quick, LessonPlayerState::then).then(LessonAction.Continue)
        assertEquals("q2" to LessonPhase.Playing, second.currentId to second.phase)

        val missedSecond = answerCheck("q2", false).fold(second, LessonPlayerState::then).then(LessonAction.Continue)
        val secondAgain = missedSecond.then(LessonAction.Continue)
        assertEquals("q2" to LessonPhase.Playing, secondAgain.currentId to secondAgain.phase)

        val missedFirst = answerCheck("q1", false).fold(quick, LessonPlayerState::then).then(LessonAction.Continue)
        val retry = missedFirst.then(LessonAction.Continue)
        assertEquals("q2", retry.currentId)
        val firstAgain = answerCheck("q2", true).fold(retry, LessonPlayerState::then).then(LessonAction.Continue)
        assertEquals("q1" to LessonPhase.Playing, firstAgain.currentId to firstAgain.phase)
        assertNull(firstAgain.notice)
    }

    @Test
    fun aRecoveryKeepsTheCanvasOfAScreenTheServerHasAndStartsOverTheOneItLacks() {
        val code = ActivityFixtures.step("codeRunner", id = "code")
        val answer = LessonAnswer.Activity(checkNotNull(ActivityFixtures.rightAnswer("codeRunner")))
        val finished =
            play(
                listOf(code, checkStep("q1")),
                LessonAction.SelectAnswer("code", answer),
                LessonAction.CheckResolved("code", stepResult(true), counts = true),
                LessonAction.Continue,
                *answerCheck("q1", true),
                LessonAction.Continue,
            )

        val resynced = finished.then(LessonAction.RunResynced(null, listOf(RunAnswer("code", true, ANSWERED_AT, answer, stepResult(true)))))

        assertEquals("q1", resynced.currentId)
        assertEquals(finished.round("code"), resynced.round("code"))
        assertEquals(finished.round("q1") + 1, resynced.round("q1"))
    }

    @Test
    fun heldAnswersPlaceTheLearnerWithoutBeingCarriedFromAnEarlierSitting() {
        val held =
            saved(
                "q1",
                true,
                STARTED_AT - kotlin.time.Duration.parse("1m"),
            ).let { it.copy(result = it.result.copy(attemptId = "held")) }
        val action = started().copy(heldAnswers = listOf(held))
        val resumed = play(listOf(checkStep("q1"), explanationStep("next"), checkStep("q2")), action)

        assertEquals("next", resumed.currentId)
        assertTrue((resumed.run as LessonRun.Started).carriedStepIds.isEmpty())

        val back = resumed.then(LessonAction.GoBack)
        assertEquals(LessonAnswer.Check("right") to held.result, back.answers["q1"] to back.results["q1"])

        val confirmed = back.then(LessonAction.CheckConfirmed("q1", "held", savedMistake = true))
        assertTrue(confirmed.results["q1"]?.savedMistake == true)
    }

    @Test
    fun aHeldAnswerBehindTheServersRightAnswerIsLeftOutWhateverTheDevicesClock() {
        val right = saved("q1", true, ANSWERED_AT + kotlin.time.Duration.parse("1m"))
        val held =
            saved(
                "q1",
                false,
                ANSWERED_AT + kotlin.time.Duration.parse("5m"),
            ).let { it.copy(result = it.result.copy(attemptId = "held")) }
        val action = started(saved("q1", false), right).copy(heldAnswers = listOf(held))
        val resumed = play(listOf(checkStep("q1"), explanationStep("next"), checkStep("q2")), action)

        assertEquals(LessonAnswer.Check("right") to right.result, resumed.answers["q1"] to resumed.results["q1"])
    }

    @Test
    fun waitsForADeliberateFinishOnAResumedRunWithEveryScreenAnswered() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"))
        val done = play(steps, started(saved("q1", true)))

        assertEquals(LessonPhase.Completed to CompletionStatus.Ready, done.phase to done.completion?.status)
        assertEquals(CompletionStatus.Saving, done.then(LessonAction.CompletionRetried).completion?.status)

        val answeredHere =
            play(steps, LessonAction.Continue, *answerCheck("q1", false), started(saved("q1", true)).copy(keepsScreen = true))
        assertEquals(LessonPhase.Feedback, answeredHere.phase)
        assertEquals(mapOf("q1" to true), answeredHere.firstVerdicts)
    }

    @Test
    fun aLateRunsFirstMissSurvivesCheckingAPreservedCorrectDraft() {
        val steps = listOf(checkStep("q1"), checkStep("q2"))
        val draft =
            play(
                steps,
                LessonAction.SelectAnswer("q1", LessonAnswer.Check("right")),
                started(saved("q1", false)).copy(keepsScreen = true),
            )
        assertEquals(LessonAnswer.Check("right"), draft.answers["q1"])
        assertNull(draft.results["q1"])
        val checked = draft.then(LessonAction.CheckResolved("q1", stepResult(true), counts = true))
        assertEquals(false, checked.firstVerdicts["q1"])
        assertEquals(true, checked.results["q1"]?.isCorrect)
    }

    @Test
    fun aRunLandingAfterTheLearnerActedShowsItsAnswersOnlyOnScreensTheyHaveNotTouched() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2"), checkStep("q3"))
        val action = started(saved("q1", false), saved("q2", true), saved("q3", false)).copy(keepsScreen = true)
        val acted = play(steps, LessonAction.Continue, *answerCheck("q1", true), action)

        assertEquals("q1" to LessonPhase.Feedback, acted.currentId to acted.phase)
        assertEquals(LessonAnswer.Check("right") to stepResult(true, "q1-attempt"), acted.answers["q1"] to acted.results["q1"])
        assertEquals(LessonAnswer.Check("right") to stepResult(true), acted.answers["q2"] to acted.results["q2"])
        assertEquals(mapOf("q1" to false, "q2" to true, "q3" to false), acted.firstVerdicts)
        assertEquals(steps.map(LessonStep::id) + "q3", acted.queue)
    }

    @Test
    fun goesBackToAnAnswerTheServerNeverGotInsteadOfSavingAgainAndAgain() {
        val steps = listOf(explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2"))
        val finished =
            play(
                steps,
                LessonAction.Continue,
                *answerCheck("q1", true),
                LessonAction.Continue,
                LessonAction.Continue,
                *answerCheck("q2", true),
                LessonAction.Continue,
            )
        assertEquals(LessonPhase.Completed, finished.phase)

        val resynced = finished.then(LessonAction.RunResynced(null, listOf(saved("q1", true))))
        assertEquals(LessonNotice.AnswerNotSaved, resynced.notice)
        assertEquals(LessonPhase.Playing, resynced.phase)
        assertEquals("q2", resynced.currentId)

        val complete = finished.then(LessonAction.RunResynced(null, listOf(saved("q1", true), saved("q2", true))))
        assertEquals(LessonPhase.Completed to CompletionStatus.Failed, complete.phase to complete.completion?.status)
    }

    @Test
    fun keepsAnswersStillWhileAScreenIsBeingGradedOrAfterTheEnd() {
        val checking = play(listOf(typedAnswerStep("typed")), LessonAction.CheckStarted("typed"))
        assertTrue(checking.then(LessonAction.SelectAnswer("typed", LessonAnswer.Typed("late"))).answers.isEmpty())
    }

    @Test
    fun addsTheServersSavedMistakeToAVerdictGivenOnTheDevice() {
        val confirmed =
            play(
                listOf(checkStep("quiz")),
                *answerCheck("quiz", false),
                LessonAction.CheckConfirmed("quiz", "quiz-attempt", savedMistake = true),
            )
        assertTrue(confirmed.results["quiz"]?.savedMistake == true)
    }

    @Test
    fun keepsANewerAnswersVerdictWhenTheServersWordOnAnEarlierAnswerComesLate() {
        val again = play(listOf(checkStep("quiz")), *answerCheck("quiz", true, "first"), *answerCheck("quiz", true, "second"))
        assertEquals("second", again.results["quiz"]?.attemptId)

        val late = again.then(LessonAction.CheckConfirmed("quiz", "first", savedMistake = true))
        assertEquals(again.results["quiz"], late.results["quiz"])
    }

    @Test
    fun tracksTheRunAndTheCompletionAsTheServerAnswers() {
        val hyperdrive = HyperdriveStart(emptySet(), 2)
        val done =
            play(
                listOf(explanationStep("e")),
                LessonAction.RunStarted("run-1", emptyList(), hyperdrive, STARTED_AT),
                LessonAction.Continue,
                LessonAction.CompletionFailed,
                LessonAction.CompletionRetried,
            )

        assertEquals(LessonRun.Started("run-1", hyperdrive, emptySet()), done.run)
        assertEquals(CompletionStatus.Saving, done.completion?.status)
    }

    @Test
    fun showsHyperdriveFromThreeNewRightAnswersInARow() {
        val steps = listOf(checkStep("a"), checkStep("b"), checkStep("c"), checkStep("d"))
        val state =
            play(
                steps,
                LessonAction.RunStarted("run", emptyList(), HyperdriveStart(setOf("b"), 1), STARTED_AT),
                *answerCheck("a", true),
                LessonAction.Continue,
                *answerCheck("b", true),
                LessonAction.Continue,
                *answerCheck("c", true),
            )

        assertEquals(3, state.screen().hyperdriveStreak)
        assertNull(state.hyperdriveStreak("b"))
    }

    @Test
    fun offersTheBuddyAfterTwoMissesOnOneIdeaWithTheExplanationTheyRestOn() {
        val steps = listOf(explanationStep("e", "s"), checkStep("q1", "s"), checkStep("q2", "s"))
        val state =
            play(
                steps,
                LessonAction.Continue,
                *answerCheck("q1", false),
                LessonAction.Continue,
                *answerCheck("q2", false),
            )

        assertEquals("e", state.screen().struggleOffer?.id)
        assertNull(play(steps, LessonAction.Continue, *answerCheck("q1", false)).screen().struggleOffer)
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
