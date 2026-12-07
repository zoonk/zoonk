package com.zoonk.android.feature.practice.block

import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.recode
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.toGradeOutcome
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.mindmaps.MapPlace
import com.zoonk.android.feature.player.DayChoices
import com.zoonk.android.feature.player.SessionMover
import com.zoonk.android.feature.player.SessionSteps
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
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
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunControls
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.Submission
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.AnsweredMark
import com.zoonk.android.feature.questions.NotToday
import com.zoonk.android.feature.questions.Question
import com.zoonk.api.models.CheckpointQuestionsInner
import com.zoonk.api.models.FocusTestControlsInput
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.SayItListeningInput
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockDetail
import com.zoonk.api.models.StudyBlockSayIt
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * The block the learner plays, as the kit's questions. A [sayIt] this visit plays takes the place of the questions it
 * replaces, after the rest (main's `getSayItRun`); [sayItAnswered] is its answer from an earlier visit.
 */
data class BlockQuestions(
    val detail: StudyBlockDetail,
    val questions: List<Question>,
    val sayIt: SayItTask? = null,
    val sayItAnswered: Boolean? = null,
) {
    /** The say-it's place in the run: after the questions. */
    val sayItIndex: Int get() = questions.size

    /** Resumes at the first unanswered question, then the say-it; a fully answered block waits for Finish. */
    fun begin(): QuestionRun {
        val run = QuestionRun.begin(questions)
        return if (run.phase == RunPhase.FinishReady && sayIt != null &&
            sayItAnswered == null
        ) {
            run.copy(phase = RunPhase.Answering)
        } else {
            run
        }
    }
}

/** A practice or review block's sentence to say out loud: the lesson's own speaking screen, as a one-step lesson. */
data class SayItTask(
    val lessonId: String,
    val language: String,
    val targetLanguage: String?,
    val step: LessonStep,
)

/**
 * The say-it while the run shows it. [refused] turns it into its listening version for the rest of the visit once a
 * spoken answer's check was refused for its help limit; [isCorrect] is its answer once given.
 */
data class SayItState(
    val task: SayItTask,
    val lesson: LessonPlayerState,
    val refused: Boolean = false,
    val failures: Int = 0,
    val isCorrect: Boolean? = null,
) {
    val answered: Boolean get() = isCorrect != null
}

/** What a map review's finish owes the visit that asked for it. */
internal sealed interface MapReviewFinish {
    data object Failed : MapReviewFinish

    data class Done(
        val completion: StudyBlockCompletion,
    ) : MapReviewFinish
}

/**
 * Plays one block: checks each answer, then finishes the block from the learner's last tap. The
 * run lives here; the block's questions stay the store's.
 */
class QuestionBlockViewModel(
    private val key: BlockKey,
    private val store: QuestionBlockStore,
    steps: SessionSteps,
    private val focusTests: FocusTestStore,
    choices: TodayChoices,
    private val sessions: SessionSource,
    private val now: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel(),
    RunControls {
    /** The block's visit: "Not today" that didn't save says so only on it. */
    val visit = Visit()

    private val run = MutableStateFlow<QuestionRun?>(null)
    val state: StateFlow<QuestionRun?> = run.asStateFlow()

    private val closing = MutableStateFlow(false)

    /** The learner left, or the block isn't open anymore (finished elsewhere). */
    val closed: StateFlow<Boolean> = closing.asStateFlow()

    private var closeWhenFinished = false
    private var keepingMapPlace: Job? = null
    private val mapReviewSave = MutableStateFlow(false)
    internal val mapReviewSaving: StateFlow<Boolean> = mapReviewSave.asStateFlow()
    private var mapReviewFinished = false
    internal val mapReviewFinish = visit.outcome<MapReviewFinish>()

    internal val sessionId get() = key.sessionId

    internal val sessionMover = SessionMover(steps, viewModelScope)

    private var shownAt = now()
    private val shownRead = MutableStateFlow<BlockQuestions?>(null)

    /** The block as this visit plays it; null until a say-it's place is decided, which waits on the day's choices. */
    val read: StateFlow<BlockQuestions?> = shownRead.asStateFlow()
    private var sent: Submission? = null
    private var finishing: Job? = null

    private val day = DayChoices(choices)

    /** Whether this visit plays the block's say-it: decided once, as it first shows. */
    private var sayItPlays: Boolean? = null
    private var latest: StudyBlockDetail? = null
    private var deciding: Job? = null

    private val saying = MutableStateFlow<SayItState?>(null)

    /** The block's say-it while the run is on it. */
    val sayIt: StateFlow<SayItState?> = saying.asStateFlow()
    private var sayItHeard: Pair<LessonStepAnswer, UUID>? = null
    private var sayItSpoken: Pair<ByteArray, UUID>? = null

    override val canRetry: Boolean get() = sent != null

    val block get() = store.blocks[key]

    /**
     * The block's questions as this visit plays them. A learner who can neither talk nor listen today gets the questions
     * a say-it replaces, as a lesson leaves that screen out.
     */
    private fun questions(
        detail: StudyBlockDetail,
        plays: Boolean,
    ): BlockQuestions {
        val all = detail.questions.map { it.recode<CheckpointQuestionsInner, Question>() }
        val given = detail.sayIt?.takeIf { plays } ?: return BlockQuestions(detail, all)
        val sayIt = given.toTask() ?: return BlockQuestions(detail, all)
        val replaced = given.replacesItemIds.map(UUID::toString).toSet()
        return BlockQuestions(detail, all.filterNot { it.itemId in replaced }, sayIt, given.answered?.isCorrect)
    }

    /** Shows each read of the block, and starts the run once its questions first show; later reads keep it. */
    fun begin(detail: StudyBlockDetail) {
        latest = detail
        val plays = sayItPlays ?: if (detail.sayIt?.toTask() == null) false else null
        if (plays != null) return show(detail, plays)
        if (deciding?.isActive == true) return
        deciding =
            viewModelScope.launch {
                day.read(sessions.current, this).join()
                val decided = !day.cantTalk || !day.cantListen
                sayItPlays = decided
                show(latest ?: detail, decided)
            }
    }

    private fun show(
        detail: StudyBlockDetail,
        plays: Boolean,
    ) {
        val read = questions(detail, plays)
        shownRead.value = read
        if (run.value != null) return
        start(read)
        if (read.questions.any { it.placement }) viewModelScope.launch { examGoal = focusTests.examGoal(key.sessionId) }
    }

    private fun start(read: BlockQuestions) {
        val begun = read.begin()
        run.value = begun
        saying.value = read.sayIt?.takeIf { begun.index == read.sayItIndex && begun.phase == RunPhase.Answering }?.let(::sayItState)
        shownAt = now()
    }

    override fun startDrill() = run.update { it?.start() }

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
        val current = run.value ?: return
        if (!current.canAnswer) return
        run.value = current.checking(submission.sender)
        sent = submission

        viewModelScope.launch {
            val answer = submission.answer
            when (val result = store.answer(key, submission.question.itemId, answer, submission.durationMs)) {
                is MutationResult.Done -> {
                    sent = null
                    run.update { it?.answered(answer, result.value.recode<StudyAnswerFeedback, AnswerFeedback>()) }
                }

                is MutationResult.Failed -> {
                    when (result.code) {
                        ALREADY_ANSWERED -> run.update { it?.failed(RunPhase.AlreadyAnswered) }
                        BLOCK_NOT_ACTIVE -> reread()
                        else -> run.update { it?.failed(RunPhase.AnswerFailed) }
                    }
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    override fun next(questions: List<Question>) {
        if (run.value?.phase == RunPhase.AlreadyAnswered) return reread()
        if (run.value?.phase !is RunPhase.Checked || sessionMover.move.busy) return
        shownAt = now()
        run.update { it?.next(questions) }
        val read = shownRead.value
        val sayIt = read?.sayIt
        // The say-it plays last, in place of the questions it replaces.
        if (run.value?.phase == RunPhase.Finishing && sayIt != null && read.sayItAnswered == null) {
            run.update { it?.copy(phase = RunPhase.Answering) }
            saying.value = sayItState(sayIt)
            return
        }
        if (run.value?.phase == RunPhase.Finishing) finish()
    }

    private fun sayItState(task: SayItTask) = SayItState(task, LessonPlayerState.initial(task.lessonId, listOf(task.step), 0))

    /** "I can't talk now", the same for the rest of the day as in lessons; a refused check listens for the rest of the visit. */
    val cantTalk: Boolean get() = day.cantTalk || saying.value?.refused == true

    fun setCantTalk(chosen: Boolean) {
        day.setCantTalk(chosen, sessions.current, viewModelScope)
        if (chosen && cantListen) restoreSayItQuestions()
    }

    val cantListen: Boolean get() = day.cantListen

    fun setCantListen(chosen: Boolean) {
        day.setCantListen(chosen, sessions.current, viewModelScope)
        if (chosen && cantTalk) restoreSayItQuestions()
    }

    private fun restoreSayItQuestions() {
        val current = shownRead.value ?: return
        if (current.sayIt == null) return
        val detail = latest ?: return
        val answers = run.value?.answers.orEmpty()
        val saved = current.questions.mapIndexedNotNull { index, question -> answers[index]?.let { question.itemId to it } }.toMap()
        val original = questions(detail, false)
        val restored =
            original.copy(
                questions =
                    original.questions.map { question ->
                        val grade = saved[question.itemId]
                        if (grade == null) {
                            question
                        } else {
                            val mark = AnsweredMark(isCorrect = grade.isCorrect, blank = grade.blank)
                            question.copy(answered = mark)
                        }
                    },
            )
        val ownAnswers = original.questions.mapIndexedNotNull { index, question -> saved[question.itemId]?.let { index to it } }.toMap()
        sayItPlays = false
        saying.value = null
        shownRead.value = restored
        start(restored)
        run.update { it?.copy(answers = ownAnswers) }
    }

    /** Until the learner's choices for the day are read, the say-it plays no sound on its own. */
    val todayChoicesRead: Boolean get() = day.isRead

    fun selectSayIt(answer: LessonAnswer?) {
        saying.update { state ->
            val step = state?.lesson?.currentStep
            if (state == null || step == null || state.answered || state.lesson.phase != LessonPhase.Playing) return@update state
            val answers = if (answer == null) state.lesson.answers - step.id else state.lesson.answers + (step.id to answer)
            state.copy(lesson = state.lesson.copy(answers = answers))
        }
    }

    /** The say-it's answer on its listening screen: no help, and its one answer. */
    fun checkSayIt() {
        val state = saying.value ?: return
        val step = state.task.step
        if (state.answered || state.lesson.phase == LessonPhase.Checking) return
        val answer = state.lesson.answers[step.id]?.toApi() ?: return
        // A retry of the same answer sends the same attempt, so it's recorded once.
        val attemptId = sayItHeard?.takeIf { it.first == answer }?.second ?: UUID.randomUUID().also { sayItHeard = answer to it }
        val reason =
            when {
                state.refused -> SayItListeningInput.Reason.HELP_REFUSED
                day.cantTalk -> SayItListeningInput.Reason.CANT_TALK
                else -> SayItListeningInput.Reason.NO_MICROPHONE
            }
        saying.value = state.copy(lesson = state.lesson.copy(phase = LessonPhase.Checking))
        viewModelScope.launch {
            when (val result = store.listenSayIt(key, step.id, answer, attemptId, now() - shownAt, reason)) {
                is MutationResult.Done -> {
                    sayItAnswered(result.value.toStepResult(null))
                }

                is MutationResult.Failed -> {
                    sayItFailed(result.code, counts = true)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    /** The say-it said out loud. A check refused for its help limit turns it into its listening version, quietly. */
    suspend fun gradeSayIt(recording: VoiceRecording): GradeOutcome<Unit> {
        val state = saying.value ?: return GradeOutcome.Obsolete
        if (state.answered) return GradeOutcome.Obsolete
        val step = state.task.step
        val attemptId =
            sayItSpoken?.takeIf { it.first.contentEquals(recording.audio) }?.second
                ?: UUID.randomUUID().also { sayItSpoken = recording.audio to it }
        saying.value = state.copy(lesson = state.lesson.copy(phase = LessonPhase.Checking))
        val result = store.speakSayIt(key, step.id, recording, attemptId)
        return when (val outcome = result.toGradeOutcome()) {
            is GradeOutcome.Graded -> {
                val target = (step.content as? StepContent.SpokenAnswer)?.content?.targetText.orEmpty()
                sayItAnswered(outcome.value.toStepResult(target))
                GradeOutcome.Graded(Unit)
            }

            is GradeOutcome.Limited -> {
                sayItSpoken = null
                if (day.cantListen) {
                    restoreSayItQuestions()
                } else {
                    saying.update { it?.copy(refused = true, lesson = it.lesson.copy(phase = LessonPhase.Playing, answers = emptyMap())) }
                }
                GradeOutcome.Obsolete
            }

            GradeOutcome.Obsolete -> {
                GradeOutcome.Obsolete
            }

            GradeOutcome.NoSpeech, GradeOutcome.MissedStart, GradeOutcome.Failed -> {
                sayItFailed((result as? MutationResult.Failed)?.code, counts = false)
                when (outcome) {
                    GradeOutcome.NoSpeech -> GradeOutcome.NoSpeech
                    GradeOutcome.MissedStart -> GradeOutcome.MissedStart
                    else -> GradeOutcome.Failed
                }
            }
        }
    }

    private fun sayItAnswered(result: StepResult) {
        sayItHeard = null
        sayItSpoken = null
        saying.update { state ->
            state?.copy(
                lesson = state.lesson.copy(phase = LessonPhase.Feedback, results = state.lesson.results + (state.task.step.id to result)),
                failures = 0,
                isCorrect = result.isCorrect,
            )
        }
    }

    /** Answered elsewhere, or the block isn't open: read the block again. A recording says its own problem. */
    private fun sayItFailed(
        code: String?,
        counts: Boolean,
    ) {
        if (code == ALREADY_ANSWERED || code == BLOCK_NOT_ACTIVE) return reread()
        saying.update { state ->
            state?.copy(lesson = state.lesson.copy(phase = LessonPhase.Playing), failures = state.failures + if (counts) 1 else 0)
        }
    }

    /** Continue after the say-it's verdict: the block finishes, as after its last question. */
    fun sayItDone() {
        if (saying.value?.answered != true || sessionMover.move.busy) return
        saying.value = null
        shownRead.update { it?.copy(sayItAnswered = true) }
        run.update { it?.finishing() }
        finish()
    }

    /** From Finish on a fully answered block, or Try again after finishing failed. */
    fun finish() = finishBlock()

    internal fun keepMapReviewPlace(
        handle: DraftHandle<MapPlace>,
        place: MapPlace,
    ) {
        if (mapReviewSave.value || mapReviewFinished) return
        val previous = keepingMapPlace
        keepingMapPlace =
            viewModelScope.launch {
                previous?.join()
                handle.save(place)
            }
    }

    internal fun finishMapReview(place: DraftHandle<MapPlace>) = finishBlock(place)

    private fun finishBlock(place: DraftHandle<MapPlace>? = null) {
        val map = place != null
        if (finishing?.isActive == true || mapReviewFinished) return
        val started = visit.number
        if (map) {
            mapReviewSave.value = true
            mapReviewFinish.clear()
        } else {
            run.update { it?.finishing() }
        }
        finishing =
            viewModelScope.launch {
                if (map) keepingMapPlace?.join()
                when (val result = store.finish(key)) {
                    is MutationResult.Done -> {
                        if (place != null) {
                            place.remove()
                            mapReviewFinished = true
                            mapReviewFinish.send(started, MapReviewFinish.Done(result.value))
                        } else {
                            run.update { it?.finished(result.value) }
                        }
                    }

                    is MutationResult.Failed -> {
                        if (map) {
                            mapReviewFinish.send(started, MapReviewFinish.Failed)
                        } else {
                            run.update { it?.failed(RunPhase.FinishFailed) }
                        }
                    }

                    MutationResult.Obsolete -> {}
                }
                if (map) mapReviewSave.value = false
                if (closeWhenFinished) closing.value = true
            }
    }

    /** Leaving while the block finishes waits for it: leaving the screen would cancel the save. */
    fun close() {
        if (finishing?.isActive == true) closeWhenFinished = true else closing.value = true
    }

    /** "You already answered this question": read the block again and go on where it is. */
    fun reread() {
        viewModelScope.launch {
            block.refresh()
            val state = block.state.value
            if (state == LoadState.Failed(ApiError.NotFound)) {
                closing.value = true
                return@launch
            }
            val loaded = (state as? LoadState.Loaded)?.value ?: return@launch
            if (loaded.block.status != StudyBlock.Status.ACTIVE) {
                closing.value = true
                return@launch
            }
            val read = questions(loaded, sayItPlays ?: false)
            shownRead.value = read
            sayItHeard = null
            sayItSpoken = null
            start(read)
        }
    }

    /** Only an exam's placement questions are its Focus test's, which "Not today" can skip. */
    private var examGoal by mutableStateOf<UUID?>(null)
    private var skipping = false
    private val skipFailure = visit.outcome<Unit>()

    override val notToday get() = examGoal?.let { NotToday(skipFailure.value != null) { skipTestQuestions(it) } }

    /** Today's test questions leave the session; the block read again goes on without them, or closes once it has none. */
    private fun skipTestQuestions(goalId: UUID) {
        if (skipping) return
        skipping = true
        skipFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (focusTests.setSessionQuestions(goalId, FocusTestControlsInput.SessionQuestions.SKIPPED_TODAY)) {
                is MutationResult.Done -> {
                    reread()
                }

                is MutationResult.Failed -> {
                    skipFailure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            skipping = false
        }
    }

    fun continueSession() = sessionMover.continueSession(key.sessionId)

    fun stopSession() = sessionMover.stop(key.sessionId)

    private companion object {
        const val ALREADY_ANSWERED = "ALREADY_ANSWERED"
        const val BLOCK_NOT_ACTIVE = "BLOCK_NOT_ACTIVE"
    }
}

/** The say-it as this app plays it, or null when its screen is one this app can't show. */
private fun StudyBlockSayIt.toTask(): SayItTask? {
    val step = lesson.step.toLessonStep().forThisApp()
    if (step.isUnsupported) return null
    return SayItTask(lesson.lessonId.toString(), lesson.language, lesson.targetLanguage, step)
}
