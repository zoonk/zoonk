package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.api.ApiJson
import com.zoonk.api.models.OnboardingAnswerInput
import com.zoonk.api.models.OnboardingStep
import com.zoonk.api.models.OnboardingStep.BUDDY
import com.zoonk.api.models.OnboardingStep.EXAM_CHOICE
import com.zoonk.api.models.OnboardingStep.LEVEL
import com.zoonk.api.models.OnboardingStep.LISTEN
import com.zoonk.api.models.OnboardingStep.PLACEMENT
import com.zoonk.api.models.OnboardingStep.PLAN
import com.zoonk.api.models.OnboardingStep.PURPOSE
import com.zoonk.api.models.OnboardingStep.REASON
import com.zoonk.api.models.OnboardingStep.ROLE
import com.zoonk.api.models.OnboardingStep.SCHEDULE
import com.zoonk.api.models.OnboardingStep.STUDIES
import com.zoonk.api.models.OnboardingStep.TARGET
import com.zoonk.api.models.OnboardingStep.TARGET_DATE
import com.zoonk.api.models.OnboardingStep.WATCH
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** Main's `answered-step.test.ts`, case for case: the answer queue's rules are the same on every platform. */
class SetupAnswersTest {
    @Test
    fun showsTheNextQuestionAtOnceAndKeepsTheAnswerOnItsWay() {
        val answered = start(LEVEL, STUDIES, WATCH, SCHEDULE).answer(LEVEL_BASIC)

        assertEquals(STUDIES, answered.current)
        assertEquals(listOf(LEVEL), answered.history)
        assertEquals(listOf(LEVEL), answered.queue.answers.map { it.step })
        assertEquals(listOf(STUDIES, WATCH, SCHEDULE), answered.stepsAhead)
    }

    @Test
    fun sendsOneAnswerAtATimeInTheOrderTheyWereGiven() {
        val twice = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC).answer(SKIP)
        val first = twice.queue.toSend!!

        assertEquals(LEVEL, first.step)
        assertNull(twice.sending(first.id).queue.toSend)
    }

    @Test
    fun answersAScreenOnceWhenItIsPressedTwice() {
        val once = start(LEVEL, STUDIES).answer(LEVEL_BASIC)

        assertSame(once, once.answering(LEVEL_BASIC, LEVEL))
    }

    @Test
    fun neverMovesTheScreenTheLearnerIsOnWhenAnEarlierAnswerIsSaved() {
        val onWatch = start(LEVEL, STUDIES, WATCH, LISTEN).answer(LEVEL_BASIC).answer(SKIP)
        val saved = onWatch.saveNext(STUDIES, WATCH, LISTEN)

        assertEquals(onWatch.current, saved.current)
        assertEquals(listOf(STUDIES, WATCH, LISTEN), saved.steps)
    }

    @Test
    fun skipsEveryQuestionAboutTheLearnerWithSkipAll() {
        assertEquals(BUDDY, start(STUDIES, WATCH, LISTEN, BUDDY, SCHEDULE).answer(SKIP).current)
    }

    @Test
    fun asksTheRoleAWorkPurposeAddsAtTheFirstMoveAfterItsReplyListsIt() {
        val onLevel = start(PURPOSE, LEVEL, TARGET_DATE, SCHEDULE).answer(input("""{"question":"purpose","purpose":"work"}"""))
        val saved = onLevel.saveNext(LEVEL, ROLE, TARGET_DATE, SCHEDULE)

        assertEquals(ROLE, saved.answer(LEVEL_BASIC).current)
    }

    @Test
    fun keepsAGateWaitingWhileAnswersBeforeItAreOnTheirWayThenOpensWhereTheStepsSay() {
        val onPlacement = start(LEVEL, PLACEMENT, SCHEDULE).answer(input("""{"question":"level","level":"none"}"""))

        assertEquals(PLACEMENT, onPlacement.current)
        assertTrue(onPlacement.waitsForAnswers)

        val saved = onPlacement.saveNext(SCHEDULE)

        assertEquals(SCHEDULE, saved.current)
        assertFalse(saved.waitsForAnswers)
    }

    @Test
    fun keepsAnAnswerThatDecidesWhatFollowsOnItsScreenUntilItIsSaved() {
        val waiting = start(REASON, LEVEL, SCHEDULE).answer(CERTIFICATE, waits = true)

        assertEquals(REASON, waiting.current)
        assertTrue(waiting.waitingOnAnswer)
        assertSame(waiting, waiting.answering(LEVEL_BASIC, LEVEL))

        val saved = waiting.saveNext(LEVEL, SCHEDULE)

        assertEquals(LEVEL, saved.current)
        assertEquals(listOf(REASON), saved.history)
        assertFalse(saved.waitingOnAnswer)
    }

    @Test
    fun aWaitingAnswerWhoseSaveFailedIsReplacedByTheCorrection() {
        val waiting = start(REASON, LEVEL, SCHEDULE).answer(CERTIFICATE, waits = true)
        val failed = waiting.sending(waiting.queue.toSend!!.id).failed()

        assertFalse(failed.waitingOnAnswer)

        val corrected = failed.answer(TRAVEL, waits = true)

        assertEquals(REASON, corrected.current)
        assertTrue(corrected.waitingOnAnswer)
        assertEquals(listOf(TRAVEL), corrected.queue.answers.map { it.input })
        assertEquals(TRAVEL, corrected.queue.toSend?.input)
    }

    @Test
    fun letsTheLearnerGoBackFromAFailedWaitingAnswerAndAnswerThere() {
        val onChoice = start(LEVEL, EXAM_CHOICE, SCHEDULE).answer(LEVEL_BASIC)
        val waiting = onChoice.answer(DECIDE_LATER, waits = true)
        val failed = waiting.sending(waiting.queue.toSend!!.id).failed()

        val back = failed.goingBack()!!
        val corrected = back.answer(LEVEL_ADVANCED)

        assertEquals(LEVEL, back.current)
        assertNull(back.queue.waitingOn)
        assertEquals(SCHEDULE, corrected.current)
        assertEquals(listOf(EXAM_CHOICE, LEVEL), corrected.queue.answers.map { it.step })
    }

    @Test
    fun goesOnAtTheOtherGoalWhenTheAnswerMovedTheGoal() {
        val waiting = start(REASON, LEVEL, SCHEDULE).answer(CERTIFICATE, waits = true)
        val moved = waiting.saveNext(TARGET, LEVEL, SCHEDULE, goalId = "exam")

        assertEquals(TARGET, moved.current)
        assertEquals(emptyList<OnboardingStep>(), moved.history)
        assertEquals("exam", moved.goalId)
    }

    @Test
    fun aSaveThatDoesNotLandKeepsTheLearnerWhereTheyAreAndSendsNothingUntilTheyTryAgain() {
        val onStudies = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC)
        val failed = onStudies.sending(onStudies.queue.toSend!!.id).failed()

        assertEquals(STUDIES, failed.current)
        assertNull(failed.queue.toSend)
        assertEquals(1, failed.queue.failures)
        assertEquals(
            LEVEL,
            failed
                .retrying()
                .queue.toSend
                ?.step,
        )
    }

    @Test
    fun sendsAgainWhenTheLearnerAnswersTheNextQuestion() {
        val onStudies = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC)
        val failed = onStudies.sending(onStudies.queue.toSend!!.id).failed()

        assertEquals(
            LEVEL,
            failed
                .answer(SKIP)
                .queue.toSend
                ?.step,
        )
    }

    @Test
    fun aSavedAnswerEndsTheFailuresInARow() {
        val onStudies = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC)
        val failedTwice =
            onStudies
                .sending(1)
                .failed()
                .retrying()
                .sending(1)
                .failed()

        assertEquals(2, failedTwice.queue.failures)
        assertEquals(
            0,
            failedTwice
                .retrying()
                .saveNext(STUDIES, WATCH)
                .queue.failures,
        )
    }

    @Test
    fun sendsAPurposeTheLearnerWentBackToPastARefusedTime() {
        val work = input("""{"question":"purpose","purpose":"work"}""")
        val onSchedule = start(PURPOSE, SCHEDULE).answer(work, waits = true).saveNext(SCHEDULE)
        val out = onSchedule.answer(input("""{"question":"schedule","dailyMinutes":5}"""))
        val sent = out.queue.toSend!!
        val refused = out.sending(sent.id).refused(sent.id, Refusal.DayTooShort(minutes = 10, goals = 2))

        val overview = input("""{"question":"purpose","purpose":"overview"}""")
        val purposeAgain = refused.goingBack()!!.answer(overview, waits = true)

        assertEquals(PURPOSE, purposeAgain.current)
        assertEquals(overview, purposeAgain.queue.toSend?.input)
        assertEquals(SCHEDULE, purposeAgain.saveNext(SCHEDULE).current)
    }

    @Test
    fun bringsARefusedAnswersQuestionBackAndHoldsTheAnswersAfterItUntilItIsAnsweredAgain() {
        val schedule = input("""{"question":"schedule","dailyMinutes":5}""")
        val onPlan = start(SCHEDULE).answer(schedule)
        val sent = onPlan.queue.toSend!!

        val refused = onPlan.sending(sent.id).refused(sent.id, Refusal.DayTooShort(minutes = 10, goals = 2))

        assertEquals(SCHEDULE, refused.current)
        assertEquals(RefusedAnswer(sent, Refusal.DayTooShort(minutes = 10, goals = 2)), refused.queue.refused)

        val fixed = refused.answer(input("""{"question":"schedule","dailyMinutes":20}"""))

        assertEquals(PLAN, fixed.current)
        assertNull(fixed.queue.refused)
    }

    @Test
    fun aRefusedGateShowsItselfThoughAnswersAfterItWait() {
        val onBuddy = start(SCHEDULE, BUDDY, PLAN).answer(input("""{"question":"schedule","dailyMinutes":5}""")).answer(BUDDY_NONE)
        val sent = onBuddy.queue.toSend!!
        val refused = onBuddy.sending(sent.id).refused(sent.id, Refusal.DayTooShort(minutes = 10, goals = 2))

        assertEquals(SCHEDULE, refused.current)
        assertEquals(listOf(BUDDY), refused.queue.answers.map { it.step })
        assertFalse(refused.waitsForAnswers)
    }

    @Test
    fun asksARefusedQuestionAgainAfterBackAndSendsNothingAfterItUntilItIsAnswered() {
        val overview = input("""{"question":"purpose","purpose":"overview"}""")
        val onBuddy = start(PURPOSE, LEVEL, BUDDY, SCHEDULE).answer(overview).answer(LEVEL_BASIC)
        val savedPurpose = onBuddy.saveNext(LEVEL, BUDDY, SCHEDULE)
        val sent = savedPurpose.queue.toSend!!

        val refused = savedPurpose.sending(sent.id).refused(sent.id)

        assertEquals(LEVEL, refused.current)

        val purposeAgain = refused.goingBack()!!.answer(overview)

        assertEquals(LEVEL, purposeAgain.current)
        assertNull(purposeAgain.queue.toSend)

        val levelAgain = purposeAgain.answer(LEVEL_BASIC)

        assertEquals(BUDDY, levelAgain.current)
        assertEquals(LEVEL, levelAgain.queue.toSend?.step)
    }

    @Test
    fun opensTheEarlierScreenAtOnceWhileItsAnswerIsOnItsWayAndAnsweringItAgainReplacesIt() {
        val back = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC).goingBack()!!

        assertEquals(LEVEL, back.current)

        val again = back.answer(LEVEL_ADVANCED)

        assertEquals(STUDIES, again.current)
        assertEquals(listOf(LEVEL_ADVANCED), again.queue.answers.map { it.input })
    }

    @Test
    fun queuesANewAnswerBehindTheOneAlreadyOut() {
        val onStudies = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC)
        val out = onStudies.sending(onStudies.queue.toSend!!.id)
        val again = out.goingBack()!!.answer(LEVEL_ADVANCED)

        assertEquals(listOf(LEVEL_BASIC, LEVEL_ADVANCED), again.queue.answers.map { it.input })
    }

    @Test
    fun returnsToTheTimeQuestionAfterADateOpenedFromItWithoutAddingToBack() {
        val onSchedule = SetupFlow(GOAL, SCHEDULE, listOf(TARGET_DATE, LEVEL), steps = listOf(SCHEDULE))
        val answered = onSchedule.opening(TARGET_DATE).answer(input("""{"question":"targetDate","targetDate":null}"""))

        assertEquals(SCHEDULE, answered.current)
        assertEquals(listOf(TARGET_DATE, LEVEL), answered.history)
    }

    @Test
    fun startOverDropsTheAnswersNotSentYet() {
        val dropped = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC).answer(SKIP).dropped()

        assertNull(dropped.queue.toSend)
        assertEquals(3, dropped.queue.nextId)
    }

    @Test
    fun anAnswerOnItsWayKeepsWhatWasSentThroughAReclaimedProcess() {
        val queued = start(LEVEL, STUDIES, WATCH).answer(LEVEL_BASIC).answer(SKIP).let { it.sending(it.queue.toSend!!.id) }
        val json = Json.encodeToString(SetupFlow.serializer(), queued)

        assertEquals(queued, Json.decodeFromString(SetupFlow.serializer(), json))
        assertEquals(
            LEVEL,
            Json
                .decodeFromString(SetupFlow.serializer(), json)
                .unsent()
                .queue.toSend
                ?.step,
        )
    }

    private companion object {
        const val GOAL = "goal"

        val LEVEL_BASIC = input("""{"question":"level","level":"basic"}""")
        val LEVEL_ADVANCED = input("""{"question":"level","level":"advanced"}""")
        val SKIP = input("""{"question":"skipProfile","forever":false}""")
        val CERTIFICATE = input("""{"question":"reason","reason":"certificate"}""")
        val TRAVEL = input("""{"question":"reason","reason":"travel"}""")
        val DECIDE_LATER = input("""{"question":"examChoice","choices":null}""")
        val BUDDY_NONE = input("""{"question":"buddy","buddy":null}""")

        fun input(json: String): OnboardingAnswerInput = ApiJson.decodeFromString(OnboardingAnswerInput.serializer(), json)

        fun start(vararg steps: OnboardingStep) = SetupFlow(GOAL, steps.firstOrNull() ?: PLAN, steps = steps.toList())

        fun SetupFlow.answer(
            input: OnboardingAnswerInput,
            waits: Boolean = false,
        ) = answering(input, current!!, waits)

        /** Sends the oldest answer and saves it with the steps the server would list after it. */
        fun SetupFlow.saveNext(
            vararg steps: OnboardingStep,
            goalId: String = GOAL,
        ): SetupFlow {
            val next = queue.toSend ?: error("Nothing to send")
            return sending(next.id).saved(next.id, goalId, steps.toList())
        }
    }
}

/** Main's `StaleTapGuard`: a tap that moved the screen can't press the next screen's bar a moment later. */
class StaleTapGuardTest {
    @Test
    fun aSecondTapRightAfterATapMovedTheScreenCountsForNothing() {
        val guard = StaleTapGuard().apply { shown(OnboardingStep.LEVEL) }
        guard.pressed(upAt = 1_000)
        guard.shown(OnboardingStep.STUDIES)

        assertTrue(guard.ignores(downAt = 1_100))
        assertFalse(guard.ignores(downAt = 1_400))
    }

    @Test
    fun aScreenShownWithoutATapOnTheOneBeforeTakesTapsAtOnce() {
        val guard = StaleTapGuard().apply { shown(OnboardingStep.LEVEL) }
        guard.pressed(upAt = 1_000)
        guard.shown(OnboardingStep.STUDIES)
        // A keyboard or TalkBack press moves on: no touch on the bar.
        guard.shown(OnboardingStep.WATCH)

        assertFalse(guard.ignores(downAt = 1_100))
    }

    @Test
    fun aTapThatKeepsTheScreenGuardsNothing() {
        val guard = StaleTapGuard().apply { shown(OnboardingStep.REASON) }
        guard.pressed(upAt = 1_000)

        assertFalse(guard.ignores(downAt = 1_050))
    }
}
