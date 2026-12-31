package com.zoonk.android.feature.player

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.lessonStepIds
import com.zoonk.android.feature.player.engine.score
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import java.time.LocalDate
import java.util.UUID

/** The screens that bring back earlier lessons' words: played before the lesson's first, and counted for nothing in it. */
@RunWith(androidx.test.ext.junit.runners.AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class LessonOpenersTest {
    @get:Rule val folder = TemporaryFolder()
    private val dispatcher = StandardTestDispatcher()

    @get:Rule val mainDispatcher = MainDispatcherRule(dispatcher)

    private val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
    private var today = LocalDate.of(2026, 12, 29)
    private val lesson =
        playable(listOf(checkStep(OWN), checkStep(OWN_NEXT))).copy(openers = listOf(checkStep(OPENER), checkStep(OPENER_NEXT)))
    private val api = FakeLessonPlayerApi(LessonLoad.Ready(lesson))
    private lateinit var store: LessonPlayerStore

    private suspend fun TestScope.player(
        tapped: Boolean = true,
        firstAnswer: String? = null,
    ): LessonPlayerViewModel {
        val cache = AppCache(session, backgroundScope)
        val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
        drafts.follow { DraftsChange("ana") }
        store = LessonPlayerStore(api, cache) { today }
        return LessonPlayerViewModel(
            lessonId = LESSON_ID,
            studySessionId = null,
            firstAnswer = firstAnswer,
            tapped = tapped,
            store = store,
            cache = cache,
            sessions = session,
            choices = TodayChoices(drafts),
            drafts = drafts,
            saved = SavedStateHandle(),
        )
    }

    private suspend fun TestScope.opened(): LessonPlayerViewModel {
        val viewModel = player()
        viewModel.open(lesson)
        advanceUntilIdle()
        return viewModel
    }

    private val LessonPlayerViewModel.shown get() = state.value!!

    private fun TestScope.answer(
        viewModel: LessonPlayerViewModel,
        right: Boolean,
    ) {
        viewModel.select(LessonAnswer.Check(if (right) "right" else "wrong"))
        viewModel.check()
        advanceUntilIdle()
        viewModel.dispatch(LessonAction.Continue)
        advanceUntilIdle()
    }

    @Test
    fun openersPlayFirstAndAMissReturnsAtTheEndWithoutCountingInTheResult() =
        runTest(dispatcher) {
            val viewModel = opened()
            assertEquals(listOf(OPENER, OPENER_NEXT, OWN, OWN_NEXT), viewModel.shown.queue)

            answer(viewModel, right = false)
            answer(viewModel, right = false)
            assertTrue(viewModel.shown.misses.isEmpty())
            assertTrue(api.places.none { it.place.stepId.toString() in listOf(OPENER, OPENER_NEXT) })

            answer(viewModel, right = true)
            answer(viewModel, right = false)
            repeat(3) { answer(viewModel, right = true) }

            assertEquals(LessonPhase.Completed, viewModel.shown.phase)
            assertEquals(MomentScore(answered = 3, correct = 2), viewModel.shown.score())
            assertEquals(
                7,
                viewModel.shown
                    .screen()
                    .segments.size,
            )
            assertEquals(listOf(OWN, OWN_NEXT), viewModel.shown.lessonStepIds)
            assertTrue(api.checks.all { (_, input) -> input.runId.toString() == RUN_ID })
        }

    @Test
    fun aStreakCountsOnlyTheLessonsOwnScreens() =
        runTest(dispatcher) {
            val viewModel = opened()
            repeat(2) { answer(viewModel, right = true) }
            viewModel.select(LessonAnswer.Check("right"))
            viewModel.check()
            advanceUntilIdle()

            assertNull(viewModel.shown.screen().hyperdriveStreak)
        }

    @Test
    fun aLessonUnderWayGoesOnFromItsOwnScreens() =
        runTest(dispatcher) {
            val withPlace = player()
            api.runPlace = LessonPlace(false, emptyList(), emptyList(), emptyList(), emptyList(), UUID.fromString(OWN_NEXT))
            withPlace.open(lesson)
            advanceUntilIdle()
            assertEquals(listOf(OWN, OWN_NEXT), withPlace.shown.queue)
            assertEquals(OWN, withPlace.shown.currentStep?.id)

            api.runPlace = null
            api.runAnswers = "[${runAnswerJson(OWN, isCorrect = true, answer = """{"kind":"check","optionId":"right"}""")}]"
            val withAnswer = opened()
            assertEquals(listOf(OWN, OWN_NEXT), withAnswer.shown.queue)
            assertEquals(OWN_NEXT, withAnswer.shown.currentStep?.id)
        }

    @Test
    fun aLearnerWhoAnsweredTheFirstQuestionOnItsPageStartsThere() =
        runTest(dispatcher) {
            val viewModel = player(firstAnswer = "right")
            viewModel.open(lesson)
            advanceUntilIdle()

            assertEquals(OWN, viewModel.shown.currentStep?.id)
            assertEquals(LessonAnswer.Check("right"), viewModel.shown.answers[OWN])
        }

    @Test
    fun comingBackAfterAnOpenerDoesntAskItAgain() =
        runTest(dispatcher) {
            val first = player()
            store.lesson(LESSON_ID).load()
            first.open(lesson)
            advanceUntilIdle()
            answer(first, right = true)

            val kept =
                (
                    store
                        .lesson(LESSON_ID)
                        .state.value.value as LessonLoad.Ready
                ).lesson
            assertEquals(listOf(OPENER_NEXT), kept.openers.map(LessonStep::id))
        }

    @Test
    fun aCopyReadOnAnEarlierDayIsReadAgainAndItsWordsGiveWayToTodays() =
        runTest(dispatcher) {
            val viewModel = player()
            store.lesson(LESSON_ID).load()
            today = today.plusDays(1)
            val fresh = lesson.copy(openers = listOf(checkStep(LATER_OPENER)))
            api.load = LessonLoad.Ready(fresh)
            viewModel.open(lesson)
            advanceUntilIdle()

            assertEquals(listOf(LATER_OPENER, OWN, OWN_NEXT), viewModel.shown.queue)
        }

    @Test
    fun aLearnerAlreadyAnsweringKeepsTheirScreenWhenTheWordsDueChanged() =
        runTest(dispatcher) {
            val viewModel = player()
            api.startGate = CompletableDeferred()
            viewModel.open(lesson)
            runCurrent()
            viewModel.act()
            viewModel.select(LessonAnswer.Check("right"))
            api.load = LessonLoad.Ready(lesson.copy(openers = listOf(checkStep(LATER_OPENER))))
            store.lesson(LESSON_ID).refresh()
            api.startGate!!.complete(Unit)
            advanceUntilIdle()

            assertEquals(OPENER, viewModel.shown.currentStep?.id)
            assertEquals(LessonAnswer.Check("right"), viewModel.shown.answers[OPENER])
        }

    @Test
    fun anOpenerSaidOutLoudNamesTheRunItOpensAndTheLessonsOwnLineDoesnt() =
        runTest(dispatcher) {
            val spoken = playable(listOf(spokenStep(OWN))).copy(openers = listOf(spokenStep(OPENER)))
            api.load = LessonLoad.Ready(spoken)
            api.spokenGrade = { grade() }
            val viewModel = player()
            viewModel.open(spoken)
            advanceUntilIdle()

            viewModel.gradeSpoken(OPENER, VoiceRecording(ByteArray(8), 1200))
            viewModel.dispatch(LessonAction.Continue)
            viewModel.gradeSpoken(OWN, VoiceRecording(ByteArray(8), 1200))

            assertEquals(listOf(OPENER to UUID.fromString(RUN_ID), OWN to null), api.openedRuns)
        }

    @Test
    fun anOpenerLeftOutWithCantWriteIsntSentWithTheLessonsOwn() =
        runTest(dispatcher) {
            val written = playable(listOf(typedAnswerStep(OWN), checkStep(OWN_NEXT))).copy(openers = listOf(typedAnswerStep(OPENER)))
            api.load = LessonLoad.Ready(written)
            val viewModel = player()
            viewModel.open(written)
            advanceUntilIdle()
            viewModel.skipWriting()
            advanceUntilIdle()
            answer(viewModel, right = true)
            runCurrent()

            assertEquals(listOf(listOf(OWN)), api.skippedWriting)
        }

    @Test
    fun anOpenerThisBuildCantShowIsNoPartOfTheLesson() =
        runTest(dispatcher) {
            val unknown = lesson.copy(openers = listOf(LessonStep(OPENER, null, StepContent.Unsupported(OPENER))))
            api.load = LessonLoad.Ready(unknown)
            val viewModel = player()
            viewModel.open(unknown)
            advanceUntilIdle()

            assertEquals(listOf(OWN, OWN_NEXT), viewModel.shown.queue)
        }

    private fun grade(): SpokenAnswerGrade =
        ApiJson.decodeFromString(
            """{"attemptId":"$OPENER","disputeId":null,"explanation":null,"isCorrect":true,"score":1,"transcript":"Tengo hambre",
            "words":[],"wordsToPractice":[]}""",
        )

    private companion object {
        const val OPENER = "00000000-0000-4000-8000-000000000001"
        const val OPENER_NEXT = "00000000-0000-4000-8000-000000000002"
        const val LATER_OPENER = "00000000-0000-4000-8000-000000000003"
        const val OWN = "00000000-0000-4000-8000-000000000011"
        const val OWN_NEXT = "00000000-0000-4000-8000-000000000012"
    }
}
