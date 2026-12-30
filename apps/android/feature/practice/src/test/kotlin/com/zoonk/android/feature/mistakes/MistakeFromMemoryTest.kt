package com.zoonk.android.feature.mistakes

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.api.models.MistakePracticeAnswerInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** The server moves a word along only on an answer that says whether its line was looked at first. */
@OptIn(ExperimentalCoroutinesApi::class)
class MistakeFromMemoryTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    @Test
    fun aCoveredLineSaysWhetherItWasLookedAtHoweverItsAnswered() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(practice(spokenLessonEntry(FIRST_MISTAKE, tiles = listOf("Tengo", "hambre"))))
            api.speak = { throw ApiException(ApiError.Network) }
            val viewModel = practiceViewModel(AppCache(session, CoroutineScope(SupervisorJob() + dispatcher)), api, sessions = session)
            viewModel.practice.load()
            advanceUntilIdle()
            viewModel.begin((viewModel.practice.state.value as LoadState.Loaded).value)
            val task = requireNotNull(viewModel.state.value).read.tasks[0] as MistakePracticeTask.Lesson
            val recording = VoiceRecording(byteArrayOf(7), 1_200)

            viewModel.gradeSpoken(task, recording)
            viewModel.showLine(task.step.id)
            viewModel.gradeSpoken(task, recording)
            assertEquals(listOf(false, true), api.takesHelped)

            viewModel.selectLesson(LessonAnswer.Reading(listOf("Tengo", "hambre")))
            viewModel.checkLesson()
            advanceUntilIdle()
            val built = api.rawAnswers.single() as MistakePracticeAnswerInput.MistakePracticeAnswerInputStepValue
            assertEquals(true, built.value.usedHelp)
        }
}
