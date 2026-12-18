package com.zoonk.android.feature.player

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonNotice
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.engine.challengeProgress
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.engine.spokenMode
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiJson
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

@org.junit.runner.RunWith(androidx.test.ext.junit.runners.AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class LessonStartTest {
    @get:Rule val folder = TemporaryFolder()
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
    private var lesson = playable(listOf(explanationStep("first")))
    private val api = FakeLessonPlayerApi(LessonLoad.Ready(lesson))

    @Before fun main() = Dispatchers.setMain(dispatcher)

    @After fun reset() = Dispatchers.resetMain()

    private suspend fun TestScope.player(
        tapped: Boolean,
        startsForGoalId: String? = null,
        firstAnswer: String? = null,
        saved: SavedStateHandle = SavedStateHandle(),
        draftStore: DraftStore? = null,
        openStop: (suspend () -> MutationResult<StopStart>)? = null,
        runStarting: (lessonId: String) -> (saved: Boolean) -> Boolean = { { it } },
    ): LessonPlayerViewModel {
        val cache = AppCache(session, backgroundScope)
        val drafts = draftStore ?: DraftStore(folder.newFolder(), backgroundScope, dispatcher)
        drafts.follow { DraftsChange("ana") }
        return LessonPlayerViewModel(
            lessonId = LESSON_ID,
            studySessionId = null,
            firstAnswer = firstAnswer,
            startsForGoalId = startsForGoalId,
            tapped = tapped,
            openStop = openStop,
            store = LessonPlayerStore(api, cache),
            cache = cache,
            sessions = session,
            choices = TodayChoices(drafts),
            drafts = drafts,
            saved = saved,
            runStarting = runStarting,
        )
    }

    @Test fun reopenedLessonKeepsTheRevealedGuessAndTheWorkedExampleStageAcrossBack() =
        runTest(dispatcher) {
            lesson = playable(listOf(hookGuessStep(FIRST), workedExampleStep(ONE), checkStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            api.startGate = CompletableDeferred()
            val first = player(tapped = true)
            first.open(lesson)
            first.select(LessonAnswer.Hook("yes"))
            first.check()
            first.dispatch(LessonAction.Continue)
            first.dispatch(LessonAction.Continue)
            first.dispatch(LessonAction.GoBack)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            runCurrent()

            val place = api.places.single().place
            lesson = lesson.copy(place = place)
            val reopened = player(tapped = true)
            reopened.open(lesson)
            val opening = reopened.state.value!!
            assertEquals(ONE, opening.currentStep?.id)
            api.runPlace = place
            advanceUntilIdle()
            assertEquals(2, reopened.state.value!!.revealed[ONE])
            reopened.dispatch(LessonAction.GoBack)
            val state = reopened.state.value!!
            assertEquals(LessonAnswer.Hook("yes"), state.answers[FIRST])
            assertEquals("No", state.results[FIRST]?.correctAnswer)
            assertTrue(state.firstVerdicts.isEmpty())
            runCurrent()
            assertEquals(1, api.places.size)
        }

    @Test fun aSampleSurvivesAnOfflineExitWithoutBecomingAnAttempt() =
        runTest(dispatcher) {
            lesson = playable(listOf(typedAnswerStep(ONE), summaryStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            val first = player(tapped = true, draftStore = drafts)
            first.open(lesson)
            advanceUntilIdle()
            val previous = CompletableDeferred<Unit>()
            api.placeResponse = { if (it.place.stepId.toString() == ONE) previous.await() else throw ApiException(ApiError.Network) }
            first.dispatch(LessonAction.DontKnow(ONE))
            first.dispatch(LessonAction.Continue)
            runCurrent()
            previous.complete(Unit)
            runCurrent()
            val original = api.places.last()
            api.placeResponse = { api.runPlace = it.place }

            val reopened = player(tapped = true, draftStore = drafts)
            reopened.open(lesson)
            advanceUntilIdle()
            assertEquals(original, api.places.last())
            val state = reopened.state.value!!
            assertEquals(LAST, state.currentStep?.id)
            assertEquals("Because it maps chances.", state.results[ONE]?.correctAnswer)
            assertTrue(state.firstVerdicts.isEmpty())
            reopened.dispatch(LessonAction.Continue)
            advanceUntilIdle()
            assertEquals(listOf(listOf(ONE)), api.skippedWriting)
            assertTrue(api.checks.isEmpty())
        }

    @Test fun reconnectSendsTheOriginalRunOnlyForTheLearnerWhoLeftIt() =
        runTest(dispatcher) {
            lesson = playable(listOf(hookGuessStep(ONE), checkStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            val vm = player(tapped = true, draftStore = drafts)
            vm.open(lesson)
            advanceUntilIdle()
            api.placeResponse = { throw ApiException(ApiError.Network) }
            vm.dispatch(LessonAction.DontKnow(ONE))
            runCurrent()
            val held = api.places.single()
            assertEquals(
                null,
                held.place.guesses
                    .single()
                    .optionId,
            )

            val network = MutableSharedFlow<Unit>()
            val saves = LessonPlaceSaves(api, AppCache(session, backgroundScope))
            saves.reconnect(drafts, network)
            runCurrent()
            val owner = session.current
            session.session = AuthenticatedSession("bia", "another", "another")
            drafts.follow { DraftsChange("bia") }
            api.placeResponse = {}
            network.emit(Unit)
            runCurrent()
            assertEquals(1, api.places.size)

            session.session = owner
            drafts.follow { DraftsChange("ana") }
            repeat(2) {
                network.emit(Unit)
                runCurrent()
            }
            assertEquals(listOf(held, held), api.places)
        }

    @Test fun onlyConfirmedChallengeChoicesComeBackUntilTheRunOwnsTheEnding() =
        runTest(dispatcher) {
            lesson = playable(listOf(chartChallengeStep(ONE)))
            api.load = LessonLoad.Ready(lesson)
            val first = player(tapped = true)
            first.open(lesson)
            advanceUntilIdle()
            first.dispatch(LessonAction.Continue)
            val confirmed = LessonAnswer.Challenge(listOf("fine-scan"))
            first.select(confirmed)
            first.dispatch(LessonAction.Continue)
            first.dispatch(LessonAction.Continue)
            first.select(LessonAnswer.Challenge(listOf("fine-scan", "park-peak")))
            runCurrent()

            val paths =
                api.places.map {
                    it.place.challenges
                        .single()
                        .choiceIds
                }
            assertEquals(listOf(emptyList(), confirmed.choiceIds), paths)
            api.runPlace = api.places.last().place
            val second = player(tapped = true)
            second.open(lesson)
            advanceUntilIdle()
            val resumed = second.state.value!!
            assertEquals(confirmed, resumed.answers[ONE])
            assertEquals(2, resumed.revealed[ONE])
            assertTrue(resumed.results.isEmpty())
            assertEquals("fine-scan", resumed.challengeProgress?.result?.id)
            assertTrue(resumed.reviewing)

            val answer = """{"kind":"challenge","choiceIds":["park-a","park-c-anyway"]}"""
            api.runAnswers = "[${runAnswerJson(ONE, false, answer)}]"
            val third = player(tapped = true)
            third.open(lesson)
            advanceUntilIdle()
            val ending = third.state.value!!
            assertEquals(LessonPhase.Feedback, ending.phase)
            assertEquals("missed-peak", ending.challengeProgress?.ending?.id)
            third.dispatch(LessonAction.GoBack)
            val reviewed = third.state.value!!
            assertEquals("park-c-anyway", reviewed.challengeProgress?.result?.id)
            assertFalse(reviewed.screen().primary!!.isCheck)
            third.dispatch(LessonAction.Continue)
            assertEquals(ending.challengeProgress, third.state.value!!.challengeProgress)

            api.runAnswers = api.runAnswers.replace("park-a", "removed")
            val changed = player(tapped = true)
            changed.open(lesson)
            advanceUntilIdle()
            val intro = changed.state.value!!
            assertEquals(0, intro.challengeProgress?.screen)
            assertTrue(intro.results.isEmpty())
            assertTrue(intro.firstVerdicts.isEmpty())
        }

    @Test fun aResultRestoredAfterProcessDeathDoesNotCelebrateAgainOrShowAReplacedPath() =
        runTest(dispatcher) {
            lesson = playable(listOf(chartChallengeStep(ONE)))
            api.load = LessonLoad.Ready(lesson)
            val work = SavedStateHandle()
            val first = player(tapped = true, saved = work)
            first.open(lesson)
            advanceUntilIdle()
            first.dispatch(LessonAction.Continue)
            first.select(LessonAnswer.Challenge(listOf("fine-scan")))
            first.dispatch(LessonAction.Continue)
            val restored = player(tapped = true, saved = work)
            restored.open(lesson)
            advanceUntilIdle()
            val result = restored.state.value!!
            assertEquals("fine-scan", result.challengeProgress?.result?.id)
            assertTrue(result.reviewing)

            lesson = playable(listOf(challengeStep(ONE)))
            api.load = LessonLoad.Ready(lesson)
            val replaced = player(tapped = true, saved = work)
            replaced.open(lesson)
            advanceUntilIdle()
            val intro = replaced.state.value!!
            assertEquals(0, intro.challengeProgress?.screen)
            assertFalse(ONE in intro.answers)
        }

    @Test fun aFailedChallengeCheckRetriesTheWholePathBeforeShowingTheEnding() =
        runTest(dispatcher) {
            lesson = playable(listOf(challengeStep(ONE)))
            api.load = LessonLoad.Ready(lesson)
            api.checkFailures = 1
            val player = player(tapped = true)
            player.open(lesson)
            advanceUntilIdle()
            player.dispatch(LessonAction.Continue)
            player.select(LessonAnswer.Challenge(listOf("ask")))
            player.dispatch(LessonAction.Continue)
            assertTrue(
                player.state.value!!
                    .screen()
                    .primary!!
                    .isCheck,
            )
            player.check()
            advanceUntilIdle()
            val failed = player.state.value!!
            assertTrue(failed.checkFailed)
            assertEquals("ask", failed.challengeProgress?.result?.id)
            player.check()
            advanceUntilIdle()
            val ending = player.state.value!!
            assertEquals("end", ending.challengeProgress?.ending?.id)
            player.dispatch(LessonAction.Continue)
            assertEquals(LessonPhase.Completed, player.state.value!!.phase)
            assertEquals(2, api.checks.size)
            val attempts = api.checks.map { it.second.attemptId }
            assertEquals(attempts.first(), attempts.last())
        }

    @Test fun anAnsweredCheckOpensAtTheFollowingReadingWithTheVerdictOneScreenBack() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE), explanationStep(FIRST), checkStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.runPlace =
                ApiJson.decodeFromString(
                    """{"stepId":"$ONE","atMap":false,"challenges":[],"examples":[],"guesses":[],"samples":[],"missing":[]}""",
                )
            val vm = player(tapped = true)
            vm.open(lesson)
            advanceUntilIdle()
            assertEquals(
                FIRST,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            vm.dispatch(LessonAction.GoBack)
            assertEquals(
                ONE,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(
                true,
                vm.state.value
                    ?.results
                    ?.get(ONE)
                    ?.isCorrect,
            )
        }

    @Test fun aReopenedRecoveryStopsForTheMissingPictureBeforeTheMapAndKeepsTheSavedVerdict() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE), explanationStep(FIRST), checkStep(TWO), lessonMapStep()))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.runPlace =
                ApiJson.decodeFromString(
                    """{"stepId":"$TWO","atMap":true,"challenges":[],"examples":[],"guesses":[],"samples":[],
                   "missing":[{"stepId":"$ONE","pictureReady":false},{"stepId":"$TWO","pictureReady":true}]}""",
                )
            val vm = player(tapped = true)
            vm.open(lesson)
            advanceUntilIdle()
            val state = vm.state.value!!
            assertEquals(TWO, state.currentStep?.id)
            assertEquals(LessonNotice.PictureReady, state.notice)
            assertEquals(setOf(TWO), state.recovery.keys)
            assertEquals(true, state.results[ONE]?.isCorrect)
            assertTrue(api.places.isEmpty())
        }

    @Test fun aWrittenStopShowsItsFirstStepWhileAdmissionWaitsAndRetriesInTheAdmittedSession() =
        runTest(dispatcher) {
            val stop = CompletableDeferred<Unit>()
            var attempts = 0
            val vm =
                player(tapped = true, openStop = {
                    attempts++
                    stop.await()
                    if (attempts == 1) {
                        MutationResult.Failed(ApiError.Network)
                    } else {
                        MutationResult.Done(StopStart.Open(AppRoute.Lesson(LESSON_ID, "study")))
                    }
                })

            vm.open(lesson)
            runCurrent()
            assertEquals(
                "first",
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertTrue(api.startRunIds.isEmpty())
            stop.complete(Unit)
            advanceUntilIdle()
            assertTrue(vm.state.value?.run is LessonRun.Refused)
            assertTrue(api.startRunIds.isEmpty())

            api.startGate = CompletableDeferred()
            vm.retryStart()
            advanceUntilIdle()
            assertEquals("study", vm.blockSessionId)
            assertEquals(
                "first",
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(1, api.startRunIds.size)
            api.startGate?.complete(Unit)
            advanceUntilIdle()
            assertTrue(vm.state.value?.run is LessonRun.Started)
        }

    @Test fun aRequiredQuestionFoundAtStartReopensTheGoalTheLessonWasFor() =
        runTest(dispatcher) {
            api.startGate =
                CompletableDeferred<Unit>().apply {
                    completeExceptionally(ApiException(ApiError.Unavailable, "SETUP_REQUIRED", 409))
                }
            val vm = player(tapped = true, startsForGoalId = "goal")
            vm.open(lesson)
            advanceUntilIdle()
            assertEquals(AppRoute.GoalSetup("goal"), vm.openElsewhere.value)
        }

    @Test fun aStopRedirectsOnlyItsOwnVisitAndNeverStartsTheLesson() =
        runTest(dispatcher) {
            val stop = CompletableDeferred<Unit>()
            val vm =
                player(tapped = true, openStop = {
                    stop.await()
                    MutationResult.Done(StopStart.Open(AppRoute.Subscription))
                })
            vm.open(lesson)
            runCurrent()
            vm.visit.end()
            stop.complete(Unit)
            advanceUntilIdle()
            assertEquals(null, vm.openElsewhere.value)

            val here = player(tapped = true, openStop = { MutationResult.Done(StopStart.Open(AppRoute.Subscription)) })
            here.open(lesson)
            advanceUntilIdle()
            assertEquals(AppRoute.Subscription, here.openElsewhere.value)
            assertTrue(api.startRunIds.isEmpty())
        }

    @Test fun aLateStopCannotStartARunForAnotherLearner() =
        runTest(dispatcher) {
            val stop = CompletableDeferred<Unit>()
            val vm =
                player(tapped = true, openStop = {
                    stop.await()
                    MutationResult.Done(StopStart.Open(AppRoute.Lesson(LESSON_ID, "study")))
                })
            vm.open(lesson)
            runCurrent()
            session.session = AuthenticatedSession("other", "token-b", "local-b")
            stop.complete(Unit)
            advanceUntilIdle()
            assertEquals(null, vm.blockSessionId)
            assertTrue(api.startRunIds.isEmpty())
        }

    @Test fun aSaveTheServerTookAfterTheRunStartedWinsOverWhatTheRunSaid() =
        runTest(dispatcher) {
            var takenSince: Boolean? = null
            val vm = player(tapped = true, runStarting = { { saved -> takenSince ?: saved } })
            vm.open(lesson)
            advanceUntilIdle()
            assertEquals(false, vm.lessonSaved)

            takenSince = true

            assertEquals(true, vm.lessonSaved)
        }

    @Test fun reopeningAfterACatalogGuessKeepsItsRevealOneScreenBack() =
        runTest(dispatcher) {
            lesson = playable(listOf(hookGuessStep(ONE), explanationStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            val first = player(tapped = false, firstAnswer = "yes")
            first.open(lesson)
            val opening = first.state.value!!
            assertEquals("No", opening.results[ONE]?.correctAnswer)
            first.dispatch(LessonAction.Continue)
            advanceUntilIdle()
            runCurrent()
            api.runPlace = api.places.last().place

            val reopened = player(tapped = true)
            reopened.open(lesson)
            advanceUntilIdle()
            val reading = reopened.state.value!!
            assertEquals(TWO, reading.currentStep?.id)
            reopened.dispatch(LessonAction.GoBack)
            val back = reopened.state.value!!
            assertEquals(LessonAnswer.Hook("yes"), back.answers[ONE])
            assertEquals("No", back.results[ONE]?.correctAnswer)
            assertTrue(api.checks.isEmpty())
        }

    @Test fun catalogCheckKeepsThePickUntilCheckAndLetsTheLearnerChangeItDuringAdmission() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            val vm = player(tapped = false, firstAnswer = "wrong")
            vm.open(lesson)
            advanceUntilIdle()
            assertEquals(
                LessonAnswer.Check("wrong"),
                vm.state.value
                    ?.answers
                    ?.get(ONE),
            )
            assertTrue(api.startRunIds.isEmpty())

            vm.select(LessonAnswer.Check("right"))
            advanceUntilIdle()
            assertEquals(
                LessonAnswer.Check("right"),
                vm.state.value
                    ?.answers
                    ?.get(ONE),
            )
            assertTrue(api.checks.isEmpty())
        }

    @Test fun aResentPersistedAnswerStillShowsAsAnswered() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            val first = player(tapped = true, draftStore = drafts)
            first.open(lesson)
            advanceUntilIdle()
            api.checkFailures = 1
            first.act()
            first.select(LessonAnswer.Check("right"))
            first.check()
            advanceUntilIdle()
            assertTrue(first.hasUnsent)
            api.checks.clear()
            api.grade = { _, _ ->
                api.runAnswers = answered(ONE)
                checkResult(true)
            }

            val reopened = player(tapped = true, draftStore = drafts)
            reopened.open(lesson)
            advanceUntilIdle()

            while (reopened.state.value?.run !is LessonRun.Started || api.checks.isEmpty()) {
                runCurrent()
                kotlinx.coroutines.yield()
            }
            assertEquals(
                true,
                reopened.state.value
                    ?.results
                    ?.get(ONE)
                    ?.isCorrect,
            )
            assertEquals(listOf(ONE), api.checks.map { it.first })
            assertEquals(false, reopened.hasUnsent)
        }

    @Test fun theDaysChoicesAreReadWhileTheRunIsStillStarting() =
        runTest(dispatcher) {
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            TodayChoices(drafts).set(session.current!!, TodayChoice.CantListen, true)
            TodayChoices(drafts).set(session.current!!, TodayChoice.CantTalk, true)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true, draftStore = drafts)

            vm.open(lesson)
            assertFalse(vm.todayChoicesRead)
            advanceUntilIdle()

            assertTrue(vm.state.value?.run !is LessonRun.Started)
            assertTrue(vm.todayChoicesRead)
            assertTrue(vm.cantListen)
            assertTrue(vm.cantTalk)
            api.startGate!!.complete(Unit)
        }

    @Test fun aLessonOpenedWithCantTalkChosenLeavesItsSpeakingOutUntilItsTurnedBackOn() =
        runTest(dispatcher) {
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            TodayChoices(drafts).set(session.current!!, TodayChoice.CantTalk, true)
            lesson = playable(listOf(explanationStep(FIRST), spokenStep(ONE), checkStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            val vm = player(tapped = true, draftStore = drafts)

            vm.open(lesson)
            advanceUntilIdle()

            assertEquals(listOf(FIRST, TWO), vm.state.value?.queue)
            assertEquals(LessonNotice.SkillSkipped, vm.state.value?.notice)

            while (vm.state.value?.run !is LessonRun.Started) {
                runCurrent()
                kotlinx.coroutines.yield()
            }
            val started = vm.state.value!!
            assertEquals(listOf(FIRST, TWO), started.queue)
            assertEquals(LessonNotice.SkillSkipped, started.notice)

            vm.restoreSkill()
            advanceUntilIdle()
            assertEquals(listOf(FIRST, ONE, TWO), vm.state.value?.queue)
            assertFalse(vm.cantTalk)
            assertFalse(TodayChoices(drafts).isChosen(session.current!!, TodayChoice.CantTalk))
        }

    @Test fun cantTalkOnASpeakingScreenWithNothingToHearMovesOnAndICanTalkNowBringsItBack() =
        runTest(dispatcher) {
            lesson = playable(listOf(explanationStep(FIRST), spokenStep(ONE), checkStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            val vm = player(tapped = true)
            vm.open(lesson)
            advanceUntilIdle()
            vm.dispatch(LessonAction.Continue)

            vm.setCantTalk(true)
            assertEquals(
                TWO,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(LessonNotice.SkillSkipped, vm.state.value?.notice)

            vm.setCantTalk(false)
            assertEquals(
                ONE,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertFalse(vm.cantTalk)
        }

    @Test fun aLateRunLeavesWorkWithNoAnswerOnAPreviousScreenAlone() =
        runTest(dispatcher) {
            lesson =
                playable(
                    listOf(
                        explanationStep(FIRST),
                        ActivityFixtures.step("codeRunner", id = ONE),
                        checkStep(TWO),
                    ),
                )
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()
            vm.act()
            vm.dispatch(LessonAction.Continue)
            vm.act()
            vm.select(null)
            vm.dispatch(LessonAction.GoBack)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertEquals(
                0,
                (
                    vm.state.value
                        ?.rounds
                        ?.get(ONE) ?: 0
                ),
            )
            assertEquals(
                null,
                vm.state.value
                    ?.results
                    ?.get(ONE),
            )
        }

    @Test fun aLateRunKeepsCanvasSelectionWithoutARootTap() =
        runTest(dispatcher) {
            lesson =
                playable(
                    listOf(
                        explanationStep(FIRST),
                        ActivityFixtures.step("codeRunner", id = ONE),
                        checkStep(TWO),
                    ),
                )
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()
            vm.act()
            vm.dispatch(LessonAction.Continue)
            vm.select(null)
            vm.dispatch(LessonAction.GoBack)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertEquals(
                0,
                (
                    vm.state.value
                        ?.rounds
                        ?.get(ONE) ?: 0
                ),
            )
            assertEquals(
                null,
                vm.state.value
                    ?.results
                    ?.get(ONE),
            )
        }

    @Test fun thisVisitsCanvasRoundWinsOverTheSavedRound() =
        runTest(dispatcher) {
            lesson =
                playable(
                    listOf(
                        explanationStep(FIRST),
                        ActivityFixtures.step("codeRunner", id = ONE),
                        checkStep(TWO),
                    ),
                )
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true, saved = SavedStateHandle(mapOf("rounds" to hashMapOf(ONE to 1))))
            vm.open(lesson)
            runCurrent()
            vm.act()
            vm.dispatch(LessonAction.Continue)
            vm.act()
            vm.select(null)
            vm.dispatch(LessonAction.GoBack)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertEquals(
                0,
                (
                    vm.state.value
                        ?.rounds
                        ?.get(ONE) ?: 0
                ),
            )
            assertEquals(
                null,
                vm.state.value
                    ?.results
                    ?.get(ONE),
            )
        }

    @Test fun aWorkedCanvasDoesNotRestoreAnUncheckedAnswerFromAnotherRound() =
        runTest(dispatcher) {
            lesson = playable(listOf(explanationStep(FIRST), ActivityFixtures.step("codeRunner", id = ONE), checkStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            api.startGate = CompletableDeferred()
            val answer = LessonAnswer.Activity(checkNotNull(ActivityFixtures.rightAnswer("codeRunner")))
            val saved =
                SavedStateHandle(
                    mapOf(
                        "rounds" to hashMapOf(ONE to 1),
                        "answers" to hashMapOf(ONE to ApiJson.encodeToString(LessonAnswer.serializer(), answer)),
                    ),
                )
            val vm = player(tapped = true, saved = saved)
            vm.open(lesson)
            runCurrent()
            vm.act()
            vm.dispatch(LessonAction.Continue)
            vm.act()
            vm.dispatch(LessonAction.GoBack)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            assertEquals(
                0,
                vm.state.value
                    ?.rounds
                    ?.get(ONE) ?: 0,
            )
            assertEquals(
                null,
                vm.state.value
                    ?.answers
                    ?.get(ONE),
            )
        }

    @Test fun explainFirstKeepsItsQuestionBlankWhenTheRunArrives() =
        runTest(dispatcher) {
            lesson =
                playable(
                    listOf(
                        checkStep(ONE),
                        explanationStep(FIRST, explains = 0).copy(position = 1),
                        checkStep(TWO).copy(position = 2),
                    ),
                )
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            vm.act()
            vm.dispatch(LessonAction.SwitchOrder)
            assertEquals(
                FIRST,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            vm.dispatch(LessonAction.Continue)

            assertEquals(
                ONE,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(
                null,
                vm.state.value
                    ?.results
                    ?.get(ONE),
            )
            assertEquals(
                null,
                vm.state.value
                    ?.answers
                    ?.get(ONE),
            )
        }

    @Test fun navigationDoesNotKeepAnAnsweredQuestionBlank() =
        runTest(dispatcher) {
            lesson = playable(listOf(explanationStep(FIRST), checkStep(ONE), checkStep(TWO)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()
            vm.act()
            vm.dispatch(LessonAction.Continue)
            vm.act()
            vm.dispatch(LessonAction.GoBack)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertEquals(
                true,
                vm.state.value
                    ?.results
                    ?.get(ONE)
                    ?.isCorrect,
            )
        }

    /** Main's: spaced review counts an idea the learner answered after a hint as helped, not recalled alone. */
    @Test fun aCheckAfterAShownHintSaysTheLearnerHadHelp() =
        runTest(dispatcher) {
            lesson = playable(listOf(typedAnswerStep(ONE), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            val vm = player(tapped = true)
            vm.open(lesson)
            advanceUntilIdle()

            vm.dispatch(LessonAction.Hinted(ONE))
            vm.dispatch(LessonAction.SelectAnswer(ONE, LessonAnswer.Typed("Because it maps chances.")))
            vm.check()
            advanceUntilIdle()

            assertEquals(listOf(true), api.checks.map { it.second.usedHelp })
        }

    @Test fun aPendingServerCheckKeepsItsScreenWhenTheRunResumesElsewhere() =
        runTest(dispatcher) {
            val first = "00000000-0000-4000-8000-000000000101"
            val typed = "00000000-0000-4000-8000-000000000102"
            val quiz = "00000000-0000-4000-8000-000000000103"
            val last = "00000000-0000-4000-8000-000000000104"
            lesson = playable(listOf(explanationStep(first), typedAnswerStep(typed), checkStep(quiz), explanationStep(last)))
            api.load = LessonLoad.Ready(lesson)
            // The learner answered the typed screen in an earlier visit.
            api.runAnswers = "[${runAnswerJson(typed, true, answeredAt = EARLIER_SITTING)}]"
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            vm.act()
            vm.dispatch(LessonAction.Continue)
            assertEquals(
                typed,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            vm.dispatch(LessonAction.SelectAnswer(typed, LessonAnswer.Typed("Because it maps chances.")))
            vm.check()
            assertEquals(LessonPhase.Checking, vm.state.value?.phase)

            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertTrue(vm.state.value?.run is LessonRun.Started)
            assertEquals(
                "the checked screen stays",
                typed,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals("the typed answer is graded", listOf(typed), api.checks.map { it.first })
        }

    @Test fun aLearnerWhoDidNothingIsResumedToTheirFurthestScreen() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE), checkStep(TWO), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE, TWO)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            assertEquals(
                LAST,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
        }

    @Test fun continuingKeepsTheScreenWhenTheRunResumesElsewhere() =
        runTest(dispatcher) {
            lesson = playable(listOf(explanationStep(FIRST), checkStep(ONE), checkStep(TWO), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE, TWO)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            vm.act()
            vm.dispatch(LessonAction.Continue)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            assertTrue(vm.state.value?.run is LessonRun.Started)
            assertEquals(
                ONE,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
        }

    /** Code answering a screen on its own, such as a screen putting back what Android saved, isn't the learner acting. */
    @Test fun anAnswerSetWithoutTheLearnerDoesNotKeepTheScreen() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE), checkStep(TWO), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE, TWO)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            vm.select(LessonAnswer.Check("wrong"))
            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            assertEquals(
                LAST,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
        }

    @Test fun aSpokenTakeKeepsItsScreenWhenTheRunResumesElsewhere() =
        runTest(dispatcher) {
            lesson = playable(listOf(spokenStep(ONE), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.startGate = CompletableDeferred()
            api.spokenGrade = {
                ApiJson.decodeFromString(
                    com.zoonk.api.models.SpokenAnswerGrade
                        .serializer(),
                    """{"attemptId":"00000000-0000-4000-8000-000000000021","disputeId":null,"explanation":null,"isCorrect":true,"score":1,
                        "transcript":"Tengo hambre","words":[],"wordsToPractice":[]}""",
                )
            }
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            vm.act()
            val grading =
                async {
                    vm.gradeSpoken(
                        ONE,
                        com.zoonk.android.feature.audio
                            .VoiceRecording(ByteArray(8), 1200),
                    )
                }
            runCurrent()
            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            assertEquals(
                com.zoonk.android.feature.audio.GradeOutcome
                    .Graded(Unit),
                grading.await(),
            )
            assertEquals(
                ONE,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(LessonPhase.Feedback, vm.state.value?.phase)
        }

    /** Android closed the app in the background, then the learner typed and cleared answers before the run started. */
    @Test fun whatTheLearnerEnteredBeforeTheRunWinsOverRestoredWork() =
        runTest(dispatcher) {
            lesson = playable(listOf(typedAnswerStep(ONE), typedAnswerStep(TWO), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            api.startGate = CompletableDeferred()
            val old = ApiJson.encodeToString(LessonAnswer.serializer(), LessonAnswer.Typed("An older draft"))
            val saved = SavedStateHandle(mapOf("answers" to hashMapOf(ONE to old, TWO to old)))
            val vm = player(tapped = true, saved = saved)
            vm.open(lesson)
            runCurrent()

            vm.dispatch(LessonAction.SelectAnswer(ONE, LessonAnswer.Typed("What I typed now")))
            vm.dispatch(LessonAction.SelectAnswer(TWO, LessonAnswer.Typed("Typed, then cleared")))
            vm.dispatch(LessonAction.SelectAnswer(TWO, null))
            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            val answers =
                vm.state.value
                    ?.answers
                    .orEmpty()
            assertEquals(LessonAnswer.Typed("What I typed now"), answers[ONE])
            assertEquals(null, answers[TWO])
        }

    /** Android closed the app in the background: the typed draft comes back on its screen once the run places the learner. */
    @Test fun aRestoredDraftLandsOnItsScreenAfterTheResume() =
        runTest(dispatcher) {
            lesson = playable(listOf(typedAnswerStep(ONE), typedAnswerStep(TWO), explanationStep(LAST)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = answered(ONE)
            api.startGate = CompletableDeferred()
            val draft = LessonAnswer.Typed("Because the droplets are small")
            val saved = SavedStateHandle(mapOf("answers" to hashMapOf(TWO to ApiJson.encodeToString(LessonAnswer.serializer(), draft))))
            val vm = player(tapped = true, saved = saved)
            vm.open(lesson)
            runCurrent()

            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            assertEquals(
                TWO,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(
                draft,
                vm.state.value
                    ?.answers
                    ?.get(TWO),
            )
        }

    private fun answered(vararg stepIds: String) =
        stepIds.joinToString(",", "[", "]") { runAnswerJson(it, true, answeredAt = EARLIER_SITTING) }

    @Test fun aTypedAnswerSurvivesRetryingAFailedStartAfterCheck() = typedAnswerSurvivesRetryingStart(check = true)

    @Test fun anUncheckedTypedAnswerSurvivesRetryingAFailedStart() = typedAnswerSurvivesRetryingStart(check = false)

    private fun typedAnswerSurvivesRetryingStart(check: Boolean) =
        runTest(dispatcher) {
            val first = "00000000-0000-4000-8000-000000000101"
            val typed = "00000000-0000-4000-8000-000000000102"
            val last = "00000000-0000-4000-8000-000000000103"
            lesson = playable(listOf(explanationStep(first), typedAnswerStep(typed), explanationStep(last)))
            api.load = LessonLoad.Ready(lesson)
            api.runAnswers = "[${runAnswerJson(first, true, answeredAt = EARLIER_SITTING)}]"
            api.startGate = CompletableDeferred()
            api.startFailures = 1
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()
            vm.act()
            vm.dispatch(LessonAction.Continue)
            val answer = LessonAnswer.Typed("Because it maps chances.")
            vm.dispatch(LessonAction.SelectAnswer(typed, answer))
            if (check) vm.check()

            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertTrue("start failed", vm.state.value?.run is LessonRun.Refused)
            assertEquals(LessonPhase.Playing, vm.state.value?.phase)

            vm.retryStart()
            advanceUntilIdle()

            assertTrue("retry started the run", vm.state.value?.run is LessonRun.Started)
            assertEquals(
                typed,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(
                answer,
                vm.state.value
                    ?.answers
                    ?.get(typed),
            )
        }

    @Test fun deviceVerdictDoesNotWaitForAdmission() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep("quiz"), explanationStep("next")))
            api.load = LessonLoad.Ready(lesson)
            api.startGate = CompletableDeferred()
            val stop = CompletableDeferred<Unit>()
            val vm =
                player(tapped = true, openStop = {
                    stop.await()
                    MutationResult.Done(StopStart.Open(AppRoute.Lesson(LESSON_ID, "study")))
                })
            vm.open(lesson)
            runCurrent()
            vm.dispatch(
                com.zoonk.android.feature.player.engine.LessonAction.SelectAnswer(
                    "quiz",
                    com.zoonk.android.feature.player.model.LessonAnswer
                        .Check("right"),
                ),
            )
            vm.check()
            assertEquals(
                true,
                vm.state.value
                    ?.results
                    ?.get("quiz")
                    ?.isCorrect,
            )
            assertTrue(api.checks.isEmpty())
            vm.dispatch(com.zoonk.android.feature.player.engine.LessonAction.Continue)
            assertEquals(
                "next",
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            runCurrent()
            assertTrue(api.startRunIds.isEmpty())
            assertTrue(api.checks.isEmpty())
            stop.complete(Unit)
            runCurrent()
            assertEquals(1, api.startRunIds.size)
            assertTrue(api.checks.isEmpty())
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertEquals(1, api.checks.size)
            assertEquals(
                RUN_ID,
                api.checks
                    .single()
                    .second.runId
                    .toString(),
            )
        }

    @Test fun serverCheckShowsBusyWhileAdmissionIsPending() =
        runTest(dispatcher) {
            lesson = playable(listOf(typedAnswerStep("write")))
            api.load = LessonLoad.Ready(lesson)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()
            vm.dispatch(
                com.zoonk.android.feature.player.engine.LessonAction.SelectAnswer(
                    "write",
                    com.zoonk.android.feature.player.model.LessonAnswer
                        .Typed("Because"),
                ),
            )
            vm.check()
            assertEquals(com.zoonk.android.feature.player.engine.LessonPhase.Checking, vm.state.value?.phase)
            assertTrue(api.checks.isEmpty())
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertEquals(1, api.checks.size)
        }

    @Test fun spokenGradingShowsBusyAndWaitsForAdmission() =
        runTest(dispatcher) {
            lesson = playable(listOf(spokenStep("say")))
            api.load = LessonLoad.Ready(lesson)
            api.startGate = CompletableDeferred()
            var graded = false
            api.spokenGrade = {
                graded = true
                throw com.zoonk.android.data
                    .ApiException(com.zoonk.android.data.ApiError.Network)
            }
            val vm = player(tapped = false)
            vm.open(lesson)
            runCurrent()
            val grading =
                backgroundScope.launch {
                    vm.gradeSpoken(
                        "say",
                        com.zoonk.android.feature.audio
                            .VoiceRecording(ByteArray(8), 1200),
                    )
                }
            runCurrent()
            assertEquals(com.zoonk.android.feature.player.engine.LessonPhase.Checking, vm.state.value?.phase)
            assertTrue(!graded)
            assertEquals(1, api.startRunIds.size)
            api.startGate!!.complete(Unit)
            runCurrent()
            assertTrue(graded)
            assertTrue(grading.isCompleted)
        }

    @Test fun cachedLessonShowsImmediatelyAndFreshProgressReplacesItBeforeInput() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE), checkStep(TWO)))
            val fresh = lesson.copy(resume = ApiJson.decodeFromString(answered(ONE)))
            val vm = player(tapped = false)
            vm.open(lesson)
            assertEquals(
                ONE,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            vm.open(fresh)
            assertEquals(
                TWO,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            runCurrent()
            assertTrue(api.startRunIds.isEmpty())

            api.startGate = CompletableDeferred()
            vm.select(LessonAnswer.Check("right"))
            vm.open(lesson)
            assertEquals(
                TWO,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals(
                LessonAnswer.Check("right"),
                vm.state.value
                    ?.answers
                    ?.get(TWO),
            )
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertEquals(1, api.startRunIds.size)
        }

    @Test fun finishingARestoredLessonStartsAndCompletesIt() =
        runTest(dispatcher) {
            api.runAnswers = answered(ONE)
            lesson = playable(listOf(checkStep(ONE))).copy(resume = ApiJson.decodeFromString(api.runAnswers))
            api.load = LessonLoad.Ready(lesson)
            val vm = player(tapped = false)
            vm.open(lesson)
            advanceUntilIdle()
            assertEquals(
                CompletionStatus.Ready,
                vm.state.value
                    ?.completion
                    ?.status,
            )
            assertTrue(api.startRunIds.isEmpty())

            vm.dispatch(LessonAction.CompletionRetried)
            vm.state.first { it?.completion?.status != CompletionStatus.Saving }
            assertEquals(1, api.startRunIds.size)
            assertEquals(listOf(RUN_ID), api.completions)
            assertEquals(
                CompletionStatus.Saved,
                vm.state.value
                    ?.completion
                    ?.status,
            )
        }

    @Test fun standaloneLessonWaitsForInputBeforeStarting() =
        runTest(dispatcher) {
            lesson = playable(listOf(checkStep(ONE)))
            api.load = LessonLoad.Ready(lesson)
            api.startGate = CompletableDeferred()
            val vm = player(tapped = false)
            vm.open(lesson)
            runCurrent()
            assertNotNull(vm.state.value?.currentStep)
            vm.restoreAnswer(LessonAnswer.Check("right"))
            runCurrent()
            assertTrue(api.startRunIds.isEmpty())
            vm.act()
            vm.act()
            runCurrent()
            assertEquals(1, api.startRunIds.size)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertTrue(
                vm.state.value
                    ?.run
                    .toString(),
                vm.state.value?.run is LessonRun.Started,
            )
        }

    @Test fun aDeviceVerdictHeldThroughAFailedStartIsRecordedAfterTryAgain() =
        runTest(dispatcher) {
            api.startGate = CompletableDeferred()
            api.startFailures = 1
            lesson = playable(listOf(checkStep("quiz"), explanationStep("next"), explanationStep("last")))
            api.load = LessonLoad.Ready(lesson)
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            vm.act()
            vm.dispatch(LessonAction.SelectAnswer("quiz", LessonAnswer.Check("right")))
            vm.check()
            assertEquals(
                true,
                vm.state.value
                    ?.results
                    ?.get("quiz")
                    ?.isCorrect,
            )
            vm.dispatch(LessonAction.Continue)
            assertEquals(
                "next",
                vm.state.value
                    ?.currentStep
                    ?.id,
            )

            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            assertTrue("start failed", vm.state.value?.run is LessonRun.Refused)

            vm.retryStart()
            advanceUntilIdle()
            assertTrue("retry started the run", vm.state.value?.run is LessonRun.Started)
            assertEquals(
                "the learner keeps their place past the answered screen",
                "next",
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
            assertEquals("the held answer is recorded once the run exists", listOf("quiz"), api.checks.map { it.first })
        }

    @Test fun aDeviceVerdictHeldThroughAFailedStartBlocksNothingAtTheEnd() =
        runTest(dispatcher) {
            api.startGate = CompletableDeferred()
            api.startFailures = 1
            lesson = playable(listOf(checkStep("quiz"), explanationStep("next"), explanationStep("last")))
            api.load = LessonLoad.Ready(lesson)
            val vm = player(tapped = true)
            vm.open(lesson)
            runCurrent()

            vm.act()
            vm.dispatch(LessonAction.SelectAnswer("quiz", LessonAnswer.Check("right")))
            vm.check()
            vm.dispatch(LessonAction.Continue)
            api.startGate!!.complete(Unit)
            advanceUntilIdle()
            vm.retryStart()
            advanceUntilIdle()
            vm.dispatch(LessonAction.Continue)
            vm.dispatch(LessonAction.Continue)
            advanceUntilIdle()
            assertEquals(LessonPhase.Completed, vm.state.value?.phase)
            assertEquals("completion records the held answer", listOf("quiz"), api.checks.map { it.first })
        }

    private companion object {
        const val FIRST = "00000000-0000-4000-8000-000000000201"
        const val ONE = "00000000-0000-4000-8000-000000000202"
        const val TWO = "00000000-0000-4000-8000-000000000203"
        const val LAST = "00000000-0000-4000-8000-000000000204"
    }
}
