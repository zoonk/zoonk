package com.zoonk.android.feature.practice.block

import android.os.SystemClock
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.recode
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.toGradeOutcome
import com.zoonk.android.feature.player.DayChoices
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.isUnspeakable
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.language.isDictation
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
import com.zoonk.android.feature.practice.Graded
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunControls
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.Submission
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.api.models.CheckpointQuestionsInner
import com.zoonk.api.models.CheckpointQuestionsInnerScreen
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockDetail
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The block the learner plays, as the kit's questions, and by question the lesson screen that takes its place. */
data class BlockQuestions(
    val detail: StudyBlockDetail,
    val questions: List<Question>,
    val screens: Map<String, BlockScreen> = emptyMap(),
)

/** A lesson's own screen that takes a question's place, as a one-step lesson. */
data class BlockScreen(
    val lessonId: String,
    val language: String,
    val targetLanguage: String?,
    val step: LessonStep,
)

/** The screen in view for question [itemId]: what the learner entered on it, then its verdict and the [take] it was given on. */
data class ScreenState(
    val itemId: String,
    val screen: BlockScreen,
    val lesson: LessonPlayerState = LessonPlayerState.initial(screen.lessonId, listOf(screen.step), 0),
    val take: VoiceRecording? = null,
    val failures: Int = 0,
) {
    val step: LessonStep get() = requireNotNull(lesson.currentStep)
    val result: StepResult? get() = lesson.results[step.id]
    val usedHelp: Boolean get() = step.id in lesson.helped

    /** False on one the learner can neither say nor hear today: the question is asked as it is instead. */
    fun isPlayable(
        cantTalk: Boolean,
        cantListen: Boolean,
    ): Boolean = result != null || !((cantTalk && step.isUnspeakable(cantListen)) || (cantListen && step.isDictation))
}

/**
 * Plays one block: checks each answer, then finishes the block from the learner's last tap. The
 * run lives here; the block's questions stay the store's.
 */
class QuestionBlockViewModel(
    internal val key: BlockKey,
    private val store: QuestionBlockStore,
    choices: TodayChoices,
    private val sessions: SessionSource,
    now: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel(),
    RunControls {
    /** The block's visit: a finish that didn't save says so only on it. */
    val visit = Visit()

    private val run = MutableStateFlow<QuestionRun?>(null)
    val state: StateFlow<QuestionRun?> = run.asStateFlow()

    private val closing = MutableStateFlow(false)

    /** The learner left, or the block isn't open anymore (finished elsewhere). */
    val closed: StateFlow<Boolean> = closing.asStateFlow()

    internal val sessionId get() = key.sessionId

    internal val questionClock = QuestionClock(now)
    private val shownRead = MutableStateFlow<BlockQuestions?>(null)

    /** The block as last read; null until its first screen can show, which waits on the day's choices. */
    val read: StateFlow<BlockQuestions?> = shownRead.asStateFlow()
    private var sent: Submission? = null
    private var finishing: Job? = null
    private var opening: Job? = null
    private var latest: BlockQuestions? = null

    private val day = DayChoices(choices)
    private val shownScreen = MutableStateFlow<ScreenState?>(null)

    /** The lesson screen that takes the place of the question in view; null for a question asked as it is. */
    val screen: StateFlow<ScreenState?> = shownScreen.asStateFlow()

    override val canRetry: Boolean get() = sent != null

    val block get() = store.blocks[key]

    /** Shows each read of the block, and starts the run once its questions first show; later reads keep it. */
    fun begin(detail: StudyBlockDetail) {
        val read = detail.toQuestions()
        if (run.value != null || read.screens.isEmpty()) return show(read)
        latest = read
        if (opening?.isActive == true) return
        // A screen opens as today's choices have it, never as one to say that turns into tiles.
        opening =
            viewModelScope.launch {
                day.read(sessions.current, this).join()
                latest?.let(::show)
            }
    }

    private fun show(read: BlockQuestions) {
        shownRead.value = read
        if (run.value == null) start(read)
    }

    private fun start(read: BlockQuestions) {
        val begun = QuestionRun.begin(read.questions)
        showScreen(read, begun)
        run.value = begun
        questionClock.restart()
    }

    private fun showScreen(
        read: BlockQuestions,
        run: QuestionRun,
    ) {
        val itemId = read.questions.getOrNull(run.index)?.itemId
        shownScreen.value = itemId?.let(read.screens::get)?.let { ScreenState(itemId, it) }
    }

    override fun startDrill() = run.update { it?.start() }

    override fun submit(
        question: Question,
        answer: Answer,
        sender: AnswerSender,
    ) {
        send(Submission.of(question, answer, sender, questionClock.durationMs(), unsaved = sent))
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
        if (run.value?.phase !is RunPhase.Checked) return
        advance(questions)
    }

    private fun advance(questions: List<Question>) {
        val next = run.value?.next(questions) ?: return
        questionClock.restart()
        shownRead.value?.let { showScreen(it, next) }
        run.value = next
        if (next.phase == RunPhase.Finishing) finish()
    }

    /** "I can't talk now", the same for the rest of the day as in lessons. */
    val cantTalk: Boolean get() = day.cantTalk

    fun setCantTalk(chosen: Boolean) = day.setCantTalk(chosen, sessions.current, viewModelScope)

    val cantListen: Boolean get() = day.cantListen

    fun setCantListen(chosen: Boolean) = day.setCantListen(chosen, sessions.current, viewModelScope)

    /** Until the learner's choices for the day are read, a screen plays no sound on its own. */
    val todayChoicesRead: Boolean get() = day.isRead

    private fun updateLesson(change: (LessonPlayerState) -> LessonPlayerState) =
        shownScreen.update { state ->
            if (state?.lesson?.phase == LessonPhase.Playing) state.copy(lesson = change(state.lesson)) else state
        }

    fun selectOnScreen(answer: LessonAnswer?) =
        updateLesson { lesson ->
            val id = lesson.currentStep?.id ?: return@updateLesson lesson
            lesson.copy(answers = if (answer == null) lesson.answers - id else lesson.answers + (id to answer))
        }

    /** Shows the line the learner was to come up with, which counts as help however they then answer it. */
    fun showLine(stepId: String) = updateLesson { it.copy(helped = (it.helped + stepId).distinct()) }

    /** The answer on the screen is the question's one answer: there's no second try, as in the rest of the block. */
    fun checkScreen() {
        val state = shownScreen.value ?: return
        if (state.lesson.phase != LessonPhase.Playing) return
        val answer = state.lesson.answers[state.step.id] ?: return
        val sent = answer.toApi() ?: return
        shownScreen.value = state.checking()
        viewModelScope.launch {
            when (val result = store.answerScreen(key, state.itemId, sent, questionClock.durationMs(), state.usedHelp)) {
                is MutationResult.Done -> {
                    screenGraded(result.value.toStepResult(state.step.sentText(answer)))
                }

                is MutationResult.Failed -> {
                    screenFailed(result.code, counts = true)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    /** The screen's line said out loud. A check refused for its help limit turns it into the version that needs none, quietly. */
    suspend fun gradeOnScreen(recording: VoiceRecording): GradeOutcome<Unit> {
        val state = shownScreen.value ?: return GradeOutcome.Obsolete
        val spoken = state.step.content as? StepContent.SpokenAnswer ?: return GradeOutcome.Obsolete
        if (state.lesson.phase != LessonPhase.Playing) return GradeOutcome.Obsolete
        val checking = state.checking()
        shownScreen.value = checking
        val usedHelp = spoken.fromMemory?.let { state.usedHelp }
        val result = store.speakScreen(key, state.itemId, state.step.id, recording, usedHelp)
        if (shownScreen.value !== checking) return GradeOutcome.Obsolete
        return when (val outcome = result.toGradeOutcome()) {
            is GradeOutcome.Graded -> {
                val grade = outcome.value
                screenGraded(
                    grade.toStepResult(spoken.content.targetText),
                    recording.takeIf {
                        grade.wordsToPractice.any {
                            it.takeClip !=
                                null
                        }
                    },
                )
                GradeOutcome.Graded(Unit)
            }

            is GradeOutcome.Limited -> {
                shownScreen.value = state.withoutSpeaking()
                GradeOutcome.Obsolete
            }

            GradeOutcome.Obsolete -> {
                GradeOutcome.Obsolete
            }

            GradeOutcome.NoSpeech, GradeOutcome.MissedStart, GradeOutcome.Unheard, GradeOutcome.Failed -> {
                screenFailed((result as? MutationResult.Failed)?.code, counts = false)
                when (outcome) {
                    GradeOutcome.NoSpeech -> GradeOutcome.NoSpeech
                    GradeOutcome.MissedStart -> GradeOutcome.MissedStart
                    else -> GradeOutcome.Failed
                }
            }
        }
    }

    private fun ScreenState.checking() = copy(lesson = lesson.copy(phase = LessonPhase.Checking))

    /** Tiles for a line to say from memory, listening for one in view; null with neither, so the question is asked as it is. */
    private fun ScreenState.withoutSpeaking(): ScreenState? {
        if (!isPlayable(cantTalk = true, day.cantListen)) return null
        val step = lesson.shownStep(step, cantTalk = true, day.cantListen)
        return copy(lesson = lesson.copy(steps = mapOf(step.id to step), answers = emptyMap()))
    }

    private fun screenGraded(
        result: StepResult,
        take: VoiceRecording? = null,
    ) {
        shownScreen.update { state ->
            state?.copy(
                lesson = state.lesson.copy(phase = LessonPhase.Feedback, results = mapOf(state.step.id to result)),
                failures = 0,
                take = take,
            )
        }
        run.update { it?.copy(answers = it.answers + (it.index to Graded(result.isCorrect, blank = !result.checked))) }
    }

    /** Answered elsewhere, or the block isn't open: read the block again. A recording says its own problem. */
    private fun screenFailed(
        code: String?,
        counts: Boolean,
    ) {
        if (code == ALREADY_ANSWERED || code == BLOCK_NOT_ACTIVE) return reread()
        shownScreen.update { state ->
            state?.copy(lesson = state.lesson.copy(phase = LessonPhase.Playing), failures = state.failures + if (counts) 1 else 0)
        }
    }

    /** Continue after the screen's verdict. */
    fun screenDone() {
        if (shownScreen.value?.result == null) return
        shownRead.value?.let { advance(it.questions) }
    }

    /** From Finish on a fully answered block, or Try again after finishing failed. */
    fun finish() {
        if (finishing?.isActive == true) return
        run.update { it?.finishing() }
        finishing =
            viewModelScope.launch {
                when (val result = store.finish(key)) {
                    is MutationResult.Done -> {
                        run.update { it?.finished(result.value) }
                    }

                    is MutationResult.Failed -> {
                        run.update { it?.failed(RunPhase.FinishFailed) }
                    }

                    MutationResult.Obsolete -> {}
                }
            }
    }

    fun close() {
        closing.value = true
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
            val read = loaded.toQuestions()
            shownRead.value = read
            start(read)
        }
    }
}

/** A question whose screen this app can't show is asked as it is, which every block's question can be. */
internal fun StudyBlockDetail.toQuestions(): BlockQuestions =
    BlockQuestions(
        detail = this,
        questions = questions.map { it.recode<CheckpointQuestionsInner, Question>() },
        screens = questions.mapNotNull { question -> question.screen?.toBlockScreen()?.let { question.itemId.toString() to it } }.toMap(),
    )

private fun CheckpointQuestionsInnerScreen.toBlockScreen(): BlockScreen? {
    val step = step.toLessonStep().forThisApp()
    return if (step.isUnsupported) null else BlockScreen(lessonId.toString(), language, targetLanguage, step)
}
