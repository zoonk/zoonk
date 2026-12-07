package com.zoonk.android.feature.player

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.language.ReadingScriptApi
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.ReadingScript
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** A learner switches a Serbian lesson to Latin letters mid-run, and it comes back in them in place. */
@org.junit.runner.RunWith(androidx.test.ext.junit.runners.AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class ReadingScriptReloadTest {
    @get:Rule val folder = TemporaryFolder()
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
    private val cyrillic =
        playable(listOf(checkStep(ONE), checkStep(TWO), explanationStep(LAST)))
            .copy(targetLanguage = "sr", readingScript = ReadingScript.CYRL)
    private val api = FakeLessonPlayerApi(LessonLoad.Ready(cyrillic))

    @Before fun main() = Dispatchers.setMain(dispatcher)

    @After fun reset() = Dispatchers.resetMain()

    @Test fun checkedScreensKeepTheirAnswersAndTheOpenOneStartsCleanInTheNewLetters() =
        runTest(dispatcher) {
            val cache = AppCache(session, backgroundScope)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            val vm =
                LessonPlayerViewModel(
                    lessonId = LESSON_ID,
                    studySessionId = null,
                    firstAnswer = null,
                    tapped = true,
                    store = LessonPlayerStore(api, cache),
                    cache = cache,
                    sessions = session,
                    choices = TodayChoices(drafts),
                    drafts = drafts,
                    saved = SavedStateHandle(),
                )
            vm.open(cyrillic)
            advanceUntilIdle()
            vm.act()
            vm.select(LessonAnswer.Check("right"))
            vm.check()
            advanceUntilIdle()
            vm.dispatch(LessonAction.Continue)
            vm.select(LessonAnswer.Check("wrong"))
            advanceUntilIdle()
            assertEquals(
                TWO,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )

            api.runAnswers = "[${runAnswerJson(ONE, true, answer = """{"kind":"check","optionId":"right"}""")}]"
            val latinQuestion =
                checkStep(TWO).let { step ->
                    val check = step.content as StepContent.Check
                    step.copy(content = check.copy(content = check.content.copy(question = "Pitanje?")))
                }
            val latin =
                cyrillic.copy(
                    readingScript = ReadingScript.LATN,
                    steps = listOf(checkStep(ONE), latinQuestion, explanationStep(LAST)),
                )
            api.load = LessonLoad.Ready(latin)
            vm.open(latin)
            advanceUntilIdle()

            val state = vm.state.value!!
            assertEquals(RUN_ID, api.startRunIds.last())
            assertEquals("Pitanje?", (state.steps.getValue(TWO).content as StepContent.Check).content.question)
            assertTrue(state.results.getValue(ONE).isCorrect)
            assertEquals(TWO, state.currentStep?.id)
            assertNull(state.answers[TWO])

            vm.dispatch(LessonAction.GoBack)
            api.load = LessonLoad.Ready(cyrillic)
            vm.open(cyrillic)
            advanceUntilIdle()

            assertEquals(
                "A learner reading an earlier screen stays on it",
                ONE,
                vm.state.value
                    ?.currentStep
                    ?.id,
            )
        }

    @Test fun aRefusedResumeKeepsTheLearnersScreenAndAnswersInTheOldLetters() =
        runTest(dispatcher) {
            val cache = AppCache(session, backgroundScope)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            val vm =
                LessonPlayerViewModel(
                    lessonId = LESSON_ID,
                    studySessionId = null,
                    firstAnswer = null,
                    tapped = true,
                    store = LessonPlayerStore(api, cache),
                    cache = cache,
                    sessions = session,
                    choices = TodayChoices(drafts),
                    drafts = drafts,
                    saved = SavedStateHandle(),
                )
            vm.open(cyrillic)
            advanceUntilIdle()
            vm.act()
            vm.select(LessonAnswer.Check("right"))
            vm.check()
            advanceUntilIdle()
            vm.dispatch(LessonAction.Continue)
            advanceUntilIdle()

            api.startFailures = 10
            val latin = cyrillic.copy(readingScript = ReadingScript.LATN)
            api.load = LessonLoad.Ready(latin)
            vm.open(latin)
            advanceUntilIdle()

            val state = vm.state.value!!
            assertEquals(TWO, state.currentStep?.id)
            assertTrue(state.results.getValue(ONE).isCorrect)
        }

    @Test fun aSwitchOnARetryKeepsTheLearnerOnTheRetry() =
        runTest(dispatcher) {
            val cache = AppCache(session, backgroundScope)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            val vm =
                LessonPlayerViewModel(
                    lessonId = LESSON_ID,
                    studySessionId = null,
                    firstAnswer = null,
                    tapped = true,
                    store = LessonPlayerStore(api, cache),
                    cache = cache,
                    sessions = session,
                    choices = TodayChoices(drafts),
                    drafts = drafts,
                    saved = SavedStateHandle(),
                )
            vm.open(cyrillic)
            advanceUntilIdle()
            vm.act()
            vm.select(LessonAnswer.Check("wrong"))
            vm.check()
            advanceUntilIdle()
            vm.dispatch(LessonAction.Continue)
            vm.select(LessonAnswer.Check("right"))
            vm.check()
            advanceUntilIdle()
            vm.dispatch(LessonAction.Continue)
            vm.dispatch(LessonAction.Continue)
            val retry = vm.state.value!!
            assertEquals(ONE, retry.currentStep?.id)
            assertEquals(retry.queue.lastIndexOf(ONE), retry.position)

            api.runAnswers =
                "[${runAnswerJson(ONE, false, answer = """{"kind":"check","optionId":"wrong"}""")}," +
                "${runAnswerJson(TWO, true, answer = """{"kind":"check","optionId":"right"}""")}]"
            val latin = cyrillic.copy(readingScript = ReadingScript.LATN)
            api.load = LessonLoad.Ready(latin)
            vm.open(latin)
            advanceUntilIdle()

            val state = vm.state.value!!
            assertEquals(ONE, state.currentStep?.id)
            assertEquals("The learner stays on the retry, not its first copy", state.queue.lastIndexOf(ONE), state.position)
        }

    @Test fun aSavedAlphabetTheLessonDoesntComeBackInFreesTheSwitchToTryAgain() =
        runTest(dispatcher) {
            val cache = AppCache(session, backgroundScope)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            val saves =
                object : ReadingScriptApi {
                    override suspend fun set(
                        session: AuthenticatedSession,
                        language: String,
                        script: ReadingScript,
                    ) = Unit
                }
            val summary = cache.resource<LearnerSummary>(Audience.SignedIn, setOf(DataDomain.Goals)) { null }
            val vm =
                LessonPlayerViewModel(
                    lessonId = LESSON_ID,
                    studySessionId = null,
                    firstAnswer = null,
                    tapped = true,
                    store = LessonPlayerStore(api, cache),
                    cache = cache,
                    sessions = session,
                    choices = TodayChoices(drafts),
                    drafts = drafts,
                    saved = SavedStateHandle(),
                    readingScripts = ReadingScriptStore(saves, cache, summary),
                )
            vm.open(cyrillic)
            advanceUntilIdle()

            vm.setReadingScript(ReadingScript.LATN)
            advanceTimeBy(60_000)
            advanceUntilIdle()

            assertNull("The lesson still came back in Cyrillic, so the switch can be tapped again", vm.scriptAsked)
        }

    @Test fun aCheckWaitsForAPendingSwitch() =
        runTest(dispatcher) {
            val cache = AppCache(session, backgroundScope)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            val saving = CompletableDeferred<Unit>()
            val saves =
                object : ReadingScriptApi {
                    override suspend fun set(
                        session: AuthenticatedSession,
                        language: String,
                        script: ReadingScript,
                    ) = saving.await()
                }
            val summary = cache.resource<LearnerSummary>(Audience.SignedIn, setOf(DataDomain.Goals)) { null }
            val vm =
                LessonPlayerViewModel(
                    lessonId = LESSON_ID,
                    studySessionId = null,
                    firstAnswer = null,
                    tapped = true,
                    store = LessonPlayerStore(api, cache),
                    cache = cache,
                    sessions = session,
                    choices = TodayChoices(drafts),
                    drafts = drafts,
                    saved = SavedStateHandle(),
                    readingScripts = ReadingScriptStore(saves, cache, summary),
                )
            vm.open(cyrillic)
            advanceUntilIdle()
            vm.act()
            vm.select(LessonAnswer.Check("right"))

            vm.setReadingScript(ReadingScript.LATN)
            advanceUntilIdle()
            vm.check()
            advanceUntilIdle()

            assertEquals(
                "Check waits while the alphabet switches",
                null,
                vm.state.value
                    ?.results
                    ?.get(ONE),
            )
            assertEquals(
                LessonAnswer.Check("right"),
                vm.state.value
                    ?.answers
                    ?.get(ONE),
            )

            saving.complete(Unit)
            advanceTimeBy(60_000)
            advanceUntilIdle()
            vm.check()
            advanceUntilIdle()

            assertTrue(
                vm.state.value!!
                    .results
                    .getValue(ONE)
                    .isCorrect,
            )
        }

    private companion object {
        const val ONE = "00000000-0000-4000-8000-000000000302"
        const val TWO = "00000000-0000-4000-8000-000000000303"
        const val LAST = "00000000-0000-4000-8000-000000000304"
    }
}
