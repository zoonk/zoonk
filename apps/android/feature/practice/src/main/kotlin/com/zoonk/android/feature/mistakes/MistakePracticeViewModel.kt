package com.zoonk.android.feature.mistakes

import android.os.SystemClock
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.recode
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.PendingTakeDisputes
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.TakeDispute
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.toGradeOutcome
import com.zoonk.android.feature.player.DayChoices
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.editPractice
import com.zoonk.android.feature.player.engine.guided
import com.zoonk.android.feature.player.engine.isPlayedTurns
import com.zoonk.android.feature.player.engine.nextDraft
import com.zoonk.android.feature.player.engine.nextTurn
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.practiceReady
import com.zoonk.android.feature.player.engine.previousTurn
import com.zoonk.android.feature.player.engine.restorePractice
import com.zoonk.android.feature.player.engine.retryAnswer
import com.zoonk.android.feature.player.language.sentText
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.android.feature.player.model.toStepResult
import com.zoonk.android.feature.player.steps.forThisApp
import com.zoonk.android.feature.player.steps.isUnsupported
import com.zoonk.android.feature.practice.AnswerSender
import com.zoonk.android.feature.practice.DrillStage
import com.zoonk.android.feature.practice.Graded
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunControls
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.Submission
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.Drill
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.story.ReachedFacts
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.MistakeDrill
import com.zoonk.api.models.MistakePractice
import com.zoonk.api.models.MistakePracticeCompletion
import com.zoonk.api.models.MistakePracticeFeedback
import com.zoonk.api.models.MistakePracticePracticeInnerQuestionsInner
import com.zoonk.api.models.MistakePracticePracticeInnerSubmitted
import com.zoonk.api.models.MistakePracticeProgress
import com.zoonk.api.models.MistakePracticeProgress.Verdict
import com.zoonk.api.models.PracticeDraft
import com.zoonk.api.models.TrueFalseLabels
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

sealed interface MistakePracticeTask {
    val mistakeId: String
    val drill: Drill

    data class Bank(
        val question: Question,
    ) : MistakePracticeTask {
        override val mistakeId get() = requireNotNull(question.mistakeId)
        override val drill get() = requireNotNull(question.drill)
    }

    data class Lesson(
        override val mistakeId: String,
        override val drill: Drill,
        val lessonId: String,
        val language: String,
        val targetLanguage: String?,
        val step: LessonStep,
        val tutorAvailable: Boolean,
        val missedQuestion: String,
        val draft: PracticeDraft? = null,
        val submitted: MistakePracticePracticeInnerSubmitted? = null,
    ) : MistakePracticeTask
}

/**
 * [leftOut]: the ids of mistakes on screens this app can't show, which stay open for an updated app or the web. A day block's
 * finish names them so the block can end without them.
 */
data class PracticeQuestions(
    val roundId: UUID,
    val progress: List<MistakePracticeProgress>,
    val ideasFirst: Set<String>,
    val questions: List<Question>,
    val words: TrueFalseWords,
    val tasks: List<MistakePracticeTask> = questions.map(MistakePracticeTask::Bank),
    val leftOut: List<String> = emptyList(),
) {
    /** Every mistake read is on a screen this app can't show: an update lets the learner practice them. */
    val needsUpdate: Boolean get() = tasks.isEmpty() && leftOut.isNotEmpty()
}

/** The run keeps the questions it started with: an answer refreshes the practice, and a fixed mistake leaves it. */
data class PracticeState(
    val read: PracticeQuestions,
    val run: QuestionRun,
    val answerIds: List<UUID> = read.progress.mapNotNull { it.answerId },
    val reached: ReachedFacts = ReachedFacts(level = null, energy = null),
    val summary: MistakePracticeCompletion? = null,
    val finishFailures: Int = 0,
    val finishing: Boolean = false,
    val again: AgainLoad = AgainLoad.Idle,
    val lesson: LessonPlayerState? = null,
    val lessonGrade: MistakePracticeFeedback? = null,
    /** The spoken take in view while its wrong verdict shows, which the learner can say they said right. */
    val dispute: TakeDispute? = null,
    /** The questions whose take the learner said they said right: neither right nor wrong. */
    val disputed: Set<Int> = emptySet(),
) {
    val place: Int get() = read.progress.size + run.index

    val unsaved: Boolean get() = summary == null && finishFailures > 0

    /**
     * Going again can fix something today only while a mistake from an earlier day is still open in
     * the scope, which the finish says; today's misses wait for another day.
     */
    val offersAgain: Boolean
        get() = summary?.hasMorePractice == true && again != AgainLoad.NothingLeft

    /** The run's own answers, so a batch whose answers counted nothing new still shows how it went; a disputed take counts neither way. */
    val score: MomentScore
        get() {
            val counted = run.answers.filterKeys { it !in disputed }.values
            val earlier = read.progress.filterNot { it.disputed }
            val notCounted = disputed.size + read.progress.count { it.disputed && it.answerId != null }
            return MomentScore(answerIds.size - notCounted, counted.count { it.isCorrect } + earlier.count { it.verdict == Verdict.RIGHT })
        }
}

/** "Practice again" reads a fresh batch in the same scope; [NothingLeft] when it came back empty. */
enum class AgainLoad { Idle, Loading, Failed, NothingLeft }

/** Each answer carries the run's earlier ones, so a run left halfway still counts; the end counts it once more. */
class MistakePracticeViewModel(
    private val key: PracticeKey,
    private val store: MistakesStore,
    choices: TodayChoices,
    private val sessions: SessionSource,
    private val saved: SavedStateHandle,
    now: () -> Long = SystemClock::elapsedRealtime,
    /** A study block's run ends as the goal's other tasks do, on what comes next. */
    val leadsOn: Boolean = false,
    /** Where "I said it right" goes. */
    private val takes: SpokenTakes? = null,
) : ViewModel(),
    RunControls {
    private val mutableState = MutableStateFlow<PracticeState?>(null)
    val state: StateFlow<PracticeState?> = mutableState.asStateFlow()

    private val day = DayChoices(choices)

    /** "I can't talk now", the same for the rest of the day as in lessons. */
    val cantTalk: Boolean get() = day.cantTalk

    fun setCantTalk(chosen: Boolean) = day.setCantTalk(chosen, sessions.current, viewModelScope)

    /** "I can't listen now", the same for the rest of the day as in lessons. */
    val cantListen: Boolean get() = day.cantListen

    fun setCantListen(chosen: Boolean) = day.setCantListen(chosen, sessions.current, viewModelScope)

    /** Until the learner's choices for the day are read, a question plays no sound on its own. */
    val todayChoicesRead: Boolean get() = day.isRead

    val practice get() = store.practices[key]

    private val closing = MutableStateFlow(false)
    val closed: StateFlow<Boolean> = closing.asStateFlow()
    private var closeWhenEnded = false
    private var leaveWhenChecked = false
    private var refreshedFinish = false

    internal val clock = QuestionClock(now)
    private val now = clock::durationMs
    private var shownAt = clock.durationMs()
    private var sent: Submission? = null

    private var attemptId = UUID.randomUUID()
    private var refreshing: Pair<UUID, Int>? = null
    private val visit = Visit()
    val alreadyAnswered = visit.outcome<Unit>()
    private var practiceDraft: PracticeDraft? = null
    private var lessonSent: Triple<LessonStepAnswer?, Long, UUID>? = null
    private var spokenSent: Triple<ByteArray, Long, UUID>? = null
    private val disputes = PendingTakeDisputes()

    override val canRetry: Boolean get() = sent != null

    /** A day's block ends on Today and is done there: it never offers to go again. */
    val practicesAgain: Boolean get() = key.blockId == null

    /** Only from a read made since the last answer: a kept one may hold mistakes this run already fixed. */
    fun begin(practice: MistakePractice) {
        if (mutableState.value != null || this.practice.freshState.value !is LoadState.Loaded) return
        if ((this.practice.state.value as? LoadState.Loaded)?.value != practice) return
        day.read(sessions.current, viewModelScope)
        start(practice.toQuestions())
    }

    /** A run holds a batch of the scope's mistakes, so going again reads the next one rather than replaying this. */
    fun practiceAgain() {
        val current = mutableState.value ?: return
        if (!practicesAgain || !current.offersAgain || current.again == AgainLoad.Loading) return
        mutableState.value = current.copy(again = AgainLoad.Loading)
        viewModelScope.launch {
            practice.refresh()
            val read = (practice.state.value as? LoadState.Loaded)?.value?.takeIf { practice.freshState.value is LoadState.Loaded }
            when {
                read != null && (read.practice.isNotEmpty() || read.progress.isNotEmpty()) -> {
                    start(read.toQuestions())
                }

                practice.freshState.value is LoadState.Failed -> {
                    mutableState.update { it?.copy(again = AgainLoad.Failed) }
                }

                else -> {
                    mutableState.update { it?.copy(again = AgainLoad.NothingLeft) }
                }
            }
        }
    }

    fun retryFinish() {
        val current = mutableState.value ?: return
        if (current.run.phase != RunPhase.Finishing || current.summary != null || current.finishing) return
        refreshedFinish = false
        finish()
    }

    private fun start(read: PracticeQuestions) {
        refreshing?.let { (round, index) ->
            if (read.roundId == round && read.progress.size > index) alreadyAnswered.send(visit.number, Unit)
        }
        refreshing = null
        sent = null
        lessonSent = null
        spokenSent = null
        closeWhenEnded = false
        if (read.tasks.isEmpty()) {
            mutableState.value = PracticeState(read, QuestionRun(0, RunPhase.Finishing, DrillStage.Open))
            if (key.blockId != null || read.progress.isNotEmpty()) finish()
            return
        }
        refreshedFinish = false
        val lesson = restoreLesson(read, 0)
        val phase = if (lessonSent != null) RunPhase.AnswerFailed else RunPhase.Answering
        mutableState.value = PracticeState(read, QuestionRun(0, phase, read.openingStage(0)), lesson = lesson)
        shownAt = now()
        val task = read.tasks.first() as? MistakePracticeTask.Lesson ?: return
        task.submitted?.let { lessonAnswered(task, it.feedback) }
    }

    override fun startDrill() {
        val current = mutableState.value ?: return
        if (current.run.stage != DrillStage.Ideas) return
        val task = current.read.tasks[current.run.index]
        shownAt = now()
        updateRun(QuestionRun::start)
        viewModelScope.launch { store.acknowledgeIdeas(key, current.read.roundId, task.mistakeId) }
    }

    override fun submit(
        question: Question,
        answer: Answer,
        sender: AnswerSender,
    ) {
        send(Submission.of(question, answer, sender, now() - shownAt, unsaved = sent))
    }

    override fun retry() {
        sent?.let(::send)
    }

    private fun send(submission: Submission) {
        val current = mutableState.value ?: return
        val mistakeId = submission.question.mistakeId ?: return
        val showing = submission.question.showing ?: return
        if (!current.run.canAnswer) return
        mutableState.value = current.copy(run = current.run.checking(submission.sender))
        if (sent?.answer != submission.answer) attemptId = UUID.randomUUID()
        sent = submission
        val id = attemptId

        viewModelScope.launch {
            if (!settleDisputesForSession()) return@launch
            val (question, answer, _, duration) = submission
            when (
                val result =
                    store.answer(
                        key,
                        current.read.roundId,
                        mistakeId,
                        question.itemId,
                        showing,
                        answer,
                        duration,
                        id,
                        current.answerIds,
                    )
            ) {
                is MutationResult.Done -> {
                    sent = null
                    mutableState.update { it?.answered(answer, result.value) }
                }

                is MutationResult.Failed -> {
                    if (result.stale) refreshRound() else updateRun { it.failed(RunPhase.AnswerFailed) }
                }

                MutationResult.Obsolete -> {
                    return@launch
                }
            }
            if (leaveWhenChecked) {
                leaveWhenChecked = false
                leave()
            }
        }
    }

    override fun next(questions: List<Question>) {
        val current = mutableState.value ?: return
        if (current.run.phase !is RunPhase.Checked) return
        val task = current.read.tasks[current.run.index] as? MistakePracticeTask.Lesson
        if (task?.step?.practice != null) {
            viewModelScope.launch(start = CoroutineStart.UNDISPATCHED) { store.place(key, current.read.roundId, task.mistakeId, null) }
        }
        shownAt = now()
        mutableState.update { state ->
            state?.let {
                val index = it.run.index + 1
                it.copy(
                    run =
                        it.run.copy(
                            index = index,
                            phase = if (index >= it.read.tasks.size) RunPhase.Finishing else RunPhase.Answering,
                            stage = it.read.openingStage(index),
                        ),
                    lesson = restoreLesson(it.read, index),
                    lessonGrade = null,
                    dispute = null,
                )
            }
        }
        if (mutableState.value?.run?.phase == RunPhase.Finishing) finish()
    }

    fun leave() {
        val current = mutableState.value
        when {
            current?.run?.phase is RunPhase.Checking -> {
                leaveWhenChecked = true
            }

            current?.finishing == true -> {
                closeWhenEnded = true
            }

            else -> {
                viewModelScope.launch {
                    if (!settleDisputesForSession()) return@launch
                    practice.invalidate()
                    closing.value = true
                }
            }
        }
    }

    private val MutationResult.Failed.stale: Boolean get() = error == ApiError.NotFound || status == 422

    private fun refreshRound() {
        val current = mutableState.value ?: return
        refreshing = current.read.roundId to current.place
        current.lesson?.currentStep?.let { clearLesson(it.id) }
        practice.invalidate()
        mutableState.value = null
        if (leaveWhenChecked || closeWhenEnded) closing.value = true
    }

    private fun finish() {
        val current = mutableState.value ?: return
        val leftOut = current.read.leftOut.map(UUID::fromString)
        mutableState.value = current.copy(finishing = true)
        viewModelScope.launch {
            if (!settleDisputesForSession()) return@launch
            when (val result = store.finish(key, current.read.roundId, current.answerIds, leftOut)) {
                is MutationResult.Done -> {
                    val summary = result.value
                    mutableState.update { state ->
                        state?.copy(
                            finishing = false,
                            summary = summary,
                            reached = state.reached.then(ReachedFacts(summary.reached.level, summary.reached.energy)),
                        )
                    }
                }

                is MutationResult.Failed -> {
                    if (result.stale && !refreshedFinish) {
                        refreshedFinish = true
                        refreshRound()
                    } else {
                        mutableState.update { it?.copy(finishing = false, finishFailures = it.finishFailures + 1) }
                    }
                }

                MutationResult.Obsolete -> {
                    return@launch
                }
            }
            if (closeWhenEnded) closing.value = true
        }
    }

    fun selectLesson(answer: LessonAnswer?) {
        mutableState.update { state ->
            state?.let {
                val lesson = it.lesson ?: return@update state
                val step = lesson.currentStep ?: return@update state
                if (!it.run.canAnswer) return@update state
                if (step.practice != null && lesson.answers[step.id] == answer) return@update state
                saved["answer:${step.id}"] = answer?.let { value -> ApiJson.encodeToString(LessonAnswer.serializer(), value) }
                val answers = if (answer == null) lesson.answers - step.id else lesson.answers + (step.id to answer)
                it.copy(lesson = lesson.copy(answers = answers))
            }
        }
        savePractice()
    }

    fun editPractice(
        stepId: String,
        key: String,
        value: String,
    ) {
        val current = mutableState.value ?: return
        val lesson = current.lesson ?: return
        if (lesson.currentStep?.id != stepId || !current.run.canAnswer) return
        mutableState.value = current.copy(lesson = lesson.editPractice(key, value))
        savePractice()
    }

    /** Back to a practice's turn already played. */
    fun previousTurn() = turn { it.previousTurn() }

    /** On to a practice's next turn; leaving its last one sends it. */
    fun nextTurn() {
        val shown = mutableState.value?.lesson?.guided ?: return
        if (shown.isLast && shown.progress.isDone) {
            selectLesson(LessonAnswer.Activity(shown.work.toAnswer(shown.guide)))
            checkLesson()
        } else {
            turn { it.nextTurn() }
        }
    }

    private inline fun turn(change: (LessonPlayerState) -> LessonPlayerState?) {
        val current = mutableState.value ?: return
        if (!current.run.canAnswer) return
        mutableState.value = current.copy(lesson = current.lesson?.let(change) ?: return)
        savePractice()
    }

    private fun savePractice() {
        val current = mutableState.value ?: return
        val task = current.read.tasks.getOrNull(current.run.index) as? MistakePracticeTask.Lesson ?: return
        if (current.run.index in current.run.answers) return
        val draft = current.lesson?.nextDraft(practiceDraft) ?: return
        if (practiceDraft?.copy(revision = draft.revision) == draft) return
        practiceDraft = draft
        viewModelScope.launch(start = CoroutineStart.UNDISPATCHED) { store.place(key, current.read.roundId, task.mistakeId, draft) }
    }

    fun repeatPractice() {
        val state = mutableState.value ?: return
        val lesson = state.lesson ?: return
        val step = lesson.currentStep ?: return
        if (step.practice == null || state.lessonGrade?.answerId == null || state.run.phase !is RunPhase.Checked) return
        val retry = step.retryAnswer(lesson.answers[step.id], lesson.results[step.id]?.expected)
        mutableState.value =
            state.copy(
                run = state.run.copy(phase = RunPhase.Answering),
                lesson =
                    lesson.copy(
                        answers = if (retry == null) emptyMap() else mapOf(step.id to retry),
                        practiceWork = emptyMap(),
                        results = emptyMap(),
                        revealed = emptyMap(),
                        rounds = mapOf(step.id to (lesson.rounds[step.id] ?: 0) + 1),
                        phase = LessonPhase.Playing,
                    ),
                lessonGrade = null,
            )
    }

    fun retryLesson() = checkLesson(dontKnow = lessonSent != null && lessonSent?.first == null)

    fun checkLesson(dontKnow: Boolean = false) {
        val current = mutableState.value ?: return
        val task = current.read.tasks.getOrNull(current.run.index) as? MistakePracticeTask.Lesson ?: return
        if (!current.run.canAnswer) return
        if (task.step.practice != null && !task.step.practiceReady(current.lesson?.answers?.get(task.step.id))) return
        val input =
            when {
                dontKnow -> {
                    null
                }

                else -> {
                    current.lesson
                        ?.answers
                        ?.get(task.step.id)
                        ?.toApi() ?: return
                }
            }
        val held = lessonSent?.takeIf { it.first == input }
        val duration = held?.second ?: (now() - shownAt)
        val attemptId = held?.third ?: UUID.randomUUID()
        lessonSent = Triple(input, duration, attemptId)
        saved["sent.id:${task.step.id}"] = attemptId.toString()
        saved["sent.duration:${task.step.id}"] = duration
        saved["sent.answer:${task.step.id}"] = input?.let { ApiJson.encodeToString(LessonStepAnswer.serializer(), it) } ?: "dontKnow"
        mutableState.value =
            current.copy(
                run = current.run.checking(if (dontKnow) AnswerSender.NotSure else AnswerSender.Check),
                lesson =
                    current.lesson?.copy(
                        phase = LessonPhase.Checking,
                        answers = if (dontKnow) current.lesson.answers - task.step.id else current.lesson.answers,
                    ),
            )
        viewModelScope.launch {
            if (!settleDisputesForSession()) return@launch
            when (
                val result =
                    store.answerLesson(
                        key,
                        current.read.roundId,
                        task.mistakeId,
                        task.step.id,
                        input,
                        current.lesson?.helped?.contains(task.step.id) == true,
                        current.run.index in current.run.answers,
                        duration,
                        attemptId,
                        current.answerIds,
                    )
            ) {
                is MutationResult.Done -> lessonAnswered(task, result.value)
                is MutationResult.Failed -> if (result.stale) refreshRound() else lessonFailed()
                MutationResult.Obsolete -> Unit
            }
        }
    }

    suspend fun gradeSpoken(
        task: MistakePracticeTask.Lesson,
        recording: VoiceRecording,
    ): GradeOutcome<Unit> {
        val current = mutableState.value ?: return GradeOutcome.Obsolete
        if (!current.run.canAnswer) return GradeOutcome.Obsolete
        mutableState.value =
            current.copy(
                run = current.run.checking(AnswerSender.Check),
                lesson = current.lesson?.copy(phase = LessonPhase.Checking),
            )
        val held =
            spokenSent?.takeIf { it.first.contentEquals(recording.audio) }
                ?: Triple(recording.audio, now() - shownAt, UUID.randomUUID()).also { spokenSent = it }
        if (!settleDisputesForSession()) return GradeOutcome.Obsolete
        val grade =
            store.speak(
                key,
                current.read.roundId,
                task.mistakeId,
                task.step.id,
                recording,
                held.third,
                current.answerIds,
                held.second,
            )
        if (grade is MutationResult.Failed && grade.error == ApiError.NotFound) {
            refreshRound()
            return GradeOutcome.Obsolete
        }
        return when (val outcome = grade.toGradeOutcome()) {
            is GradeOutcome.Graded -> {
                val feedback = outcome.value.practice
                if (feedback == null) {
                    lessonFailed(recording = true)
                    GradeOutcome.Failed
                } else {
                    val spoken = task.step.content as? StepContent.SpokenAnswer
                    val result = spoken?.let { outcome.value.toStepResult(it.content.targetText).copy(isCorrect = feedback.isCorrect) }
                    lessonAnswered(task, feedback, result)
                    val dispute =
                        outcome.value.disputeId
                            ?.takeIf { takes != null }
                            ?.let { TakeDispute(it, recording) }
                    mutableState.update { it?.copy(dispute = dispute) }
                    GradeOutcome.Graded(Unit)
                }
            }

            GradeOutcome.Obsolete -> {
                GradeOutcome.Obsolete
            }

            GradeOutcome.NoSpeech -> {
                lessonFailed(recording = true)
                GradeOutcome.NoSpeech
            }

            GradeOutcome.MissedStart -> {
                lessonFailed(recording = true)
                GradeOutcome.MissedStart
            }

            is GradeOutcome.Limited -> {
                lessonFailed(recording = true)
                outcome
            }

            GradeOutcome.Failed -> {
                lessonFailed(recording = true)
                GradeOutcome.Failed
            }
        }
    }

    fun lessonAnswered(
        task: MistakePracticeTask.Lesson,
        feedback: MistakePracticeFeedback,
        spokenResult: StepResult? = null,
    ) {
        clearLesson(task.step.id)
        lessonSent = null
        spokenSent = null
        val isPlayedInTurns =
            mutableState.value
                ?.lesson
                ?.answers
                ?.get(task.step.id)
                .isPlayedTurns
        val text =
            mutableState.value
                ?.lesson
                ?.answers
                ?.get(task.step.id)
                ?.let(task.step::sentText)
        val result = spokenResult ?: feedback.lessonResult?.toStepResult(text)
        mutableState.update { state ->
            state?.copy(
                run =
                    state.run.answered(
                        Answer.DontKnow,
                        feedback
                            .recode<MistakePracticeFeedback, AnswerFeedback>()
                            .copy(savedToNotebook = feedback.lessonResult?.savedMistake == true),
                        blank = state.run.answers[state.run.index]?.blank ?: (feedback.lessonResult?.checked == false),
                    ),
                lesson =
                    state.lesson?.copy(
                        phase = LessonPhase.Feedback,
                        practiceWork = emptyMap(),
                        results = result?.let { state.lesson.results + (task.step.id to it) } ?: state.lesson.results,
                    ),
                answerIds =
                    if (feedback.answerId in
                        state.answerIds
                    ) {
                        state.answerIds
                    } else {
                        state.answerIds + listOfNotNull(feedback.answerId)
                    },
                reached = state.reached.then(ReachedFacts(feedback.reached.level, feedback.reached.energy)),
                lessonGrade = feedback,
            )
        }
        // Every press of a practice's turns was judged as it was made, so no result follows them.
        if (isPlayedInTurns) next(emptyList())
        if (leaveWhenChecked) {
            leaveWhenChecked = false
            leave()
        }
    }

    /**
     * "I said it right" on the take in view: once the server takes it back, it's neither right nor wrong in the run, and the
     * end waits for it. The take's id stays among the run's answers, which the server resolves at the end.
     */
    fun disputeTake() {
        val current = mutableState.value ?: return
        val dispute = current.dispute ?: return
        val takes = takes ?: return
        val task = current.read.tasks.getOrNull(current.run.index) as? MistakePracticeTask.Lesson ?: return
        val index = current.run.index
        viewModelScope.launch(start = CoroutineStart.UNDISPATCHED) {
            disputes.dispute(dispute, takes) {
                mutableState.update { it?.uncount(index, task.step.id) }
            }
        }
    }

    private suspend fun settleDisputesForSession(): Boolean {
        val session = sessions.current
        disputes.await()
        return sessions.current == session
    }

    /** "Send recording" under "Not counted": the take's own bytes, which Continue never waits for. */
    fun sendTakeRecording() {
        val dispute = mutableState.value?.dispute ?: return
        val takes = takes ?: return
        viewModelScope.launch { dispute.sendRecording(takes) }
    }

    fun lessonFailed(recording: Boolean = false) {
        mutableState.update { state ->
            state?.copy(
                run = if (recording) state.run.copy(phase = RunPhase.Answering) else state.run.failed(RunPhase.AnswerFailed),
                lesson = state.lesson?.copy(phase = LessonPhase.Playing),
            )
        }
        if (leaveWhenChecked) {
            leaveWhenChecked = false
            leave()
        }
    }

    private fun clearLesson(stepId: String) {
        saved.remove<String>("answer:$stepId")
        saved.remove<String>("sent.id:$stepId")
        saved.remove<Long>("sent.duration:$stepId")
        saved.remove<String>("sent.answer:$stepId")
    }

    private fun heldLesson(stepId: String): Triple<LessonStepAnswer?, Long, UUID>? {
        val id = saved.get<String>("sent.id:$stepId") ?: return null
        val duration = saved.get<Long>("sent.duration:$stepId") ?: return null
        val encoded = saved.get<String>("sent.answer:$stepId") ?: return null
        return runCatching {
            val answer = if (encoded == "dontKnow") null else ApiJson.decodeFromString(LessonStepAnswer.serializer(), encoded)
            Triple(answer, duration, UUID.fromString(id))
        }.getOrNull()
    }

    private fun restoreLesson(
        read: PracticeQuestions,
        index: Int,
    ): LessonPlayerState? {
        val task = read.tasks.getOrNull(index) as? MistakePracticeTask.Lesson ?: return null
        practiceDraft = task.draft
        val initial = read.lessonState(index)?.copy(notebook = true)?.restorePractice(task.draft) ?: return null
        task.submitted?.let { return initial.copy(answers = mapOf(task.step.id to LessonAnswer.Activity(it.answer)), reviewing = true) }
        val step = initial.currentStep ?: return initial
        lessonSent = heldLesson(step.id)
        if (task.draft != null && lessonSent == null) return initial
        val encoded = saved.get<String>("answer:${step.id}") ?: return initial
        val answer =
            runCatching {
                ApiJson.decodeFromString(LessonAnswer.serializer(), encoded)
            }.getOrNull() ?: return initial
        return initial.copy(answers = mapOf(step.id to answer))
    }

    private fun updateRun(change: (QuestionRun) -> QuestionRun) = mutableState.update { it?.copy(run = change(it.run)) }
}

/** A take the learner said they said right is neither right nor wrong, as an honest "I don't know" is. */
private fun PracticeState.uncount(
    index: Int,
    stepId: String,
): PracticeState {
    val lesson = lesson?.takeIf { run.index == index }
    val result = lesson?.results?.get(stepId)
    return copy(
        run = run.copy(answers = run.answers + (index to Graded(isCorrect = false, blank = true))),
        disputed = disputed + index,
        lesson =
            if (lesson != null &&
                result != null
            ) {
                lesson.copy(results = lesson.results + (stepId to result.copy(disputed = true)))
            } else {
                this.lesson
            },
    )
}

/** An honest "I don't know" is neither right nor wrong. */
private fun PracticeState.answered(
    answer: Answer,
    feedback: MistakePracticeFeedback,
) = copy(
    run =
        run.answered(
            answer,
            feedback.recode<MistakePracticeFeedback, AnswerFeedback>(),
            blank = answer == Answer.DontKnow,
        ),
    answerIds = answerIds + listOfNotNull(feedback.answerId),
    reached = reached.then(ReachedFacts(feedback.reached.level, feedback.reached.energy)),
)

/** Main's `mergeReached`: Brain Power only goes up, so the later level; a later count can dip Energy, so the higher one. */
private fun ReachedFacts.then(later: ReachedFacts) =
    ReachedFacts(
        level = later.level ?: level,
        energy = listOfNotNull(energy, later.energy).maxOrNull(),
    )

internal fun MistakePractice.toQuestions(): PracticeQuestions {
    val leftOut = mutableListOf<String>()
    val tasks =
        practice.flatMap { entry ->
            val drill = entry.drill.recode<MistakeDrill, Drill>()
            val lesson = entry.lesson
            if (lesson != null) {
                val step = lesson.step.toLessonStep().forThisApp()
                if (step.isUnsupported) {
                    leftOut += entry.mistakeId.toString()
                    return@flatMap emptyList()
                }
                listOf(
                    MistakePracticeTask.Lesson(
                        entry.mistakeId.toString(),
                        drill,
                        lesson.lessonId.toString(),
                        lesson.language,
                        lesson.targetLanguage,
                        step,
                        entry.tutorAvailable,
                        entry.snapshot.question,
                        entry.draft,
                        entry.submitted,
                    ),
                )
            } else {
                entry.questions.map { inner ->
                    MistakePracticeTask.Bank(
                        inner
                            .recode<MistakePracticePracticeInnerQuestionsInner, Question>()
                            .copy(
                                drill = drill,
                                mistakeId = entry.mistakeId.toString(),
                                showing = entry.showing,
                                tutorAvailable = entry.tutorAvailable,
                            ),
                    )
                }
            }
        }
    return PracticeQuestions(
        roundId = roundId,
        progress =
            progress.filterNot { prior ->
                prior.answerId != null && practice.any { it.submitted?.feedback?.answerId == prior.answerId }
            },
        ideasFirst = practice.filter { it.ideasFirst }.mapTo(mutableSetOf()) { it.mistakeId.toString() },
        questions = tasks.mapNotNull { (it as? MistakePracticeTask.Bank)?.question },
        words = trueFalseLabels.recode<TrueFalseLabels, TrueFalseWords>(),
        tasks = tasks,
        leftOut = leftOut.distinct(),
    )
}

private fun PracticeQuestions.openingStage(index: Int): DrillStage {
    val task = tasks.getOrNull(index)
    return if (task?.drill?.isIdeaFirst == true && task.mistakeId in ideasFirst &&
        tasks.getOrNull(index - 1)?.mistakeId != task.mistakeId
    ) {
        DrillStage.Ideas
    } else {
        DrillStage.Open
    }
}

private fun PracticeQuestions.lessonState(index: Int) =
    (tasks.getOrNull(index) as? MistakePracticeTask.Lesson)?.let {
        LessonPlayerState.initial(it.lessonId, listOf(it.step), 0)
    }
