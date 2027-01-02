package com.zoonk.schools.student.lesson

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.LessonRunViewModel
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.api.models.CompletedLanguageConversationReached
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonClockResult
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LessonStepCheckInput.PracticeAction
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LessonStepCheckResult.PracticeStatus
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonRun
import com.zoonk.api.models.LibraryLessonRunHyperdrive
import com.zoonk.schools.api.models.DayItemOpensClassSubjectIdCourseIdLessonId
import com.zoonk.schools.api.models.FinishLessonOutputFinished
import com.zoonk.schools.api.models.KeptLesson
import com.zoonk.schools.data.GivenLesson
import com.zoonk.schools.data.GivenLessonStore
import com.zoonk.schools.data.LessonAfter
import com.zoonk.schools.data.SchoolDomain
import com.zoonk.schools.data.SchoolSpeech
import com.zoonk.schools.data.StudentStore
import kotlinx.coroutines.launch
import java.util.UUID
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSpeakValue as SpeakContent

/** A lesson a class was given. It's the same lesson as anywhere, on the school's own record: nothing is won, counted or sold. */
class SchoolLessonViewModel(
    private var given: GivenLesson,
    private val lessons: GivenLessonStore,
    private val students: StudentStore,
    cache: AppCache,
    sessions: SessionSource,
    choices: TodayChoices,
    drafts: DraftStore,
    saved: SavedStateHandle,
    private val speech: SchoolSpeech = students.lessonSpeech(),
) : LessonRunViewModel(
        lessonId = given.key,
        firstAnswer = null,
        cache = cache,
        sessions = sessions,
        choices = choices,
        drafts = drafts,
        saved = saved,
        takes = SpokenTakes(speech, cache),
    ) {
    /** What comes after, once the lesson is saved. */
    var after by mutableStateOf<LessonAfter?>(null)
        private set

    override val places get() = lessons.places

    override suspend fun sendTake(
        session: AuthenticatedSession,
        stepId: String,
        recording: VoiceRecording,
        usedHelp: Boolean?,
        openedRunId: UUID?,
    ) = speech.hear(session, stepId, recording, usedHelp)

    override val explainsAnswers get() = given.isAiOn

    override val hearsSpeech get() = given.isHeard

    override suspend fun readLesson(again: Boolean): PlayableLesson? {
        val read = lessons.lesson(given.assignmentId.toString())
        if (again) read.refresh() else read.load()
        // One given again at another version is another lesson, which this run knows nothing of.
        val now =
            read.state.value.value
                ?.takeIf { it.key == given.key } ?: return null
        given = now
        return now.lesson
    }

    override suspend fun sendStart(
        session: AuthenticatedSession,
        runId: String?,
    ): LibraryLessonRun {
        val started = lessons.api.start(session, given)
        val run = started.run
        speech.workId = run.runId
        return LibraryLessonRun(
            answers = run.answers,
            clockId = started.clockId,
            hyperdrive = LibraryLessonRunHyperdrive(knownStepIds = emptyList(), streak = 0),
            optionalStepIds = run.optionalStepIds,
            place = run.place,
            replay = run.replay,
            runId = run.runId,
            saved = false,
            sessionId = null,
            startedAt = run.startedAt,
        )
    }

    override suspend fun sendCheck(
        session: AuthenticatedSession,
        stepId: String,
        input: LessonStepCheckInput,
    ): LessonStepCheckResult {
        val step = given.lesson.steps.find { it.id == stepId }
        if ((step?.content as? StepContent.Activity)?.content !is SpeakContent) {
            return lessons.api.check(session, UUID.fromString(stepId), input)
        }
        return when (input.practiceAction) {
            PracticeAction.RECORD -> lessons.api.check(session, UUID.fromString(stepId), input.asSaid())
            PracticeAction.DEFER -> talkResult(PracticeStatus.DEFERRED)
            else -> talkResult(PracticeStatus.READY)
        }
    }

    override suspend fun sendWhy(
        session: AuthenticatedSession,
        stepId: String,
        answer: String,
    ) = lessons.api.why(session, UUID.fromString(stepId), checkNotNull(speech.workId))

    override suspend fun sendClock(
        session: AuthenticatedSession,
        input: LessonClockInput,
    ): LessonClockResult {
        val isKept = lessons.api.clock(session, input) == KeptLesson.Status.UPDATED
        return LessonClockResult(if (isKept) LessonClockResult.Status.UPDATED else LessonClockResult.Status.IGNORED)
    }

    override suspend fun sendCompletion(
        session: AuthenticatedSession,
        runId: String,
        skippedWriting: List<String>,
        unplayable: List<String>,
    ): LibraryLessonCompletion? {
        val skipped = skippedWriting.map(UUID::fromString)
        val unshown = unplayable.map(UUID::fromString)
        val done = lessons.api.finish(session, given, UUID.fromString(runId), skipped, unshown) ?: return null
        after = done
        return done.finished.toCompletion()
    }

    override suspend fun onFinished(completion: LibraryLessonCompletion) {
        // Today and the subjects show what's left.
        cache.invalidate(setOf(SchoolDomain.OwnWork))
    }

    var isOpeningNext by mutableStateOf(false)
        private set

    /** The next lesson's assignment, once it's open for the class. */
    val nextOpened = visit.outcome<String>()
    val nextFailed = visit.outcome<Unit>()

    fun openNext() {
        val next = after?.next ?: return
        val course = given.courseId ?: return
        if (isOpeningNext) return
        val asked = visit.number
        isOpeningNext = true
        viewModelScope.launch {
            val lesson =
                DayItemOpensClassSubjectIdCourseIdLessonId(
                    classSubjectId = given.classSubjectId.toString(),
                    courseId = course.toString(),
                    lessonId = next.id.toString(),
                )
            when (val opened = students.openLesson(lesson)) {
                is MutationResult.Done -> nextOpened.send(asked, opened.value)
                is MutationResult.Failed -> nextFailed.send(asked, Unit)
                MutationResult.Obsolete -> Unit
            }
            isOpeningNext = false
        }
    }
}

/** Nobody at a school scores a talk to somebody, so only that they said it is sent, and the recording stays on their device. */
private fun LessonStepCheckInput.asSaid() =
    copy(answer = checkNotNull(LessonAnswer.Said.toApi()), practiceAction = null, recording = null, retryRound = null)

private fun talkResult(status: PracticeStatus) =
    LessonStepCheckResult(
        checked = false,
        correctAnswer = null,
        corrections = emptyList(),
        expected = null,
        feedback = null,
        isCorrect = false,
        keyPoints = null,
        savedMistake = false,
        score = null,
        spelling = null,
        practiceStatus = status,
    )

/** What the shared player reads at a lesson's end: everything Zoonk would celebrate is empty, and our own end says what was done. */
private fun FinishLessonOutputFinished.toCompletion() =
    LibraryLessonCompletion(
        brainPower = 0,
        ceremony = null,
        certificates = emptyList(),
        correctCount = right,
        energyDelta = 0.0,
        finishedChapter = null,
        incorrectCount = wrong + waiting,
        isFirstCompletion = true,
        onboardingMissions = null,
        planReveal = null,
        reached = CompletedLanguageConversationReached(energy = null, level = null),
        seconds = 0,
        studyBlock = null,
        totalBrainPower = 0.0,
    )
