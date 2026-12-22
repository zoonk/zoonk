package com.zoonk.android.feature.onboarding.setup

import com.zoonk.api.ApiJson
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingStep
import com.zoonk.api.models.PathOnboardingStep.BUDDY
import com.zoonk.api.models.PathOnboardingStep.CONDITIONS
import com.zoonk.api.models.PathOnboardingStep.CONTENT_COUNTRY
import com.zoonk.api.models.PathOnboardingStep.EXAM_CHOICE
import com.zoonk.api.models.PathOnboardingStep.LEVEL
import com.zoonk.api.models.PathOnboardingStep.LISTEN
import com.zoonk.api.models.PathOnboardingStep.PLACEMENT
import com.zoonk.api.models.PathOnboardingStep.PLAN
import com.zoonk.api.models.PathOnboardingStep.REASON
import com.zoonk.api.models.PathOnboardingStep.STUDIES
import com.zoonk.api.models.PathOnboardingStep.TARGET
import com.zoonk.api.models.PathOnboardingStep.TARGET_DATE
import com.zoonk.api.models.PathOnboardingStep.TOOLS
import com.zoonk.api.models.PathOnboardingStep.WATCH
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
    fun aRequiredChoiceFoundDuringTheWaitComesBeforeTheLesson() {
        val steps = listOf(EXAM_CHOICE, PLAN)
        val asked = start(PLAN).read(steps, listOf(EXAM_CHOICE))
        assertEquals(EXAM_CHOICE, asked.current)
        assertTrue(asked.history.isEmpty())
        assertEquals(LEVEL, start(LEVEL, PLAN).read(steps, listOf(EXAM_CHOICE)).current)
    }

    @Test
    fun showsTheNextQuestionAtOnceAndKeepsTheAnswerOnItsWay() {
        val answered = start(LEVEL, STUDIES, WATCH, TOOLS).answer(LEVEL_BASIC)

        assertEquals(STUDIES, answered.current)
        assertEquals(listOf(LEVEL), answered.history)
        assertEquals(listOf(LEVEL), answered.queue.answers.map { it.step })
        assertEquals(listOf(STUDIES, WATCH, TOOLS), answered.stepsAhead)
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
        assertEquals(BUDDY, start(STUDIES, WATCH, LISTEN, BUDDY, TOOLS).answer(SKIP).current)
    }

    @Test
    fun asksTheQuestionAnAnswerAddsAtTheFirstMoveAfterItsReplyListsIt() {
        val onLevel = start(REASON, LEVEL, TARGET_DATE, TOOLS).answer(input("""{"question":"reason","reason":"certificate"}"""))
        val saved = onLevel.saveNext(LEVEL, TARGET, TARGET_DATE, TOOLS)

        assertEquals(TARGET, saved.answer(LEVEL_BASIC).current)
    }

    @Test
    fun keepsAGateWaitingWhileAnswersBeforeItAreOnTheirWayThenOpensWhereTheStepsSay() {
        val onPlacement = start(LEVEL, PLACEMENT, TOOLS).answer(input("""{"question":"level","level":"none"}"""))

        assertEquals(PLACEMENT, onPlacement.current)
        assertTrue(onPlacement.waitsForAnswers)

        val saved = onPlacement.saveNext(TOOLS)

        assertEquals(TOOLS, saved.current)
        assertFalse(saved.waitsForAnswers)
    }

    @Test
    fun keepsAnAnswerThatDecidesWhatFollowsOnItsScreenUntilItIsSaved() {
        val waiting = start(REASON, LEVEL, TOOLS).answer(CERTIFICATE, waits = true)

        assertEquals(REASON, waiting.current)
        assertTrue(waiting.waitingOnAnswer)
        assertSame(waiting, waiting.answering(LEVEL_BASIC, LEVEL))

        val saved = waiting.saveNext(LEVEL, TOOLS)

        assertEquals(LEVEL, saved.current)
        assertEquals(listOf(REASON), saved.history)
        assertFalse(saved.waitingOnAnswer)
    }

    @Test
    fun aWaitingAnswerWhoseSaveFailedIsReplacedByTheCorrection() {
        val waiting = start(REASON, LEVEL, TOOLS).answer(CERTIFICATE, waits = true)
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
        val onChoice = start(LEVEL, EXAM_CHOICE, TOOLS).answer(LEVEL_BASIC)
        val waiting = onChoice.answer(DECIDE_LATER, waits = true)
        val failed = waiting.sending(waiting.queue.toSend!!.id).failed()

        val back = failed.goingBack()!!
        val corrected = back.answer(LEVEL_ADVANCED)

        assertEquals(LEVEL, back.current)
        assertNull(back.queue.waitingOn)
        assertEquals(TOOLS, corrected.current)
        assertEquals(listOf(EXAM_CHOICE, LEVEL), corrected.queue.answers.map { it.step })
    }

    @Test
    fun goesOnAtTheOtherGoalWhenTheAnswerMovedTheGoal() {
        val waiting = start(REASON, LEVEL, TOOLS).answer(CERTIFICATE, waits = true)
        val moved = waiting.saveNext(TARGET, LEVEL, TOOLS, goalId = "exam")

        assertEquals(TARGET, moved.current)
        assertEquals(emptyList<PathOnboardingStep>(), moved.history)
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
    fun sendsAReasonTheLearnerWentBackToPastARefusedToolAnswer() {
        val work = input("""{"question":"reason","reason":"work"}""")
        val onSchedule = start(REASON, TOOLS).answer(work, waits = true).saveNext(TOOLS)
        val out = onSchedule.answer(input("""{"question":"tools","answer":null}"""))
        val sent = out.queue.toSend!!
        val refused = out.sending(sent.id).refused(sent.id)

        val travel = input("""{"question":"reason","reason":"travel"}""")
        val reasonAgain = refused.goingBack()!!.answer(travel, waits = true)

        assertEquals(REASON, reasonAgain.current)
        assertEquals(travel, reasonAgain.queue.toSend?.input)
        assertEquals(TOOLS, reasonAgain.saveNext(TOOLS).current)
    }

    @Test
    fun bringsARefusedAnswersQuestionBackAndHoldsTheAnswersAfterItUntilItIsAnsweredAgain() {
        val schedule = input("""{"question":"tools","answer":null}""")
        val onPlan = start(TOOLS).answer(schedule)
        val sent = onPlan.queue.toSend!!

        val refused = onPlan.sending(sent.id).refused(sent.id)

        assertEquals(TOOLS, refused.current)
        assertEquals(RefusedAnswer(sent), refused.queue.refused)

        val fixed = refused.answer(input("""{"question":"tools","answer":{"choice":"none","names":["Python"]}}"""))

        assertEquals(PLAN, fixed.current)
        assertNull(fixed.queue.refused)
    }

    @Test
    fun aRefusedGateShowsItselfThoughAnswersAfterItWait() {
        val onBuddy = start(TOOLS, BUDDY, PLAN).answer(input("""{"question":"tools","answer":null}""")).answer(BUDDY_NONE)
        val sent = onBuddy.queue.toSend!!
        val refused = onBuddy.sending(sent.id).refused(sent.id)

        assertEquals(TOOLS, refused.current)
        assertEquals(listOf(BUDDY), refused.queue.answers.map { it.step })
        assertFalse(refused.waitsForAnswers)
    }

    @Test
    fun asksARefusedQuestionAgainAfterBackAndSendsNothingAfterItUntilItIsAnswered() {
        val travel = input("""{"question":"reason","reason":"travel"}""")
        val onBuddy = start(REASON, LEVEL, BUDDY, TOOLS).answer(travel).answer(LEVEL_BASIC)
        val savedReason = onBuddy.saveNext(LEVEL, BUDDY, TOOLS)
        val sent = savedReason.queue.toSend!!

        val refused = savedReason.sending(sent.id).refused(sent.id)

        assertEquals(LEVEL, refused.current)

        val reasonAgain = refused.goingBack()!!.answer(travel)

        assertEquals(LEVEL, reasonAgain.current)
        assertNull(reasonAgain.queue.toSend)

        val levelAgain = reasonAgain.answer(LEVEL_BASIC)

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

    @Test
    fun keepsTheLatestAnswerForBackButNoAnswerAboutTheLearnerOnceSaved() {
        val saved =
            start(LEVEL, CONDITIONS, STUDIES, BUDDY)
                .answer(LEVEL_BASIC)
                .answer(CONDITIONS_NOTE)
                .answer(SKIP)
                .saveNext(CONDITIONS, STUDIES, BUDDY)
                .saveNext(STUDIES, BUDDY)
                .saveNext(BUDDY)

        assertEquals(listOf(LEVEL_BASIC), saved.queue.given.map { it.input })
        assertFalse("Private note" in Json.encodeToString(SetupFlow.serializer(), saved))
    }

    /** Main's `setup-progress.test.ts`. */
    @Test
    fun theBarHasAsManyPartsAsTheCardAndTheIntroSaid() {
        val asked = start(LEVEL, STUDIES, WATCH, TOOLS, PLACEMENT, PLAN)
        val aboutYou = asked.answer(LEVEL_BASIC)
        val again = asked.copy(history = listOf(CONTENT_COUNTRY), before = listOf(CONTENT_COUNTRY))

        assertNull(setupProgress(asked, PathGoal.Kind.LEARN, required = emptySet()))
        assertNull(setupProgress(again, PathGoal.Kind.EXAM, required = emptySet()))
        assertNull(setupProgress(again.copy(before = emptyList()), PathGoal.Kind.EXAM, required = setOf(CONTENT_COUNTRY.value)))
        assertEquals(SetupProgress(0, 2), setupProgress(asked, PathGoal.Kind.LANGUAGE, required = emptySet()))
        assertEquals(SetupProgress(0, 3), setupProgress(aboutYou, PathGoal.Kind.LEARN, required = emptySet()))
    }

    private companion object {
        const val GOAL = "goal"

        val LEVEL_BASIC = input("""{"question":"level","level":"basic"}""")
        val LEVEL_ADVANCED = input("""{"question":"level","level":"advanced"}""")
        val SKIP = input("""{"question":"skipProfile","forever":false}""")
        val CONDITIONS_NOTE =
            input(
                """{"question":"conditions","answer":{"declined":false,"consented":true,""" +
                    """"conditions":[{"condition":"other","note":"Private note"}]}}""",
            )
        val CERTIFICATE = input("""{"question":"reason","reason":"certificate"}""")
        val TRAVEL = input("""{"question":"reason","reason":"travel"}""")
        val DECIDE_LATER = input("""{"question":"examChoice","choices":null}""")
        val BUDDY_NONE = input("""{"question":"buddy","buddy":null}""")

        fun input(json: String): PathOnboardingAnswerInput = ApiJson.decodeFromString(PathOnboardingAnswerInput.serializer(), json)

        fun start(vararg steps: PathOnboardingStep) = SetupFlow(GOAL, steps.firstOrNull() ?: PLAN, steps = steps.toList())

        fun SetupFlow.answer(
            input: PathOnboardingAnswerInput,
            waits: Boolean = false,
        ) = answering(input, current!!, waits)

        /** Sends the oldest answer and saves it with the steps the server would list after it. */
        fun SetupFlow.saveNext(
            vararg steps: PathOnboardingStep,
            goalId: String = GOAL,
        ): SetupFlow {
            val next = queue.toSend ?: error("Nothing to send")
            return sending(next.id).saved(next.id, goalId, steps.toList())
        }
    }
}
