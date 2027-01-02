package com.zoonk.schools.student.lesson

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.checkStep
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.explanationStep
import com.zoonk.android.feature.player.model.ActivityFrame
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toLessonAnswer
import com.zoonk.android.feature.player.playable
import com.zoonk.android.feature.player.spokenStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonPlaceInput
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LessonStepCheckInput.PracticeAction
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LessonStepCheckResult.PracticeStatus
import com.zoonk.schools.api.models.GivenLessonRun
import com.zoonk.schools.api.models.KeptLesson
import com.zoonk.schools.api.models.StartLessonOutput
import com.zoonk.schools.data.GivenLesson
import com.zoonk.schools.data.GivenLessonApi
import com.zoonk.schools.data.GivenLessonStore
import com.zoonk.schools.data.LessonAfter
import com.zoonk.schools.data.SchoolsClients
import com.zoonk.schools.data.StudentStore
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.yield
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.UUID
import kotlin.time.Instant

private const val QUESTION = "00000000-0000-4000-8000-000000000301"
private const val READING = "00000000-0000-4000-8000-000000000302"
private const val LINE = "00000000-0000-4000-8000-000000000303"
private val HOMEWORK = UUID.fromString("00000000-0000-4000-8000-0000000000d1")
private val REVISION = UUID.fromString("00000000-0000-4000-8000-0000000000d2")

/** The same lesson, given in every assignment. */
private fun given(
    assignmentId: UUID,
    steps: List<LessonStep>,
) = GivenLesson(
    assignmentId = assignmentId,
    classSubjectId = UUID(0, 1),
    courseId = null,
    version = 1,
    isAiOn = false,
    isHeard = false,
    lesson = playable(steps),
)

private fun talkStep(id: String): LessonStep {
    val check = """{"kind":"explore","explanation":"Clear and kind."}"""
    val content =
        """{"template":"speak","prompt":"Ask for help out loud.","check":$check,
        "fields":{"situation":"You need help.","sample":"Could you help me?"}}"""
    val frame = ActivityFrame("speak", "Ask for help out loud.", ApiJson.decodeFromString(ActivityCheck.serializer(), check))
    return LessonStep(id, null, StepContent.Activity(ApiJson.decodeFromString(ActivityStepContent.serializer(), content), frame))
}

/** An assignment's work, one for each. */
private fun workOf(assignmentId: UUID) = UUID(1, assignmentId.leastSignificantBits)

private class FakeGivenLessons : GivenLessonApi {
    var isOffline = false
    var steps = listOf(checkStep(QUESTION), explanationStep(READING))

    /** Holds a start on its way until it's completed. */
    var line: CompletableDeferred<Unit>? = null
    val checks = mutableListOf<Pair<UUID, UUID>>()
    val answers = mutableListOf<LessonAnswer>()

    private fun reach() {
        if (isOffline) throw ApiException(ApiError.Network)
    }

    override suspend fun lesson(
        session: AuthenticatedSession,
        assignmentId: UUID,
    ): GivenLesson {
        reach()
        return given(assignmentId, steps)
    }

    override suspend fun start(
        session: AuthenticatedSession,
        given: GivenLesson,
    ): StartLessonOutput {
        line?.await()
        reach()
        val run = GivenLessonRun(emptyList(), replay = false, workOf(given.assignmentId), Instant.fromEpochMilliseconds(0))
        return StartLessonOutput(UUID(2, 2), run)
    }

    override suspend fun check(
        session: AuthenticatedSession,
        stepId: UUID,
        input: LessonStepCheckInput,
    ): LessonStepCheckResult {
        reach()
        checks += input.runId to stepId
        answers += input.answer.toLessonAnswer()
        return checkResult(isCorrect = true)
    }

    override suspend fun why(
        session: AuthenticatedSession,
        stepId: UUID,
        workId: UUID,
    ): String = error("Not asked")

    override suspend fun clock(
        session: AuthenticatedSession,
        input: LessonClockInput,
    ) = KeptLesson.Status.UPDATED

    override suspend fun place(
        session: AuthenticatedSession,
        key: String,
        input: LessonPlaceInput,
    ) = reach()

    override suspend fun finish(
        session: AuthenticatedSession,
        given: GivenLesson,
        workId: UUID,
        skippedWriting: List<UUID>,
        unplayable: List<UUID>,
    ): LessonAfter? = error("Not asked")
}

@OptIn(ExperimentalCoroutinesApi::class)
class SchoolLessonViewModelTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val dispatcher = StandardTestDispatcher()

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
    private val api = FakeGivenLessons()

    private val SchoolLessonViewModel.shown get() = state.value!!

    /** Opens the lesson from its assignment. Touching it is what starts it. */
    private fun TestScope.open(
        assignmentId: UUID,
        drafts: DraftStore,
    ): SchoolLessonViewModel {
        val cache = AppCache(session, backgroundScope)
        val students = StudentStore(SchoolsClients("http://localhost/".toHttpUrl(), OkHttpClient()), cache)
        val lessons = GivenLessonStore(api, cache)
        val given = given(assignmentId, api.steps)
        return SchoolLessonViewModel(given, lessons, students, cache, session, TodayChoices(drafts), drafts, SavedStateHandle()).also {
            it.open(given.lesson)
            runCurrent()
        }
    }

    private suspend fun TestScope.settle(isDone: () -> Boolean) {
        while (!isDone()) {
            runCurrent()
            yield()
        }
    }

    @Test
    fun `an answer given before the lesson could start goes to the work it was given in`() =
        runTest(dispatcher) {
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            val line = CompletableDeferred<Unit>()
            api.line = line
            api.isOffline = true
            val left = open(HOMEWORK, drafts)
            left.act()
            left.select(LessonAnswer.Check("right"))
            left.check()
            advanceUntilIdle()
            line.complete(Unit)
            settle { left.hasUnsent }
            left.viewModelScope.cancel()

            api.line = null
            api.isOffline = false
            val other = open(REVISION, drafts)
            other.act()
            settle { other.shown.run is LessonRun.Started }
            advanceUntilIdle()
            assertEquals(
                emptyList<Any>(),
                other.shown.results.keys
                    .toList() + api.checks,
            )
            other.viewModelScope.cancel()

            val again = open(HOMEWORK, drafts)
            settle { again.shown.results[QUESTION]?.isCorrect == true }
            assertEquals(emptyList<Any>(), api.checks)
            again.act()
            settle { api.checks.isNotEmpty() }
            assertEquals(listOf(workOf(HOMEWORK) to UUID.fromString(QUESTION)), api.checks)
        }

    /** No voice could reach the school here: the speech it would go through has no server. */
    @Test
    fun `a line said where nobody may listen is done with no signal and saved once there is one`() =
        runTest(dispatcher) {
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            api.isOffline = true
            api.steps = listOf(spokenStep(LINE), explanationStep(READING))
            val lesson = open(HOMEWORK, drafts)

            assertEquals(GradeOutcome.Unheard, lesson.gradeSpoken(LINE, VoiceRecording(byteArrayOf(1), 1_000)))
            assertEquals(LessonPhase.Feedback, lesson.shown.phase)
            settle { lesson.hasUnsent }

            api.isOffline = false
            lesson.resendUnsaved()
            settle { api.checks.isNotEmpty() }
            advanceUntilIdle()
            assertEquals(listOf(workOf(HOMEWORK) to UUID.fromString(LINE)), api.checks)
            assertEquals(listOf(LessonAnswer.Said), api.answers)
            lesson.viewModelScope.cancel()
        }

    @Test
    fun `a talk to somebody asks the school nothing until it's said, and then sends only that it was`() =
        runTest(dispatcher) {
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            api.steps = listOf(talkStep(LINE), explanationStep(READING))
            val lesson = open(HOMEWORK, drafts)
            val ask = { action: PracticeAction -> async { lesson.submitPractice(LINE, action, null, null, helped = false) } }

            val prepared = ask(PracticeAction.PREPARE)
            settle { prepared.isCompleted }
            assertEquals(PracticeStatus.READY, prepared.await()?.practiceStatus)
            assertEquals(emptyList<Any>(), api.checks)

            val said = ask(PracticeAction.RECORD)
            settle { said.isCompleted }
            assertEquals(listOf(LessonAnswer.Said), api.answers)

            val deferred = ask(PracticeAction.DEFER)
            settle { deferred.isCompleted }
            assertEquals(1, api.checks.size)
            assertEquals(READING, lesson.shown.currentStep?.id)
            lesson.viewModelScope.cancel()
        }
}
