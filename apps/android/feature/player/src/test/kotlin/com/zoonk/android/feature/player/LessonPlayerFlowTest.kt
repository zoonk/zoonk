package com.zoonk.android.feature.player

import android.Manifest
import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.pressKey
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.LoadState
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.language.reading
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.ui.components.ReservedRoomKey
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.api.ApiJson
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(AndroidJUnit4::class)
class LessonPlayerFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val session get() = harness.session
    private val closed get() = harness.closed
    private val api get() = harness.api
    private val openAgain get() = harness.openAgain
    private val viewModel get() = harness.viewModel

    private fun play(
        steps: List<LessonStep>,
        configure: FakeLessonPlayerApi.() -> Unit = {},
    ) = harness.play(steps, configure = configure)

    private fun tap(text: String) = rule.onNodeWithText(text).performClick()

    @Test
    fun aPracticedLearnerReadsTheExplanationBeforeTheCheckEvenWhenTheRunSaysQuestionFirst() {
        play(listOf(explanationStep("idea"), checkStep("quiz"))) { support = "\"questionFirst\"" }

        assertTrue(viewModel.state.value?.run is LessonRun.Started)
        assertEquals(listOf("idea", "quiz"), viewModel.state.value?.queue)
    }

    /** A lesson reopened after a plan change plays the screens read again, not the copy the app kept. */
    @Test
    fun aLessonReopenedAfterAPlanChangePlaysItsFreshScreens() {
        play(listOf(explanationStep("idea"), summaryStep("end")))
        api.load = LessonLoad.Ready(playable(listOf(explanationStep("idea"), typedAnswerStep("write"), summaryStep("end"))))
        harness.cache.invalidate(setOf(DataDomain.Goals))

        harness.viewModel = openAgain()
        rule.waitUntil { viewModel.state.value?.run is LessonRun.Started }

        assertEquals(
            listOf("idea", "write", "end"),
            viewModel.state.value
                ?.steps
                ?.keys
                ?.toList(),
        )
    }

    /** A start that fails shows at once, even while the lesson's read is slow to come back. */
    @Test
    fun aFailedStartShowsWithoutWaitingForTheLessonsRead() {
        play(listOf(explanationStep("idea"), summaryStep("end")))
        harness.cache.invalidate(setOf(DataDomain.Goals))
        api.lessonGate = CompletableDeferred()
        api.startFailures = 1

        harness.viewModel = openAgain()

        rule.waitUntil { viewModel.state.value?.run is LessonRun.Refused }
        api.lessonGate?.complete(Unit)
    }

    /** A written answer is given up from the bar, beside Check, and shows its sample answer. */
    @Test
    fun aWrittenAnswerIsGivenUpFromTheBar() {
        play(listOf(typedAnswerStep("write"), summaryStep("end")))

        tap(appString(R.string.questions_dont_know_yet))

        rule.waitUntil {
            viewModel.state.value
                ?.results
                ?.get("write") != null
        }
        assertEquals(
            "Because it maps chances.",
            viewModel.state.value
                ?.results
                ?.get("write")
                ?.correctAnswer,
        )
    }

    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun aLongSampleAnswerOpensInExplain() {
        val sample =
            "A cloud forms when moist air rises and cools. Water vapor then condenses on tiny particles in the air, " +
                "creating droplets that scatter light and become visible."
        play(listOf(typedAnswerStep("write", sample)))
        tap(appString(R.string.questions_dont_know_yet))
        rule.waitUntil {
            viewModel.state.value
                ?.results
                ?.get("write")
                ?.correctAnswer == sample
        }
        rule.onNodeWithText(appString(R.string.player_verdict_sample_answer)).assertIsDisplayed()
        val shots = System.getProperty("zoonk.shots").orEmpty()
        if (shots.isNotEmpty()) {
            writeRender(File(shots, "long-lesson-sample-bar.png"), rule.onRoot().captureRender().asAndroidBitmap())
        }
        tap(appString(R.string.verdict_explain))
        rule.onNodeWithText(sample).assertIsDisplayed()
        if (shots.isNotEmpty()) {
            writeRender(File(shots, "long-lesson-sample-explain.png"), rule.onNode(isDialog()).captureRender().asAndroidBitmap())
        }
    }

    /** Android closing the app in the background keeps a typed answer the learner hasn't checked. */
    @Test
    fun aTypedAnswerComesBackAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(typedAnswerStep("write"), summaryStep("end")), restoration = restoration)
        rule.onNode(hasSetTextAction()).performTextInput("Because the droplets are small")

        harness.viewModel = openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNode(hasSetTextAction()).assert(hasText("Because the droplets are small"))
    }

    /** A start that fails when the app comes back keeps the saved work for the start that follows. */
    @Test
    fun aTypedAnswerSurvivesAFailedStartAfterAndroidClosesTheApp() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(typedAnswerStep("write"), summaryStep("end")), restoration = restoration)
        rule.onNode(hasSetTextAction()).performTextInput("Because the droplets are small")

        api.startFailures = 1
        harness.viewModel = openAgain()
        restoration.emulateSavedInstanceStateRestore()
        tap(appString(R.string.player_action_try_again))

        rule.onNode(hasSetTextAction()).assert(hasText("Because the droplets are small"))
    }

    /** An answer whose check fails once Android has saved the screen comes back: the server never got it. */
    @Test
    fun anAnswerWhoseCheckFailsInTheBackgroundComesBackAfterAndroidClosesTheApp() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(typedAnswerStep("write"), summaryStep("end")), restoration = restoration)
        rule.onNode(hasSetTextAction()).performTextInput("Because the droplets are small")
        api.gate = CompletableDeferred()
        api.checkFailures = 1
        tap(appString(R.string.player_action_check))

        // Android saves the screen while the check is on its way, and the check fails before the app comes back.
        val saved = harness.saved
        harness.saved = SavedStateHandle(saved.keys().associateWith { saved.get<Any>(it) })
        api.gate?.complete(Unit)
        harness.viewModel = openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNode(hasSetTextAction()).assert(hasText("Because the droplets are small"))
    }

    /** An answer the server saved though its reply was lost comes back with its verdict, not an edit the learner never checked. */
    @Test
    fun aSavedAnswerComesBackOverAnUncheckedEditAfterAndroidClosesTheApp() {
        val write = "00000000-0000-4000-8000-000000000111"
        play(listOf(typedAnswerStep(write), explanationStep("idea"), checkStep("next"))) { checkFailures = 1 }
        val field = rule.onNode(hasSetTextAction())
        field.performTextInput("The saved answer")
        tap(appString(R.string.player_action_check))
        rule.waitUntil { api.checks.size == 1 && viewModel.state.value?.phase == LessonPhase.Playing }
        field.performTextReplacement("An unchecked edit")
        rule.waitForIdle()

        api.runAnswers =
            "[${runAnswerJson(write, isCorrect = true, answer = """{"kind":"typedAnswer","text":"The saved answer"}""")}]"
        val reopened = openAgain()
        rule.waitUntil(timeoutMillis = 5_000) { reopened.state.value?.run is LessonRun.Started }

        val state = checkNotNull(reopened.state.value)
        assertEquals(LessonAnswer.Typed("The saved answer") to true, state.answers[write] to state.results[write]?.isCorrect)
    }

    /** A retry the server saved comes back drawn from its answer, not from the cards the learner had sorted when Android closed the app. */
    @Test
    fun aSavedRetryComesBackOverItsHalfSortedCanvasAfterAndroidClosesTheApp() {
        val quiz = "00000000-0000-4000-8000-000000000131"
        val sort = "00000000-0000-4000-8000-000000000132"
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(checkStep(quiz), ActivityFixtures.step("categorize", id = sort), lessonMapStep()), restoration = restoration) {
            grade = { id, _ -> checkResult(isCorrect = id == quiz) }
        }
        tap("Right")
        tap(appString(R.string.player_action_check))
        tap(appString(R.string.player_action_continue))
        rule.onRoot().performKeyInput { repeat(3) { pressKey(Key.Two) } }
        tap(appString(R.string.player_action_check))
        tap(appString(R.string.player_action_continue))
        rule.onRoot().performKeyInput { pressKey(Key.One) }
        rule.onNodeWithText(appPlural(R.plurals.activities_sorting_sorted_count, 1, 1, 3)).assertExists()

        val sorted = """{"kind":"activity","answer":{"kind":"assignment","pairs":{"i1":"chemical","i2":"physical","i3":"chemical"}}}"""
        api.runAnswers =
            listOf(
                runAnswerJson(quiz, isCorrect = true),
                runAnswerJson(sort, isCorrect = false),
                runAnswerJson(sort, isCorrect = true, answer = sorted),
            ).joinToString(prefix = "[", postfix = "]")
        harness.viewModel = openAgain()
        restoration.emulateSavedInstanceStateRestore()
        rule.waitUntil { viewModel.state.value?.run is LessonRun.Started }
        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()

        val state = checkNotNull(viewModel.state.value)
        assertEquals(true, state.results[sort]?.isCorrect)
        rule.onNodeWithText("Rusting iron").assertExists()
    }

    /** The way back stays in the bar, disabled where it can't go back, so a check never moves the bar's buttons. */
    @Test
    fun theWayBackStaysInPlaceWhileItCantGoBack() {
        play(listOf(explanationStep("idea"), typedAnswerStep("write"), summaryStep("end"))) { gate = CompletableDeferred() }
        val back = rule.onNodeWithContentDescription(appString(R.string.player_previous_screen))
        back.assertIsNotEnabled()

        tap(appString(R.string.player_action_continue))
        rule.onNode(hasSetTextAction()).performTextInput("Because the droplets are small")
        back.assertIsEnabled()
        val before = back.getUnclippedBoundsInRoot()

        tap(appString(R.string.player_action_check))
        back.assertIsNotEnabled()
        assertEquals(before, back.getUnclippedBoundsInRoot())

        api.gate!!.complete(Unit)
        rule.waitUntil { viewModel.state.value?.phase == LessonPhase.Feedback }
        back.assertIsEnabled()
        assertEquals(before, back.getUnclippedBoundsInRoot())
    }

    /** A spoken screen answered by typing shows what was typed on review, even on a day the learner can talk. */
    @Test
    fun aSpokenAnswerTypedInAnEarlierSittingShowsWhatWasTyped() {
        val say = "00000000-0000-4000-8000-000000000121"
        play(listOf(spokenStep(say), explanationStep("idea"), checkStep("next"))) {
            runAnswers = "[${runAnswerJson(say, isCorrect = true, answer = """{"kind":"spokenAnswer","text":"tengo hambre"}""")}]"
        }

        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()

        rule.onNodeWithText("tengo hambre").assertExists()
    }

    /** "Try again" after a failed start shows the lesson at once, and what the learner types meanwhile stays once the run starts. */
    @Test
    fun aRetriedStartKeepsWhatTheLearnerTypedMeanwhile() {
        play(listOf(typedAnswerStep("write"), summaryStep("end"))) { startFailures = 1 }
        harness.cache.invalidate(setOf(DataDomain.Goals))
        api.lessonGate = CompletableDeferred()

        tap(appString(R.string.player_action_try_again))
        rule.onNode(hasSetTextAction()).performClick()
        rule.onNode(hasSetTextAction()).performTextInput("Mine")

        api.lessonGate?.complete(Unit)
        rule.waitUntil { viewModel.state.value?.run is LessonRun.Started }
        rule.onNode(hasSetTextAction()).assert(hasText("Mine"))
    }

    /** Android closing the app in the background keeps a pick the learner hasn't checked, ready to check. */
    @Test
    fun aPickComesBackAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(checkStep("quiz"), summaryStep("end")), restoration = restoration)
        tap("Right")

        harness.viewModel = openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled()
    }

    /** Android closing the app in the background keeps the steps of a worked example the learner has shown. */
    @Test
    fun aWorkedExamplesShownStepsComeBackAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(workedExampleStep("worked"), summaryStep("end")), restoration = restoration)
        tap(appString(R.string.player_action_next_step))
        rule.onNodeWithText("Each part is 20", substring = true).assertExists()

        harness.viewModel = openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithText("Each part is 20", substring = true).assertExists()
    }

    @Test
    fun startingFiguresStayOpenOnRecreationAndFoldAtTheNextDecision() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(chartChallengeStep("case")), restoration = restoration)
        tap(appString(R.string.player_action_start))

        val figures = rule.onNodeWithText("8 hours")
        rule.onNodeWithText(appString(R.string.player_challenge_starting_figures)).performScrollTo().performClick()
        figures.assertExists()

        rule.waitForIdle()
        restoration.emulateSavedInstanceStateRestore()

        figures.assertExists()
        rule.onNodeWithText("Scan again in finer steps from B to D").performScrollTo().performClick()
        tap(appString(R.string.player_action_confirm))

        rule.onNodeWithText("Where does the detector go?").assertExists()
        figures.assertDoesNotExist()
    }

    /** Going back to reread keeps the screen the learner left, so a sentence half built is still there when they return. */
    @Test
    fun previousKeepsAHalfBuiltSentenceForWhenTheLearnerReturns() {
        play(listOf(explanationStep("intro"), reading("read"), summaryStep("end")))
        tap(appString(R.string.player_action_continue))
        rule
            .onAllNodesWithText("gato.")
            .onFirst()
            .performClick()

        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()
        tap(appString(R.string.player_action_continue))

        rule.onNodeWithContentDescription(appString(R.string.player_language_position, 1, "gato.")).assertExists()
    }

    @Test
    fun aSavedAnswerMarksTheLessonStartedWithoutReadingItAgain() {
        play(listOf(checkStep("quiz"), summaryStep("end")))

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.onNodeWithText(appString(R.string.player_verdict_correct)).assertIsDisplayed()
        rule.waitForIdle()

        assertEquals(
            LoadState.Loaded(true),
            harness.catalog.lessonStarted[LESSON_ID]
                .state.value,
        )
        assertTrue(harness.catalogApi.reads.none { it.startsWith("started:") })
    }

    @Test
    fun anAnswerTheServerDidNotCheckLeavesTheLessonUnstarted() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { grade = { _, _ -> checkResult(isCorrect = true, checked = false) } }

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitUntil { api.checks.isNotEmpty() }
        rule.waitForIdle()

        assertEquals(
            LoadState.Idle,
            harness.catalog.lessonStarted[LESSON_ID]
                .state.value,
        )
    }

    @Test
    fun aGradedSpokenTakeMarksTheLessonStarted() {
        play(listOf(spokenStep("say"), summaryStep("end"))) {
            spokenGrade = {
                ApiJson.decodeFromString(
                    SpokenAnswerGrade.serializer(),
                    """
                    {"attemptId":"00000000-0000-4000-8000-000000000021","explanation":null,"isCorrect":true,"score":1,
                     "transcript":"Tengo hambre","words":[],"wordsToPractice":[]}
                    """.trimIndent(),
                )
            }
        }

        runBlocking { viewModel.gradeSpoken("say", VoiceRecording(ByteArray(8), 1_200)) }

        assertEquals(
            LoadState.Loaded(true),
            harness.catalog.lessonStarted[LESSON_ID]
                .state.value,
        )
    }

    @Test
    fun anAnswerThatDidNotSaveIsSentAgainUnderItsAttemptBeforeFinishing() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { checkFailures = 1 }

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.onNodeWithText(appString(R.string.player_verdict_correct)).assertIsDisplayed()
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.player_action_continue))

        rule.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
        val attempts = api.checks.map { it.second.attemptId }
        assertEquals(2, attempts.size)
        assertEquals(1, attempts.distinct().size)
        assertEquals(listOf(RUN_ID), api.completions)
    }

    @Test
    fun dismissingTheOnlyFollowUpReturnsToTheLessonEndWithAnExit() {
        val goalId = harness.chapterKey.goalId
        play(listOf(checkStep("quiz"), summaryStep("end"))) {
            completion =
                COMPLETION.replace(
                    """"studyBlock":null""",
                    """"studyBlock":null,"placementOffer":{"kind":"quick","goalId":"$goalId"}""",
                )
        }

        tap("Right")
        tap(appString(R.string.player_action_check))
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.placementtest_not_now))

        rule.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
        assertEquals(listOf(RUN_ID), api.dismissedOffers)
        rule.onNodeWithText(appString(R.string.player_next_lesson)).assertIsEnabled()
        tap(appString(R.string.player_back_to_chapter))
        assertEquals(1, closed)
    }

    @Test
    fun aFinishThatFailedTriesAgainWhenTheLessonComesBack() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { completeFailures = 1 }

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.onNodeWithText(appString(R.string.player_verdict_correct)).assertIsDisplayed()
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.player_action_continue))
        val status = {
            viewModel.state.value
                ?.completion
                ?.status
        }
        rule.waitUntil { status() == CompletionStatus.Failed }
        assertEquals(emptyList<String>(), api.completions)

        rule.runOnIdle { viewModel.retryFailedFinish() }

        rule.waitUntil { status() == CompletionStatus.Saved }
        assertEquals(listOf(RUN_ID), api.completions)
    }

    @Test
    fun aLessonFinishedAfterAnotherLearnerSignedInIsNotSavedForThem() {
        play(listOf(checkStep("quiz"), summaryStep("end")))

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.onNodeWithText(appString(R.string.player_verdict_correct)).assertIsDisplayed()
        rule.waitForIdle()
        session.session = AuthenticatedSession("bia", "token-b", "local-b")
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()

        assertEquals(emptyList<String>(), api.completions)
    }

    @Test
    fun aReopenedLessonsHeldAnswerShowsNoIndicatorWhenItsResendSucceeds() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { checkFailures = 1 }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        api.gate = CompletableDeferred()

        val reopened = openAgain()
        rule.waitUntil { api.checks.size == 2 }

        try {
            assertTrue(!reopened.hasUnsent)
        } finally {
            api.gate?.complete(Unit)
        }
        rule.waitUntil { reopened.state.value?.run is LessonRun.Started }
        assertTrue(!reopened.hasUnsent)
    }

    /** An answer the server doesn't have yet shows as the device graded it when the lesson opens again. */
    @Test
    fun aHeldAnswerShowsAnsweredWhenTheLessonOpensAgain() {
        play(listOf(checkStep("quiz"), explanationStep("idea"), checkStep("next"))) { checkFailures = 2 }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.onNodeWithText(appString(R.string.player_verdict_correct)).assertIsDisplayed()
        rule.waitForIdle()

        val reopened = openAgain()
        rule.waitUntil(timeoutMillis = 5_000) { reopened.state.value?.run is LessonRun.Started }

        val state = checkNotNull(reopened.state.value)
        assertEquals("idea", state.currentStep?.id)
        assertEquals(LessonAnswer.Check("right"), state.answers["quiz"])
        assertEquals(true, state.results["quiz"]?.isCorrect)
        assertEquals(
            api.checks
                .first()
                .second.attemptId
                .toString(),
            state.results["quiz"]?.attemptId,
        )
    }

    /** A typed answer whose reply was lost goes again as the same attempt, so the server replays its verdict. */
    @Test
    fun aTypedAnswerCheckedAgainKeepsItsAttemptUntilItChanges() {
        play(listOf(typedAnswerStep("write"), summaryStep("end"))) { checkFailures = 2 }
        val field = rule.onNode(hasSetTextAction())
        field.performTextInput("Because the droplets are small")

        repeat(2) { tries ->
            tap(appString(R.string.player_action_check))
            rule.waitUntil { api.checks.size == tries + 1 && viewModel.state.value?.phase == LessonPhase.Playing }
        }
        field.performTextInput(" and light")
        tap(appString(R.string.player_action_check))
        rule.waitUntil { viewModel.state.value?.phase == LessonPhase.Feedback }

        val attempts = api.checks.map { it.second.attemptId }
        assertEquals(listOf(attempts.first(), attempts.first()), attempts.take(2))
        assertTrue(attempts.last() != attempts.first())
    }

    @Test
    fun aRunStartsAfterAHeldAnswerEvenWhenItsResendFails() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { checkFailures = 2 }

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.onNodeWithText(appString(R.string.player_verdict_correct)).assertIsDisplayed()
        rule.waitForIdle()

        val reopened = openAgain()
        rule.waitUntil(timeoutMillis = 5_000) { reopened.state.value?.run is LessonRun.Started }

        assertTrue(reopened.state.value?.run is LessonRun.Started)
        assertTrue(reopened.hasUnsent)
        assertEquals(
            "end",
            reopened.state.value
                ?.currentStep
                ?.id,
        )
    }

    @Test
    fun continueSendsHeldAnswersBeforeTheLessonFinishes() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { checkFailures = 1 }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitUntil { api.checks.size == 1 }
        rule.waitForIdle()

        tap(appString(R.string.player_action_continue))
        rule.waitUntil { api.checks.size == 2 }

        assertEquals(api.checks.first().second, api.checks.last().second)
        assertTrue(api.completions.isEmpty())
    }

    @Test
    fun theLessonFinishesOnlyOnceAnAnswerHeldDuringAnotherResendIsSaved() {
        var firstOffline = true
        var secondOffline = false
        play(listOf(checkStep("first"), checkStep("second"), summaryStep("end"))) {
            grade = { id, _ ->
                if (id == "first" && firstOffline) throw ApiException(ApiError.Network)
                if (id == "second" && secondOffline) throw ApiException(ApiError.Network)
                checkResult(isCorrect = true)
            }
        }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()

        firstOffline = false
        secondOffline = true
        api.gate = CompletableDeferred()
        rule.runOnIdle { viewModel.resendUnsaved() }

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        api.gate?.complete(Unit)
        rule.waitForIdle()

        assertTrue("second's answer is still held", viewModel.hasUnsent)
        assertEquals("completion must wait for every held answer", emptyList<String>(), api.completions)
    }

    @Test
    fun theFinishWaitsForAnAnswerHeldAfterContinueStartedAResend() {
        var firstOffline = true
        var secondOffline = false
        play(listOf(checkStep("first"), checkStep("second"), summaryStep("end"))) {
            grade = { id, _ ->
                if (id == "first" && firstOffline) throw ApiException(ApiError.Network)
                if (id == "second" && secondOffline) throw ApiException(ApiError.Network)
                checkResult(isCorrect = true)
            }
        }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        firstOffline = false
        secondOffline = true
        api.gate = CompletableDeferred()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        api.gate?.complete(Unit)
        rule.waitForIdle()

        assertTrue(viewModel.hasUnsent)
        assertEquals(emptyList<String>(), api.completions)
    }

    @Test
    fun theFinishWaitsForAHeldAnswerWithNoResendRunning() {
        var secondOffline = false
        play(listOf(checkStep("first"), checkStep("second"), summaryStep("end"))) {
            grade = { id, _ ->
                if (id == "second" && secondOffline) throw ApiException(ApiError.Network)
                checkResult(isCorrect = true)
            }
        }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        secondOffline = true
        api.gate = CompletableDeferred()
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        api.gate?.complete(Unit)
        rule.waitForIdle()

        assertTrue(viewModel.hasUnsent)
        assertEquals(emptyList<String>(), api.completions)
    }

    @Test
    fun aLostReplyMissResentAtReopenKeepsItsRetry() {
        val quiz = "00000000-0000-4000-8000-000000000101"
        val idea = "00000000-0000-4000-8000-000000000102"
        val next = "00000000-0000-4000-8000-000000000103"
        play(listOf(checkStep(quiz), explanationStep(idea), checkStep(next))) { checkFailures = 1 }
        tap("Wrong")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()

        api.runAnswers = "[${runAnswerJson(quiz, isCorrect = false)}]"
        val reopened = openAgain()
        rule.waitUntil(timeoutMillis = 5_000) { reopened.state.value?.run is LessonRun.Started }

        rule.waitUntil { !reopened.hasUnsent }
        assertEquals(listOf(quiz, idea, next, quiz), reopened.state.value?.queue)
    }

    @Test
    fun aSavedCheckSendsOtherScreensHeldAnswers() {
        var offline = true
        play(listOf(checkStep("first"), checkStep("second"), summaryStep("end"))) {
            grade = { id, _ ->
                if (id == "first" && offline) throw ApiException(ApiError.Network)
                checkResult(isCorrect = true)
            }
        }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        val attempts = api.checks.count { it.first == "first" }
        offline = false

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitUntil { api.checks.count { it.first == "first" } > attempts }

        assertEquals(
            1,
            api.checks
                .filter { it.first == "first" }
                .map { it.second.attemptId }
                .distinct()
                .size,
        )
    }

    @Test
    fun aServerGradedCheckSendsOtherScreensHeldAnswers() {
        var offline = true
        play(listOf(checkStep("first"), typedAnswerStep("write"), summaryStep("end"))) {
            grade = { id, _ ->
                if (id == "first" && offline) throw ApiException(ApiError.Network)
                checkResult(isCorrect = true)
            }
        }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        val attempts = api.checks.count { it.first == "first" }
        offline = false

        rule.onNode(hasSetTextAction()).performTextInput("Because the droplets are small")
        tap(appString(R.string.player_action_check))
        rule.waitUntil { api.checks.count { it.first == "first" } > attempts }

        assertEquals(
            1,
            api.checks
                .filter { it.first == "first" }
                .map { it.second.attemptId }
                .distinct()
                .size,
        )
    }

    @Test
    fun foregroundTriggersMergeAndSendHeldScreensInParallel() {
        play(listOf(checkStep("first"), checkStep("second"), summaryStep("end"))) {
            grade = { _, _ -> throw ApiException(ApiError.Network) }
        }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        tap(appString(R.string.player_action_continue))
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        val sent = api.checks.size
        api.gate = CompletableDeferred()
        api.grade = { _, _ -> checkResult(isCorrect = true) }

        rule.runOnIdle { repeat(3) { viewModel.resendUnsaved() } }
        rule.waitUntil { api.checks.size == sent + 2 }
        assertEquals(
            setOf("first", "second"),
            api.checks
                .drop(sent)
                .map { it.first }
                .toSet(),
        )
        api.gate?.complete(Unit)
        rule.waitForIdle()

        assertEquals(sent + 2, api.checks.size)
        assertTrue(!viewModel.hasUnsent)
    }

    @Test
    fun aMissIsSentBeforeItsRetryAndItsFailureHoldsThatRetry() {
        var offline = true
        play(listOf(checkStep("quiz"), summaryStep("end"))) {
            grade = { _, _ ->
                if (offline) throw ApiException(ApiError.Network)
                checkResult(isCorrect = true)
            }
        }
        tap("Wrong")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        val miss = api.checks.first().second
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.player_action_continue))
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()

        assertEquals(listOf(miss.attemptId), api.checks.map { it.second.attemptId }.distinct())
        offline = false
        rule.runOnIdle { viewModel.resendUnsaved() }
        rule.waitUntil { !viewModel.hasUnsent }

        assertEquals(miss, api.checks[api.checks.lastIndex - 1].second)
        assertTrue(
            miss.attemptId !=
                api.checks
                    .last()
                    .second.attemptId,
        )
    }

    @Test
    fun anotherLearnersHeldAnswersAreNeitherPlacedNorSent() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { checkFailures = 1 }
        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.waitForIdle()
        session.session = AuthenticatedSession("bia", "token-b", "local-b")

        val reopened = openAgain()
        rule.waitUntil { reopened.state.value?.run is LessonRun.Started }

        assertEquals(
            "quiz",
            reopened.state.value
                ?.currentStep
                ?.id,
        )
        assertEquals(1, api.checks.size)
        assertTrue(!reopened.hasUnsent)
    }

    @Test
    fun theChapterPageShowsTheChapterTheLessonsEndRead() {
        play(listOf(checkStep("quiz")))

        tap("Right")
        tap(appString(R.string.player_action_check))
        tap(appString(R.string.player_action_continue))
        rule.onNodeWithText(appString(R.string.player_next_lesson)).assertIsDisplayed()
        assertEquals(1, harness.chapterApi.reads)
        runBlocking { harness.chapters.chapter[harness.chapterKey].load() }

        assertEquals(1, harness.chapterApi.reads)
    }

    @Test
    fun aWriteThatCancelsTheChaptersReadStillLeadsToTheNextLesson() {
        val gate = CompletableDeferred<Unit>()
        harness.chapterApi.gate = gate
        play(listOf(checkStep("quiz")))

        tap("Right")
        tap(appString(R.string.player_action_check))
        tap(appString(R.string.player_action_continue))
        rule.waitUntil { harness.chapterApi.reads == 1 }
        rule.runOnIdle { harness.cache.invalidate(setOf(DataDomain.UserSubscription)) }
        gate.complete(Unit)

        rule.onNodeWithText(appString(R.string.player_next_lesson)).assertIsDisplayed()
    }

    @Test
    fun theLessonsEndWaitsForWhereItLeadsBeforeItsButtonWorks() {
        val gate = CompletableDeferred<Unit>()
        harness.chapterApi.gate = gate
        play(listOf(checkStep("quiz")))

        tap("Right")
        tap(appString(R.string.player_action_check))
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.player_action_continue)).assertIsNotEnabled()

        gate.complete(Unit)
        rule.onNodeWithText(appString(R.string.player_next_lesson)).assertIsDisplayed()
    }

    @Test
    fun aScreenTheAppCantDrawIsPassedWithContinueAndNamedAtCompletion() {
        play(listOf(explanationStep("idea"), activityStep(BLANK_ID, INTERACTION_ACTIVITY_CHECK), summaryStep("end")))

        tap(appString(R.string.player_action_continue))
        rule.onNodeWithText(appString(R.string.player_unsupported_title)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.player_update_app)).assertIsDisplayed()
        tap(appString(R.string.player_action_continue))
        rule.onNodeWithText("One idea.").assertIsDisplayed()
        tap(appString(R.string.player_action_continue))
        rule.waitUntil { api.completions.isNotEmpty() }

        assertEquals(listOf(listOf(BLANK_ID)), api.unplayableSent)
    }

    @Test
    fun aScreenTheLessonCanDoWithoutIsLeftOut() {
        play(listOf(explanationStep("idea"), activityStep(BLANK_ID, INTERACTION_ACTIVITY_CHECK), summaryStep("end"))) {
            optionalStepIds =
                """["$BLANK_ID"]"""
        }

        tap(appString(R.string.player_action_continue))
        rule.onNodeWithText("One idea.").assertIsDisplayed()
    }

    @Test
    fun anAnswerTheAppNeverSentGoesOutWhenTheLessonOpensAgain() {
        play(listOf(checkStep("quiz"), summaryStep("end"))) { checkFailures = 1 }

        tap("Right")
        tap(appString(R.string.player_action_check))
        rule.onNodeWithText(appString(R.string.player_verdict_correct)).assertIsDisplayed()
        rule.waitForIdle()

        val _ = openAgain()
        rule.waitUntil { api.checks.size == 2 }

        assertEquals(
            1,
            api.checks
                .map { it.second.attemptId }
                .distinct()
                .size,
        )
    }

    @Test
    fun leavingWithAnUncheckedWrittenAnswerAsksFirst() {
        play(listOf(typedAnswerStep("why")))

        rule.onNode(hasSetTextAction()).performTextInput("Because")
        rule.waitForIdle()
        rule.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }

        rule.onNodeWithText(appString(R.string.player_leave_title)).assertIsDisplayed()
        tap(appString(R.string.player_keep_writing))
        assertEquals(0, closed)
    }

    /** Enter presses what the bar shows as its main action: on a speaking screen not yet answered, Record. */
    @Test
    fun enterRecordsOnASpeakingScreen() {
        play(listOf(spokenStep("say"), summaryStep("end")))
        shadowOf(rule.activity.application).grantPermissions(Manifest.permission.RECORD_AUDIO)

        rule.onRoot().performKeyInput { pressKey(Key.Enter) }

        rule.waitUntilExactlyOneExists(hasText(appString(R.string.audio_record_stop)))
    }

    /**
     * The screen's number keys sort the card in hand without focus in the canvas, a held key sorts one card, and two presses
     * in one frame sort two cards.
     */
    @Test
    fun numberKeysSortEachCardInTurn() {
        play(listOf(ActivityFixtures.step("categorize")))

        rule.onRoot().performKeyInput {
            pressKey(Key.Two, pressDurationMillis = 1_000)
            pressKey(Key.One)
        }

        rule.onNodeWithText(appPlural(R.plurals.activities_sorting_sorted_count, 2, 2, 3)).assertExists()
        rule.onNodeWithText("Burning wood").assertExists()
    }

    @Test
    fun aCheckedSortingMissNamesTheGroupTheCardBelongsIn() {
        play(listOf(ActivityFixtures.step("categorize"))) {
            grade = { _, _ -> checkResult(isCorrect = false, expected = ActivityFixtures.expected("categorize")) }
        }
        rule.onRoot().performKeyInput { repeat(3) { pressKey(Key.One) } }
        tap(appString(R.string.player_action_check))

        rule.onNodeWithText(appPlural(R.plurals.activities_sorting_right_count, 2, 2, 3)).assertExists()
        rule
            .onNodeWithContentDescription(
                appString(R.string.activities_sorting_checked_group, "Melting ice", "Same substance"),
            ).assertExists()
        rule
            .onNode(
                hasText("Same substance") and
                    hasAnyAncestor(
                        hasContentDescription(appString(R.string.activities_sorting_checked_group, "Melting ice", "Same substance")),
                    ) and
                    !hasAnyAncestor(SemanticsMatcher.keyIsDefined(ReservedRoomKey)),
                useUnmergedTree = true,
            ).performScrollTo()
            .assertIsDisplayed()
    }
}

private const val BLANK_ID = "00000000-0000-4000-8000-0000000000ee"
