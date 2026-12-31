package com.zoonk.android.feature.player

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.isMissedTry
import com.zoonk.android.feature.activities.savedJson
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.PendingTakeDisputes
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.TakeDispute
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.isRecordingProblem
import com.zoonk.android.feature.audio.toGradeOutcome
import com.zoonk.android.feature.goalcontent.ChapterKey
import com.zoonk.android.feature.goalcontent.GoalContentStore
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.player.engine.CheckIssue
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.DaySkill
import com.zoonk.android.feature.player.engine.DrawnWork
import com.zoonk.android.feature.player.engine.HyperdriveStart
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonNotice
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.engine.RunAnswer
import com.zoonk.android.feature.player.engine.abandonEvent
import com.zoonk.android.feature.player.engine.adding
import com.zoonk.android.feature.player.engine.answersOnTouch
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.enterPosition
import com.zoonk.android.feature.player.engine.gradeOnDevice
import com.zoonk.android.feature.player.engine.hasExampleLineSlot
import com.zoonk.android.feature.player.engine.isWaitingForPicture
import com.zoonk.android.feature.player.engine.lessonStepIds
import com.zoonk.android.feature.player.engine.playedOpeners
import com.zoonk.android.feature.player.engine.playedSteps
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.practiceReady
import com.zoonk.android.feature.player.engine.practiceRound
import com.zoonk.android.feature.player.engine.recordPlace
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.engine.resume
import com.zoonk.android.feature.player.engine.revealGuess
import com.zoonk.android.feature.player.engine.round
import com.zoonk.android.feature.player.engine.unplayableStepIds
import com.zoonk.android.feature.player.engine.withHeld
import com.zoonk.android.feature.player.engine.withPendingPractice
import com.zoonk.android.feature.player.language.earlierReplies
import com.zoonk.android.feature.player.language.isDictation
import com.zoonk.android.feature.player.language.sentText
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.android.feature.player.model.toLessonAnswer
import com.zoonk.android.feature.player.model.toStepResult
import com.zoonk.android.feature.rating.RatingRequests
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ExplanationLessonDeferredPractice
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonClockResult
import com.zoonk.api.models.LessonFit
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonPlaceInput
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonRun
import com.zoonk.api.models.LibraryLessonRunAnswer
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.SketchUpload
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.job
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import java.util.UUID
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant

/** [fit] is where a guest's lesson sits in its course; null outside a public chapter. */
@Immutable
data class LessonEnding(
    val nextLessonId: String? = null,
    val guest: Boolean = false,
    val fit: LessonFit? = null,
    val inSession: Boolean = false,
    /** A lesson to try: its end offers something else to learn, never an account. */
    val tried: Boolean = false,
)

/** An answer on its way to the server, sent again under the same attempt until the server has it. */
private data class PendingCheck(
    val stepId: String,
    val input: LessonStepCheckInput,
    val isCorrect: Boolean? = null,
    val answeredAt: Instant? = null,
) {
    val attemptId: String get() = input.attemptId.toString()

    val isStarted get() = input.runId != NO_RUN

    /** An answer graded on the device, shown as it was graded while it waits for the server. */
    fun held(step: LessonStep?): RunAnswer? {
        val correct = isCorrect ?: return null
        val at = answeredAt ?: return null
        val answer = input.answer.toLessonAnswer()
        val result = step?.let { gradeOnDevice(it, answer) } ?: return null
        return RunAnswer(stepId, correct, at, answer, result.copy(attemptId = attemptId))
    }

    /**
     * Kept without a run, it can come back to a lesson written again since, and nothing on the server says which
     * version it was given on. It still counts on a screen that's still there and grades it as the learner saw it graded.
     */
    fun stillCounts(
        lesson: PlayableLesson,
        now: Instant,
    ): Boolean {
        val shown = held(lesson.answerable.find { it.id == stepId }) ?: return false
        return shown.result.isCorrect == isCorrect && now - shown.answeredAt < 7.days
    }
}

/** Every screen the learner can answer here: the lesson's own and the ones it opens with. */
private val PlayableLesson.answerable: List<LessonStep> get() = openers + steps

private data class HeldTake(
    val stepId: String,
    val dispute: TakeDispute,
)

@Serializable
private data class UnsentAnswer(
    val stepId: String,
    val input: JsonElement,
    val isCorrect: Boolean? = null,
    val answeredAt: Instant? = null,
)

private sealed interface CheckOutcome {
    data class Checked(
        val result: LessonStepCheckResult,
    ) : CheckOutcome

    /** Never worth sending again: the run finished, or the answer doesn't fit the screen. */
    data object Refused : CheckOutcome

    data object Failed : CheckOutcome
}

private sealed interface StartOutcome {
    data object SetupRequired : StartOutcome

    /** It didn't get through, so the lesson plays on. */
    data object Failed : StartOutcome

    data class Started(
        val run: LibraryLessonRun,
    ) : StartOutcome

    data class Refused(
        val refusal: LessonRefusal,
    ) : StartOutcome
}

private data class LessonClock(
    val input: LessonClockInput,
    val send: ClockSend = ClockSend.Sent,
)

private enum class ClockSend { Sending, Sent, Failed }

private sealed interface CompletionOutcome {
    data class Completed(
        val completion: LibraryLessonCompletion,
    ) : CompletionOutcome

    /** An answer the screens show never reached the server. */
    data object Incomplete : CompletionOutcome
}

/**
 * One open lesson's run: the screens' state, its answers on their way to the server and its
 * completion. Every write carries the session that opened the lesson; another session reopens it.
 */
class LessonPlayerViewModel(
    private val lessonId: String,
    private var studySessionId: String?,
    private var firstAnswer: String?,
    private val store: LessonPlayerStore,
    private val cache: AppCache,
    private val sessions: SessionSource,
    private val choices: TodayChoices,
    private val drafts: DraftStore,
    private val endsAsGuest: () -> Boolean = { false },
    private val activeGoalId: () -> String? = { null },
    private val lessonStarted: Resource<Boolean>? = null,
    private val chapters: GoalContentStore? = null,
    private val analytics: EventTracker = EventTracker {},
    private val saved: SavedStateHandle,
    private val now: () -> Long = System::currentTimeMillis,
    tapped: Boolean = false,
    private val openStop: (suspend () -> MutationResult<StopStart>)? = null,
    /** A host that plays the lesson its own way, as an explanation without its summary, keeps its copy. */
    private val hosted: Boolean = false,
    /** Called as the run's start is sent: what the run says of its save, or one the server took since. */
    private val runStarting: (lessonId: String) -> (saved: Boolean) -> Boolean = { { it } },
    /** Where the lesson's "…" menu turns sounds on and off; none in a host that keeps the menu without it. */
    private val profile: LearningProfileStore? = null,
    /** Where the lesson's "…" menu switches the script a language is read in; none in a host without it. */
    private val readingScripts: ReadingScriptStore? = null,
    /** Where "I said it right" goes; none in a host whose screens take no recording. */
    private val takes: SpokenTakes? = null,
    /** The goal whose place opened this lesson (its lesson 1, or one tried in its wait): the lesson counts for it. */
    private val startsForGoalId: String? = null,
    /** A lesson to try, from a goal box or a goal's wait. */
    private val tried: Boolean = false,
    /** Counts "See your plan" on lesson 1's "See plan", answering with the missions it finished. */
    private val markPlanRevealed: (suspend (goalId: String) -> WriteOutcome<OnboardingMissions?>)? = null,
    /** Hears each lesson finished, to ask for a store rating once it closes; none in a test. */
    private val ratings: RatingRequests? = null,
) : ViewModel() {
    private val mutableState = MutableStateFlow<LessonPlayerState?>(null)
    val blockSessionId: String? get() = studySessionId

    private val mutableEnding = MutableStateFlow(LessonEnding(inSession = studySessionId != null))

    /** Written screens are available while their run is admitted. */
    val state: StateFlow<LessonPlayerState?> = mutableState.asStateFlow()

    /** Where the lesson's end leads, read once it's saved. */
    val ending: StateFlow<LessonEnding> = mutableEnding.asStateFlow()

    // A restored study link waits for a learner action before its start can owe preparation.
    private var activated = tapped

    private val mutableExplanations = MutableStateFlow<Map<String, AnswerExplanation>>(emptyMap())

    /** By screen: a wrong typed answer's explanation, once the learner asked for it. */
    val explanations: StateFlow<Map<String, AnswerExplanation>> = mutableExplanations.asStateFlow()

    private var lesson: PlayableLesson? = null
        set(value) {
            field = value
            saved[SHOWN_SCRIPT] = value?.readingScript?.value
        }

    /**
     * The letters the lesson on screen is in. What the learner entered on its screens was in them, so the screen's own work
     * starts over when they change, as [forgetScreenWork] does here; kept with the screen, so a rotation keeps it.
     */
    val shownScript: StateFlow<String?> = saved.getStateFlow(SHOWN_SCRIPT, null)
    private var openedAt = 0L
    private var replay = false
    private var owner = sessions.current
    private var work = openScope()
    private var starting: Job? = null

    /** The start didn't get through. The lesson plays on, and the next answer or Continue sends it again. */
    private var startFailed = false
    private var picturesFollowed: Job? = null
    private val checksAwaitingRun = mutableListOf<Job>()
    private var admittedRunId: UUID? = null
    private var clock: LessonClock? = null

    /** Every clock change on its way, with the Start an ignored one waits for. */
    private val clockSends = openScope()
    private var visible = true
    private var completing: Job? = null
    private val unsaved = mutableMapOf<String, MutableList<PendingCheck>>()

    /** Answers only the server grades, sent before it gave a run: they come back as written, to check again. */
    private val ungraded = mutableMapOf<String, PendingCheck>()
    private val screenLocks = mutableMapOf<String, Mutex>()
    private val unsentLock = Mutex()
    private var resending: Deferred<Boolean>? = null
    var refusedSteps by mutableStateOf(emptySet<String>())
        private set
    var hasUnsent by mutableStateOf(false)
        private set

    private var runSaved by mutableStateOf<(() -> Boolean)?>(null)

    /**
     * Whether the lesson is saved, as its run said or as the server took a save since, which outlasts the save visit
     * a covering screen ends; null until a lesson of the library starts.
     */
    val lessonSaved: Boolean? get() = runSaved?.invoke()
    private var exampleLinesWrite: Job? = null
    private var sceneRecorded = false
    private var answerRecorded = false

    fun firstSceneVisible() {
        if (sceneRecorded) return
        sceneRecorded = true
        analytics.track(
            AnalyticsEvent.OnboardingProgressed("first_scene_visible", goalId = activeGoalId(), lessonId = lessonId, at = now()),
        )
    }

    private fun firstAnswer() {
        if (answerRecorded) return
        answerRecorded = true
        analytics.track(AnalyticsEvent.OnboardingProgressed("first_answer", goalId = activeGoalId(), lessonId = lessonId, at = now()))
    }

    private var abandonSent = false

    /**
     * Set the first time the learner taps or types in the lesson on this visit ([act]). A run that starts after that keeps
     * their screen; one that starts before resumes them at their furthest screen.
     */
    private var acted = false
    private val workedHere = mutableSetOf<String>()

    private val encodedAnswers = HashMap<String, Pair<LessonAnswer, String?>>()

    /** The spoken take in view while its wrong verdict shows, with its recording: Continue or Previous lets both go. */
    private var heldTake by mutableStateOf<HeldTake?>(null)
    private var disputes = PendingTakeDisputes()

    /** "I said it right" for [stepId]'s take, while its verdict is the one in view and the take hasn't counted yet. */
    fun disputeFor(stepId: String): TakeDispute? = heldTake?.takeIf { it.stepId == stepId }?.dispute

    /** By screen: a server-graded answer sent with no verdict back yet, so Check sends it again under the same attempt. */
    private val unverdicted = HashMap<String, Pair<LessonAnswer, UUID>>()

    /** The place this device kept, for a lesson opened from a link: a start brings its own. */
    private var keptPlace: LessonPlace? = null

    /** What this device kept of a visit whose start never answered. */
    private var unstartedPlace: LessonPlace? = null

    /** The answers this device kept, read before anything writes over them. */
    private var restoring: Job? = null

    private var practiceVisit: Int? = null
    var deferredPractice by mutableStateOf<ExplanationLessonDeferredPractice?>(null)
        private set

    fun reviewLesson() {
        deferredPractice = null
    }

    fun open(lesson: PlayableLesson) {
        val session = sessions.current
        if (practiceVisit != visit.number || owner != session) {
            practiceVisit = visit.number
            deferredPractice = lesson.deferredPractice
        }

        if (this.lesson?.id == lesson.id && owner == session && (mutableState.value != null || starting?.isActive == true)) {
            if (lesson.readingScript == scriptAsked) scriptAsked = null
            if (activated && !hosted && this.lesson?.readingScript != lesson.readingScript &&
                mutableState.value?.phase != LessonPhase.Completed
            ) {
                showInScript(lesson)
                return
            }
            if (!activated && this.lesson != lesson) {
                showLesson(lesson)
                leaveOutUnanswerable(opening = true)
            }
            return
        }

        work.cancel()
        work = openScope()
        startFailed = false
        if (owner != session) {
            activated = false
            firstAnswer = null
            forgetScreenWork()
        }
        owner = session
        practiceTakes.clear()
        admittedRunId = null
        clock = null
        acted = false
        workedHere.clear()
        unsaved.clear()
        ungraded.clear()
        unverdicted.clear()
        screenLocks.clear()
        resending = null
        refusedSteps = emptySet()
        hasUnsent = false
        exampleLinesWrite = null
        heldTake = null
        disputes = PendingTakeDisputes()
        mutableEnding.value = LessonEnding(inSession = studySessionId != null)
        mutableExplanations.value = emptyMap()
        val reading = day.read(session, work)
        // Written content is usable while admission runs; server work still waits for its run.
        openedAt = now()
        keptPlace = null
        unstartedPlace = null
        showLesson(lesson)
        restoring = work.launch { restoreWork(lesson) }
        work.launch { showKeptWork() }
        readExampleLines()
        work.launch {
            reading.join()
            leaveOutUnanswerable(opening = true)
        }
        if (activated) startRun()
    }

    private suspend fun showKeptWork() {
        restoring?.join()
        if (keptPlace == null && unstartedPlace == null && unsaved.isEmpty() && ungraded.isEmpty()) return
        val opened = lesson?.takeIf { !acted && mutableState.value?.run == LessonRun.Idle } ?: return
        showLesson(opened)
        mutableState.update { state ->
            val id = state?.currentStep?.id
            val written = ungraded[id]?.input?.answer?.toLessonAnswer()
            if (id == null || written == null || id in state.results) state else state.copy(answers = state.answers + (id to written))
        }
        leaveOutUnanswerable(opening = true)
    }

    private fun showLesson(lesson: PlayableLesson) {
        val order = lesson.playedSteps.map(LessonStep::id)
        val place = lesson.place.withPendingPractice(keptPlace, order).adding(unstartedPlace, order)
        this.lesson = lesson
        val opening = openingState(lesson)
        val answers = withHeld(lesson.resume.map(LibraryLessonRunAnswer::toRunAnswer), heldAnswers(lesson), opening.steps)
        mutableState.value =
            opening
                .resume(answers, openedAt, place)
                .withFirstAnswer(openedAt)
    }

    /** The lesson from its start: the screens that bring words back come first, unless the learner arrives having answered its first question. */
    private fun openingState(
        lesson: PlayableLesson,
        now: Long = openedAt,
    ) = LessonPlayerState.initial(
        lesson.id,
        lesson.playedSteps,
        now,
        lesson.playedOpeners.takeUnless { lesson.playedSteps.firstOrNull()?.takesFirstAnswer() == true }.orEmpty(),
        lesson.targetLanguage,
    )

    private fun LessonStep.takesFirstAnswer(): Boolean {
        val optionId = firstAnswer ?: return false
        return when (val content = content) {
            is StepContent.Check -> content.content.options.any { it.id == optionId }
            is StepContent.Guess -> content.content.options.any { it.id == optionId }
            else -> false
        }
    }

    /**
     * The lesson came back in another script mid-run: its screens show in it, each checked one with its answer as the run
     * saved it, which the server writes in that script too, and the learner stays on the screen they were on. What they
     * entered there and hadn't checked was in the other script, so it goes. Until the run resumes, the lesson stays as it
     * was: a refused resume keeps the learner's screen in the old letters, and the next read in the new script tries again.
     */
    private fun showInScript(lesson: PlayableLesson) {
        val runId = admittedRunId
        if (runId == null) {
            forgetScreenWork()
            showLesson(lesson)
            return
        }
        val shown = mutableState.value?.shownPlace()
        work.launch {
            val restarted = start(runId.toString()) as? StartOutcome.Started ?: return@launch
            if (sessions.current != owner || admittedRunId != runId) return@launch
            val previous = mutableState.value
            forgetScreenWork()
            this@LessonPlayerViewModel.lesson = lesson
            val fresh = openingState(lesson)
            mutableState.value = previous?.run?.let { fresh.copy(run = it) } ?: fresh
            runClock(restarted.run)
            mutableState.value = playFrom(lesson, restarted.run).onScreen(shown)
            leaveOutUnanswerable(opening = true)
        }
    }

    /** What the learner entered on screens written in the other script, which the new letters start without. */
    private fun forgetScreenWork() {
        saved.remove<Any>(ROUNDS)
        saved.remove<Any>(REVEALED)
        saved.remove<Any>(ANSWERS)
        saved.remove<Any>(DRAWN)
        acted = false
        workedHere.clear()
        unverdicted.clear()
        encodedAnswers.clear()
        mutableExplanations.value = emptyMap()
        openedAt = now()
    }

    /** The screen in view and which time the queue shows it: a question's retry is its second. */
    private fun LessonPlayerState.shownPlace(): Pair<String, Int>? {
        val id = queue.getOrNull(position) ?: return null
        return id to queue.take(position + 1).count { it == id }
    }

    /** Back on the learner's screen, answered or not, even where the run alone would have taken them to the lesson's end. */
    private fun LessonPlayerState.onScreen(place: Pair<String, Int>?): LessonPlayerState {
        val (stepId, time) = place ?: return this
        val places = queue.indices.filter { queue[it] == stepId }
        val index = places.getOrNull(time - 1) ?: places.lastOrNull() ?: return this
        return copy(completion = null).enterPosition(index, openedAt)
    }

    fun resume() {
        visible = true
        sendClock()
    }

    /** The app went to the background or the player closed: an unfinished run counts as abandoned, once. */
    fun leave() {
        visible = false
        sendClock()
        if (abandonSent) return
        val event = mutableState.value?.abandonEvent() ?: return
        abandonSent = true
        analytics.track(event)
    }

    private fun sendClock() {
        val session = owner ?: return
        val latest = clock ?: return
        if (sessions.current != session) return
        val state = if (visible) LessonClockInput.State.RUNNING else LessonClockInput.State.PAUSED
        val input =
            when {
                latest.input.state != state -> latest.input.copy(sequence = latest.input.sequence + 1, state = state)
                latest.send == ClockSend.Failed -> latest.input
                else -> return
            }
        clock = LessonClock(input, ClockSend.Sending)
        clockSends.launch(start = CoroutineStart.UNDISPATCHED) {
            val result =
                cache.mutate(shows = null) { current ->
                    if (current == session) store.api.clock(current, lessonId, input) else null
                }
            if (clock?.input != input) return@launch
            // The server dropped this clock, so running counts only once Start gives a new one.
            val restarts =
                input.state == LessonClockInput.State.RUNNING &&
                    result is MutationResult.Done && result.value?.status == LessonClockResult.Status.IGNORED &&
                    sessions.current == session
            val restarted = if (restarts) start(input.runId.toString()) as? StartOutcome.Started else null
            when {
                restarted != null && clock?.input?.clockId == input.clockId -> {
                    runClock(restarted.run)
                }

                clock?.input == input -> {
                    clock =
                        LessonClock(input, if (restarts || result is MutationResult.Failed) ClockSend.Failed else ClockSend.Sent)
                }
            }
        }
    }

    private fun runClock(run: LibraryLessonRun) {
        clock = run.clockId?.let { LessonClock(LessonClockInput(it, run.runId, 0, LessonClockInput.State.RUNNING)) }
        sendClock()
    }

    /** Sends again a change that didn't get through, then waits until none is on its way, the one a restart sends on its new clock included. */
    private suspend fun flushClock() {
        sendClock()
        do {
            val sending =
                clockSends.coroutineContext.job.children
                    .toList()
            sending.joinAll()
        } while (sending.isNotEmpty())
    }

    /** After "Try again", or once a slow-down's wait is over. */
    fun retryStart() {
        if (starting?.isActive != true) startRun()
    }

    fun activate() {
        if (!activated) {
            activated = true
            startRun()
        }
    }

    fun act() {
        mutableState.value
            ?.currentStep
            ?.takeIf { it.content is StepContent.Activity }
            ?.id
            ?.let { workedHere += it }
        acted = true
        activate()
    }

    fun dispatch(action: LessonAction) {
        when (action) {
            LessonAction.Continue, LessonAction.GoBack, LessonAction.ExplainFirst, LessonAction.KnowThis,
            LessonAction.RestoreSkill, LessonAction.CompletionRetried, is LessonAction.DontKnow,
            -> act()

            is LessonAction.SkipSkill -> if (!action.opening) act()

            is LessonAction.SelectAnswer -> activate()

            is LessonAction.PracticeEdit, is LessonAction.PracticeHint, is LessonAction.DrawnWorked -> act()

            else -> Unit
        }
        if (action is LessonAction.SelectAnswer) {
            workedHere += action.stepId
        }
        if (action == LessonAction.ExplainFirst) {
            mutableState.value
                ?.currentStep
                ?.id
                ?.let { workedHere += it }
        }
        if (action == LessonAction.Continue || action == LessonAction.GoBack) writeExampleLines()
        if (action == LessonAction.Continue) resendUnsaved()
        if (action is LessonAction.DontKnow) forgetUngraded(action.stepId)
        val before = mutableState.value
        mutableState.update { state ->
            state?.let { reduce(it, action, now()).recordPlace(it, action) }
        }
        val after = mutableState.value ?: return
        if (after.localPlace != before?.localPlace) savePlace(after, waits = action is LessonAction.PracticeEdit && action.waits)
        heldTake?.let { held -> if (after.currentStep?.id != held.stepId || after.phase != LessonPhase.Feedback) heldTake = null }
        if (after.completion?.status == CompletionStatus.Saving && before?.completion?.status != CompletionStatus.Saving) saveCompletion()
        keepWork(after.original ?: after)
    }

    /** A set that stopped has no more edits coming, so the place that waits its turn goes now. */
    fun sendPlace() {
        owner?.takeIf { it == sessions.current }?.let { store.places.sendNow(drafts, it, lessonId) }
    }

    private fun savePlace(
        state: LessonPlayerState,
        waits: Boolean = false,
    ) {
        val place = state.localPlace ?: return
        val session = owner?.takeIf { it == sessions.current } ?: return
        val order = state.lessonStepIds
        admittedRunId?.let { runId ->
            store.places.save(drafts, session, lessonId, LessonPlaceInput(place = place, runId = runId), waits)
            return
        }
        work.launch {
            restoring?.join()
            if (admittedRunId != null) return@launch
            val all = place.adding(unstartedPlace, order) ?: return@launch
            store.places.save(drafts, session, lessonId, LessonPlaceInput(place = all, runId = NO_RUN))
        }
    }

    /** Gives the place kept without a run the one that started, unless the lesson was written again since: that would open its old version. */
    private fun startPlace(
        runId: UUID,
        lesson: PlayableLesson,
    ) {
        val order = lesson.playedSteps.map(LessonStep::id)
        val here = mutableState.value?.localPlace?.takeIf { it.stepId.toString() in order }
        val place = here.adding(unstartedPlace, order)
        unstartedPlace = null
        val session = owner ?: return
        if (place != null) store.places.save(drafts, session, lessonId, LessonPlaceInput(place = place, runId = runId))
    }

    private fun heldAnswers(lesson: PlayableLesson): List<RunAnswer> {
        val steps = lesson.answerable.associateBy(LessonStep::id)
        return unsaved.values.flatten().mapNotNull { it.held(steps[it.stepId]) }
    }

    /**
     * Saves what the learner did and hasn't checked, for when Android closes the app in the background: each screen's
     * answer and revealed steps, and the round its canvas work belongs to. A checked screen keeps neither and is saved
     * under its next round: the resumed run puts its retry straight on screen, and that retry starts over.
     */
    private fun keepWork(state: LessonPlayerState) {
        // Until a run starts or fails to, it holds none of the saved work, which either brings back.
        if (state.run !is LessonRun.Started && !startFailed) return
        val checked = state.results.keys
        val touched = state.answers.keys.filterTo(mutableSetOf()) { state.steps[it]?.answersOnTouch == true }
        saved[ROUNDS] = HashMap(state.rounds + checked.associateWith { state.round(it) + 1 })
        saved[REVEALED] = HashMap(state.revealed - checked)
        saved[DRAWN] = savedJson(ApiJson, DRAWN_WORK, state.drawnWork)
        saved[ANSWERS] =
            HashMap((state.answers - checked - touched).mapNotNull { (id, answer) -> answerJson(id, answer)?.let { id to it } }.toMap())
    }

    /** An answer's saved JSON, encoded again only when the answer changes: a slider dispatches on every step it moves. */
    private fun answerJson(
        stepId: String,
        answer: LessonAnswer,
    ): String? {
        encodedAnswers[stepId]?.takeIf { it.first === answer }?.let { return it.second }
        return savedJson(ApiJson, LessonAnswer.serializer(), answer).also { encodedAnswers[stepId] = answer to it }
    }

    fun restoreAnswer(answer: LessonAnswer) {
        mutableState.update { state ->
            val step = state?.currentStep ?: return@update state
            reduce(state, LessonAction.SelectAnswer(step.id, answer), now())
        }
    }

    fun select(answer: LessonAnswer?) {
        val step = mutableState.value?.currentStep ?: return
        dispatch(LessonAction.SelectAnswer(step.id, answer))
    }

    var savingSounds by mutableStateOf(false)
        private set

    fun setSoundsEnabled(enabled: Boolean) {
        if (savingSounds) return
        val store = profile ?: return
        val session = owner ?: return
        val asked = visit.number
        savingSounds = true
        viewModelScope.launch {
            try {
                if (!store.setSoundsEnabled(enabled) && sessions.current == session) soundSaveFailed.send(asked, Unit)
            } finally {
                savingSounds = false
            }
        }
    }

    /** The script the menu's switch asked for, shown on it until the lesson comes back in it. */
    var scriptAsked by mutableStateOf<ReadingScript?>(null)
        private set

    /** "Latin letters": every text of the language comes back in [script], this lesson too, which then shows in it. */
    fun setReadingScript(script: ReadingScript) {
        val scripts = readingScripts ?: return
        val language = lesson?.targetLanguage ?: return
        if (scriptAsked != null || script == lesson?.readingScript) return
        scriptAsked = script
        work.launch {
            if (scripts.set(language, script) !is MutationResult.Done) {
                scriptAsked = null
                return@launch
            }
            val read = store.lesson(lessonId)
            read.refresh()
            val fresh = (read.state.value.value as? LessonLoad.Ready)?.lesson
            if (fresh?.readingScript != script) scriptAsked = null
        }
    }

    /** "Can't write now", kept for the rest of the day on this device. */
    fun skipWriting() {
        owner?.let { session -> work.launch { choices.set(session, TodayChoice.CantWrite, true) } }
        dispatch(LessonAction.SkipSkill(DaySkill.Writing))
    }

    /** "Turn back on": the skill the learner just turned off is on again today, and its screens come back. */
    fun restoreSkill() {
        when (mutableState.value?.skillRestore?.skill) {
            DaySkill.Writing -> owner?.let { session -> work.launch { choices.set(session, TodayChoice.CantWrite, false) } }
            is DaySkill.Speaking -> day.setCantTalk(false, owner, work)
            null -> return
        }
        dispatch(LessonAction.RestoreSkill)
    }

    private val day = DayChoices(choices)

    /** "I can't talk now", for the rest of the day on this device: spoken screens are heard instead, or left out with nothing to hear. */
    val cantTalk: Boolean get() = day.cantTalk

    /** "I can talk now" while speaking's notice shows is its "Turn back on". */
    fun setCantTalk(chosen: Boolean) {
        val state = mutableState.value
        val speakingOff = state?.notice == LessonNotice.SkillSkipped && state.skillRestore?.skill is DaySkill.Speaking
        when {
            chosen -> {
                day.setCantTalk(true, owner, work)
                leaveOutUnanswerable(opening = false)
            }

            speakingOff -> {
                restoreSkill()
            }

            else -> {
                day.setCantTalk(false, owner, work)
            }
        }
    }

    /** "I can't listen now": a sound to find by ear is shown as its notes for the rest of the day on this device. */
    val cantListen: Boolean get() = day.cantListen

    fun setCantListen(chosen: Boolean) {
        day.setCantListen(chosen, owner, work)
        leaveOutUnanswerable(opening = false)
    }

    /** What today's choices leave nothing to do on: sentences to hear, and spoken screens with nothing to hear instead. */
    private fun leaveOutUnanswerable(opening: Boolean) {
        leaveOutUnheardDictations()
        if (day.cantTalk) dispatch(LessonAction.SkipSkill(DaySkill.Speaking(day.cantListen), opening))
    }

    /**
     * A sentence to hear that is its own answer can't be read instead without giving the answer away, so while the learner can't
     * listen it's left out from the screen in view on, as core leaves out one with no sound; one already answered stays.
     */
    private fun leaveOutUnheardDictations() {
        if (!day.cantListen) return
        val dictations =
            mutableState.value
                ?.steps
                ?.values
                ?.filter { it.isDictation }
                ?.map(LessonStep::id)
                .orEmpty()
        if (dictations.isNotEmpty()) dispatch(LessonAction.SkipSteps(dictations))
    }

    /** Until this learner's choices for the day are read, no screen plays its sound on its own. */
    val todayChoicesRead: Boolean get() = day.isRead

    /**
     * Grades a spoken screen's take on the server; the recorder says what went wrong, and the
     * screen goes back to waiting for another take.
     */
    suspend fun gradeSpoken(
        stepId: String,
        recording: VoiceRecording,
    ): GradeOutcome<Unit> {
        val step = mutableState.value?.currentStep?.takeIf { it.id == stepId && mutableState.value?.phase == LessonPhase.Playing }
        val spoken = step?.content as? StepContent.SpokenAnswer

        if (spoken == null || sessions.current != owner) return GradeOutcome.Obsolete
        val opened = work
        val usedHelp = spoken.fromMemory?.let { stepId in mutableState.value?.helped.orEmpty() }
        val isOpener = stepId in mutableState.value?.openerIds.orEmpty()
        firstAnswer()
        activate()
        dispatch(LessonAction.CheckStarted(stepId))
        if (!awaitRun()) {
            dispatch(LessonAction.CheckFailed(stepId))
            return GradeOutcome.Failed
        }
        disputes.await()
        if (work !== opened || sessions.current != owner || mutableState.value?.currentStep?.id != stepId) return GradeOutcome.Obsolete
        val outcome =
            withTimeoutOrNull(SPOKEN_TIMEOUT) {
                cache
                    .mutate(
                        replacing = { markStarted(recorded = true) },
                        shows = ShownFailure.AnswersNotSent,
                        explained = { it.isRecordingProblem },
                    ) { session ->
                        store.api.speak(session, stepId, recording, studySessionId, usedHelp, admittedRunId.takeIf { isOpener })
                    }.toGradeOutcome()
            } ?: GradeOutcome.Failed

        return when (outcome) {
            is GradeOutcome.Graded -> {
                if (isOpener) store.openerAnswered(lessonId, stepId)
                heldTake =
                    outcome.value.disputeId
                        ?.takeIf { takes != null }
                        ?.let { HeldTake(stepId, TakeDispute(it, recording)) }
                dispatch(
                    LessonAction.CheckResolved(
                        stepId,
                        outcome.value.toStepResult(spoken.content.targetText),
                        counts = outcome.value.checked != false,
                    ),
                )
                resendUnsaved()
                GradeOutcome.Graded(Unit)
            }

            GradeOutcome.NoSpeech -> {
                dispatch(LessonAction.CheckFailed(stepId, CheckIssue.NoSpeech))
                GradeOutcome.NoSpeech
            }

            GradeOutcome.MissedStart -> {
                dispatch(LessonAction.CheckFailed(stepId, CheckIssue.MissedStart))
                GradeOutcome.MissedStart
            }

            is GradeOutcome.Limited -> {
                dispatch(LessonAction.CheckFailed(stepId, CheckIssue.Refused(LessonRefusal.Limited(outcome.limit))))
                outcome
            }

            GradeOutcome.Failed -> {
                dispatch(LessonAction.CheckFailed(stepId))
                GradeOutcome.Failed
            }

            GradeOutcome.Obsolete -> {
                GradeOutcome.Obsolete
            }
        }
    }

    val practiceTakes = mutableMapOf<String, VoiceRecording>()

    fun deferPractice(stepId: String) {
        if (mutableState.value?.original != null) {
            dispatch(LessonAction.GoBack)
            return
        }
        if (mutableState.value?.phase != LessonPhase.Playing) return
        val visit = work
        dispatch(LessonAction.CheckStarted(stepId))
        viewModelScope.launch {
            if (submitPractice(stepId, LessonStepCheckInput.PracticeAction.DEFER, null, null, false) == null &&
                work === visit && mutableState.value?.currentStep?.id == stepId
            ) {
                dispatch(LessonAction.CheckFailed(stepId))
            }
        }
    }

    private fun LessonAnswer.photoAttempt(): UUID? {
        val photo = (this as? LessonAnswer.Activity)?.answer as? LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue ?: return null
        return UUID.fromString(
            photo.value.pathname
                .substringAfterLast("/sketch-")
                .removeSuffix(".jpg"),
        )
    }

    suspend fun uploadSketch(
        file: com.zoonk.android.feature.onboarding.PickedFile,
        stepId: String,
        reopened: String? = null,
    ): String? {
        val session = owner ?: return null
        if (session != sessions.current) return null
        val visit = work
        if (reopened == null) {
            activate()
            if (!awaitRun() || mutableState.value?.currentStep?.id != stepId) return null
        }
        val run = reopened?.let(UUID::fromString) ?: admittedRunId ?: return null
        val sketch = SketchUpload(runId = run, stepId = UUID.fromString(stepId))
        if (visit !== work || sessions.current != session) return null
        return store.api.uploadSketch(session, file, sketch)?.takeIf { visit === work && sessions.current == session }
    }

    suspend fun submitPractice(
        stepId: String,
        action: LessonStepCheckInput.PracticeAction?,
        reopened: String?,
        clip: VoiceRecording?,
        helped: Boolean,
        sketch: com.zoonk.api.models.LessonStepAnswerActivityAnswer? = null,
        attempt: UUID? = null,
        retrySketch: Boolean = false,
    ): LessonStepCheckResult? {
        val visitWork = work
        if (reopened == null) {
            activate()
            if (!awaitRun() || mutableState.value?.currentStep?.id != stepId) return null
        }
        val run = reopened?.let(UUID::fromString) ?: admittedRunId ?: return null
        val answer =
            LessonAnswer.Activity(
                sketch ?: com.zoonk.android.feature.activities
                    .assignmentAnswer(emptyMap()),
            )
        val input =
            LessonStepCheckInput(
                answer = answer.toApi() ?: return null,
                durationMs = clip?.durationMs ?: 0L,
                attemptId = answer.photoAttempt() ?: attempt ?: clip?.attemptId ?: UUID.randomUUID(),
                practiceAction = action,
                recording = clip?.let { android.util.Base64.encodeToString(it.audio, android.util.Base64.NO_WRAP) },
                runId = run,
                retryRound = if (retrySketch || (reopened == null && mutableState.value?.original != null)) 0L else null,
                timeZone = timeZone(),
                usedHelp = helped,
            )
        val response =
            (send(PendingCheck(stepId, input, answeredAt = Instant.fromEpochMilliseconds(now()))) as? CheckOutcome.Checked)?.result
                ?: return null
        if (visitWork !== work || sessions.current != owner) return null
        if (reopened == null && mutableState.value?.currentStep?.id == stepId) {
            if (response.practiceStatus == LessonStepCheckResult.PracticeStatus.DEFERRED && clip == null) {
                dispatch(if (mutableState.value?.original != null) LessonAction.GoBack else LessonAction.PracticeDeferred(stepId))
            } else if (response.readings is com.zoonk.api.models.ActivityReadings.ActivityReadingsSpeakValue) {
                if (clip != null) practiceTakes[stepId] = clip
                select(answer)
                dispatch(LessonAction.CheckResolved(stepId, response.toStepResult(null), counts = false))
            }
        }
        if (reopened != null && response.readings != null) store.lesson(lessonId).invalidate()
        return response
    }

    /**
     * Grades the answer in view: a guess reveals at once, the screens the device can grade show
     * their verdict at once and are recorded in the background, and the rest wait for the server.
     */
    fun check() {
        activate()
        restartFailed()
        val state = mutableState.value ?: return
        val step = state.currentStep ?: return
        val answer = state.answers[step.id] ?: return

        // A switch resumes from the server's answers, which a check still grading isn't among yet.
        if (state.phase != LessonPhase.Playing || scriptAsked != null) return
        if (step.practice != null && (state.bridge || !step.practiceReady(answer))) return
        firstAnswer()

        writeExampleLines()

        if (answer is LessonAnswer.Hook) {
            analytics.track(AnalyticsEvent.HookAnswered(state.lessonId))
            revealGuess(step, answer.optionId)?.let { dispatch(LessonAction.CheckResolved(step.id, it, counts = false)) }
            return
        }

        if (step.isMissedTry(answer)) {
            dispatch(LessonAction.TryMissed(step.id, StepResult(isCorrect = false)))
            return
        }

        val apiAnswer = answer.toApi() ?: return
        val attemptId = answer.photoAttempt() ?: unverdicted[step.id]?.takeIf { it.first == answer }?.second ?: UUID.randomUUID()
        val durationMs = state.answerDurationMs()
        val answeredAt = Instant.fromEpochMilliseconds(now())
        val local = if (state.original == null) gradeOnDevice(step, answer) else null
        if (local != null) {
            countActivity(step)
            dispatch(LessonAction.CheckResolved(step.id, local.copy(attemptId = attemptId.toString()), counts = true))
            val input =
                LessonStepCheckInput(
                    answer = apiAnswer,
                    durationMs = durationMs,
                    runId = admittedRunId ?: NO_RUN,
                    answeredAt = answeredAt.takeIf { admittedRunId == null },
                    attemptId = attemptId,
                    timeZone = timeZone(),
                    usedHelp = step.id in state.helped,
                )
            unsaved.getOrPut(step.id) { mutableListOf() } += PendingCheck(step.id, input, local.isCorrect, answeredAt)
            work.launch {
                keepUnsent()
                if (admittedRunId != null) saveScreen(step.id)
            }
            return
        }
        unverdicted[step.id] = answer to attemptId
        if (admittedRunId == null) {
            val input = LessonStepCheckInput(apiAnswer, durationMs, NO_RUN, attemptId = attemptId, timeZone = timeZone())
            ungraded[step.id] = PendingCheck(step.id, input, answeredAt = answeredAt)
            work.launch { keepUnsent() }
        }
        dispatch(LessonAction.CheckStarted(step.id))
        checksAwaitingRun.removeAll { it.isCompleted }
        checksAwaitingRun +=
            work.launch {
                if (!awaitRun()) {
                    dispatch(LessonAction.CheckFailed(step.id))
                    return@launch
                }
                val run = mutableState.value?.run as? LessonRun.Started ?: return@launch
                val input =
                    LessonStepCheckInput(
                        answer = apiAnswer,
                        durationMs = durationMs,
                        retryRound = state.original?.practiceRound,
                        runId = UUID.fromString(run.runId),
                        attemptId = attemptId,
                        timeZone = timeZone(),
                        usedHelp = step.id in state.helped,
                    )
                val pending = PendingCheck(step.id, input, answeredAt = answeredAt)
                if (mutableState.value?.currentStep?.id == step.id) gradeOnServer(step, pending, step.sentText(answer).orEmpty())
            }
    }

    /**
     * "I said it right" on the take in view: once the server takes it back, the lesson counts it neither way. The request goes
     * on after Continue, and the lesson's end waits for it.
     */
    fun disputeTake() {
        val held = heldTake ?: return
        val takes = takes ?: return
        val opened = work
        opened.launch(start = CoroutineStart.UNDISPATCHED) {
            disputes.dispute(held.dispute, takes) {
                if (work === opened && sessions.current == owner) dispatch(LessonAction.TakeDisputed(held.stepId))
            }
        }
    }

    /** "Send recording" under "Not counted": the take's own bytes, which Continue never waits for. */
    fun sendTakeRecording() {
        val held = heldTake ?: return
        val takes = takes ?: return
        work.launch { held.dispute.sendRecording(takes) }
    }

    fun exampleLine(stepId: String): Resource<String> = store.exampleLine(stepId)

    /**
     * Main's: the learner's first move writes the lesson's example lines, never its opening, and a
     * failed write isn't tried again. Every line is read again once the write settles, since its
     * response can be lost or built from memory that changed meanwhile.
     */
    private fun writeExampleLines() {
        val first = exampleLines().firstOrNull()?.first ?: return

        if (exampleLinesWrite != null) return

        exampleLinesWrite =
            work.launch {
                cache.request(invalidating = setOf(DataDomain.Allowance), shows = null) { session ->
                    if (session == owner) store.api.writeExampleLines(session, first)
                }
                exampleLines().forEach { (_, line) -> line.invalidate() }
                readExampleLines()
            }
    }

    /** Before its screen shows, so the screen already has the line it stays on. */
    private fun readExampleLines() = exampleLines().forEach { (_, line) -> work.launch { line.load() } }

    private fun exampleLines(): List<Pair<String, Resource<String>>> =
        lesson
            ?.steps
            .orEmpty()
            .filter { it.hasExampleLineSlot }
            .map { it.id to store.exampleLine(it.id) }

    /** Why the typed answer in view misses: it may run AI, so only on the learner's tap. */
    fun explainAnswer() {
        val state = mutableState.value ?: return
        val step = state.currentStep ?: return
        val answer = state.results[step.id]?.answerText ?: return

        if (mutableExplanations.value[step.id] == AnswerExplanation.Loading) return

        mutableExplanations.update { it + (step.id to AnswerExplanation.Loading) }
        work.launch {
            val explained =
                cache.request(invalidating = setOf(DataDomain.Allowance)) { session ->
                    if (session == owner) store.api.explainAnswer(session, step.id, answer) else null
                }
            val explanation =
                when (explained) {
                    is MutationResult.Done -> explained.value?.let(AnswerExplanation::Explained)
                    is MutationResult.Failed -> Limit.of(explained)?.let(AnswerExplanation::Refused) ?: AnswerExplanation.Failed
                    MutationResult.Obsolete -> null
                }
            mutableExplanations.update { if (explanation == null) it - step.id else it + (step.id to explanation) }
        }
    }

    private suspend fun admitStop(): Boolean {
        if (openStop == null || studySessionId != null) return true
        if (sessions.current != owner) return false
        val started = visit.number
        val result = openStop()
        if (sessions.current != owner || visit.number != started) return false
        when (result) {
            is MutationResult.Done -> {
                val route = (result.value as? StopStart.Open)?.route ?: AppRoute.Learn
                if (route is AppRoute.Lesson && route.lessonId == lessonId && route.sessionId != null) {
                    studySessionId = route.sessionId
                    return true
                }
                openElsewhere.send(started, route)
            }

            is MutationResult.Failed -> {
                failStart()
            }

            MutationResult.Obsolete -> {
                return false
            }
        }
        return false
    }

    private fun startRun() {
        if (!activated) return
        val opened = lesson ?: return
        val asked = visit.number
        startFailed = false
        mutableState.update { state -> state?.takeUnless { it.run is LessonRun.Refused } ?: state?.copy(run = LessonRun.Idle) }
        starting =
            work.launch {
                if (!admitStop()) return@launch
                // The run keeps the screens it starts with, and the copy shown on opening may predate a plan change or
                // a rewrite, so a stale one is read again first, as Apple's player does. Offline, the copy plays.
                val read = store.lesson(lessonId)
                val reading = async { read.load() }
                restoring?.join()
                sendUnsent()
                val pending = owner?.let { store.places.resend(drafts, it, lessonId) }
                val shownSaved = runStarting(lessonId)
                val outcome = start(runId = null)
                if (outcome !is StartOutcome.Started) reading.cancel()
                if (outcome == null) return@launch
                when (outcome) {
                    is StartOutcome.Started -> {
                        runClock(outcome.run)
                        val runId = outcome.run.runId
                        admittedRunId = runId
                        reading.await()
                        if (sessions.current != owner) return@launch
                        val lesson = (read.state.value.value as? LessonLoad.Ready)?.lesson?.takeUnless { hosted } ?: opened
                        val hasHeld = giveRun(runId, lesson)
                        val unstarted = unstartedPlace
                        startPlace(runId, lesson)
                        this@LessonPlayerViewModel.lesson = lesson
                        studySessionId = outcome.run.sessionId?.toString()
                        mutableEnding.value = LessonEnding(inSession = studySessionId != null)
                        val state = playFrom(lesson, outcome.run, pending?.get(runId), unstarted)
                        if (sessions.current != owner) return@launch
                        replay = outcome.run.replay
                        if (!hosted) runSaved = { shownSaved(outcome.run.saved) }
                        mutableState.value = state
                        leaveOutUnanswerable(opening = true)
                        if (hasHeld) sendUnsent()
                        followPictures()
                    }

                    StartOutcome.SetupRequired -> {
                        val goalId = startsForGoalId ?: activeGoalId()
                        openElsewhere.send(asked, goalId?.let { AppRoute.GoalSetup(it) } ?: AppRoute.Learn)
                    }

                    StartOutcome.Failed -> {
                        failStart()
                    }

                    is StartOutcome.Refused -> {
                        val current = mutableState.value ?: openingState(opened, now())
                        mutableState.value = reduce(current, LessonAction.RunRefused(outcome.refusal), now())
                    }
                }
            }
    }

    /** Only an answer that couldn't be saved says so; what the learner had before Android closed the app shows without the run. */
    private fun failStart() {
        startFailed = true
        hasUnsent = unsaved.values.any { it.isNotEmpty() }
        mutableState.update { it?.withSavedWork() }
        followPictures()
    }

    private fun restartFailed() {
        if (startFailed) retryStart()
    }

    /** Null when the session that opened the lesson isn't current anymore. */
    private suspend fun start(runId: String?): StartOutcome? {
        val shows = if (runId == null) ShownFailure.AnswersNotSent else ShownFailure.ChangeNotSaved
        val result =
            cache.request(invalidating = setOf(DataDomain.Allowance), shows = shows) { session ->
                if (session != owner) return@request null
                try {
                    StartOutcome.Started(store.api.start(session, lessonId, studySessionId, runId, startsForGoalId))
                } catch (e: ApiException) {
                    if (e.status == 409 && e.code == "SETUP_REQUIRED") {
                        StartOutcome.SetupRequired
                    } else {
                        e.toLessonRefusal()?.let(StartOutcome::Refused) ?: throw e
                    }
                }
            }

        return when (result) {
            is MutationResult.Done -> {
                result.value
            }

            is MutationResult.Failed -> {
                StartOutcome.Failed
            }

            MutationResult.Obsolete -> {
                null
            }
        }
    }

    private suspend fun playFrom(
        lesson: PlayableLesson,
        run: LibraryLessonRun,
        pending: LessonPlace? = null,
        unstarted: LessonPlace? = null,
    ): LessonPlayerState {
        val started = openedAt
        val cantWrite = owner?.let { choices.isChosen(it, TodayChoice.CantWrite) } == true
        val opening = openingState(lesson, started)
        val order = lesson.playedSteps.map(LessonStep::id)
        var state =
            mutableState.value?.takeUnless {
                it.run is LessonRun.Refused || it.steps.keys.filterNot(it.openerIds::contains) != order ||
                    // The words due can have changed since this copy was read; a learner already answering keeps their screen.
                    (!acted && it.openerIds.toList() != opening.openerIds.toList())
            }
                ?: opening
        val action = run.toStartedAction(heldAnswers(lesson), keepsScreen = acted)
        val place = run.place.withPendingPractice(pending, order).adding(unstarted, order)
        state = reduce(state, action.copy(workedStepIds = workedHere.toSet(), place = place), started)

        openedAt = started
        state = reduce(state, LessonAction.PicturesRead(emptyList(), openedAt), started)

        if (cantWrite) {
            state = reduce(state, LessonAction.SkipSkill(DaySkill.Writing, opening = true), started)
        }

        return state.withFirstAnswer(started).withSavedWork()
    }

    /**
     * After the server's answers rebuild the run, what the learner did and hadn't checked comes back on the screens the run
     * has no answer for, under the round it was saved in, when Android closed the app in the background; what they entered
     * on this visit stays. A screen the run answered moves past its saved round, so its canvas draws that answer instead of
     * the work saved there.
     */
    private fun LessonPlayerState.withSavedWork(): LessonPlayerState {
        val resumed = this
        val rounds = saved.get<Map<String, Int>>(ROUNDS).orEmpty().filterKeys { it !in workedHere }
        val revealed = saved.get<Map<String, Int>>(REVEALED).orEmpty()
        val answers =
            saved
                .get<Map<String, String>>(ANSWERS)
                .orEmpty()
                .mapValues { (_, json) ->
                    ApiJson.decodeFromString(LessonAnswer.serializer(), json)
                }.filterKeys { it !in workedHere }
        val unanswered = { id: String -> id !in resumed.results && id in resumed.steps && id !in resumed.revealed }
        val shown = revealed.filterKeys(unanswered)
        val edited = resumed.currentStep?.id?.let { it in answers && answers[it] != resumed.answers[it] } == true
        val runAnswered = resumed.results.keys - workedHere
        val savedRounds = rounds.filterKeys { id -> id != resumed.currentStep?.id || resumed.practiceWork.isEmpty() }
        return resumed.copy(
            answers = resumed.answers + answers.filterKeys(unanswered),
            missedTry = resumed.missedTry.takeUnless { edited },
            revealed = shown + resumed.revealed,
            drawnWork = saved.get<String>(DRAWN)?.let { ApiJson.decodeFromString(DRAWN_WORK, it) }.orEmpty() + resumed.drawnWork,
            rounds = resumed.rounds + savedRounds + runAnswered.associateWith { (rounds[it] ?: 0) + 1 },
        )
    }

    /** Main's and Apple's: the lesson is read again every few seconds until its pictures come or their wait ends. */
    suspend fun followDrawings() {
        repeat(15) {
            delay(PICTURE_POLL)
            if (sessions.current != owner) return
            store.lesson(lessonId).refresh()
        }
    }

    private fun followPictures() {
        if (picturesFollowed?.isActive != true) picturesFollowed = work.launch { followLatePictures() }
    }

    private suspend fun followLatePictures() {
        while (true) {
            val steps = mutableState.value?.steps?.values ?: return
            if (steps.none(LessonStep::imagePending)) return

            val isLastRead = steps.none { it.isWaitingForPicture(openedAt, now()) }
            if (!isLastRead) delay(PICTURE_POLL)

            val read = store.lesson(lessonId)
            read.refresh()
            val fresh = (read.state.value.value as? LessonLoad.Ready)?.lesson?.steps.orEmpty()
            if (sessions.current != owner) return
            dispatch(LessonAction.PicturesRead(fresh, openedAt))

            if (isLastRead) return
        }
    }

    private fun LessonPlayerState.withFirstAnswer(now: Long): LessonPlayerState {
        val optionId = firstAnswer ?: return this
        val first = currentStep ?: return this
        if (position != 0 || first.id != steps.keys.firstOrNull() || answers.isNotEmpty() || results.isNotEmpty() ||
            first.id in workedHere
        ) {
            return this
        }

        val check = first.content as? StepContent.Check
        if (check != null) {
            if (check.content.options.none { it.id == optionId }) return this
            return reduce(this, LessonAction.SelectAnswer(first.id, LessonAnswer.Check(optionId)), now)
        }

        val result = revealGuess(first, optionId) ?: return this
        val picked = reduce(this, LessonAction.SelectAnswer(first.id, LessonAnswer.Hook(optionId)), now)
        val reveal = LessonAction.CheckResolved(first.id, result, counts = false)
        return reduce(picked, reveal, now).recordPlace(picked, reveal)
    }

    private fun gradeOnServer(
        step: LessonStep,
        pending: PendingCheck,
        answerText: String,
    ) {
        dispatch(LessonAction.CheckStarted(step.id))
        work.launch {
            disputes.await()
            val timeout = if (step.kind == StepKind.SpokenAnswer) SPOKEN_TIMEOUT else TYPED_TIMEOUT
            when (val outcome = withTimeoutOrNull(timeout) { if (saveBeforeGrading(step)) send(pending) else CheckOutcome.Failed }) {
                is CheckOutcome.Checked -> {
                    if (outcome.result.practiceStatus == LessonStepCheckResult.PracticeStatus.DEFERRED) {
                        dispatch(if (pending.input.retryRound != null) LessonAction.GoBack else LessonAction.PracticeDeferred(step.id))
                        return@launch
                    }
                    val result = outcome.result.toStepResult(answerText)
                    unverdicted.remove(step.id)
                    forgetUngraded(step.id)
                    countActivity(step)
                    if (pending.input.retryRound != null && mutableState.value?.original == null) return@launch
                    dispatch(
                        LessonAction.CheckResolved(step.id, result, counts = pending.input.retryRound == null && outcome.result.checked),
                    )
                    resendUnsaved()
                }

                else -> {
                    dispatch(LessonAction.CheckFailed(step.id))
                }
            }
        }
    }

    /** A graded check of an activity, as main counts the ones it grades on the device. */
    private fun countActivity(step: LessonStep) {
        val activity = step.content as? StepContent.Activity ?: return
        analytics.track(AnalyticsEvent.ActivityUsed(lessonId, activity.frame.template))
    }

    private suspend fun saveBeforeGrading(step: LessonStep): Boolean {
        if (step.kind == StepKind.Reply && unsaved.isNotEmpty()) {
            val state = mutableState.value ?: return false
            for (earlier in step.earlierReplies(state.steps.values).values) {
                if (earlier.id in unsaved && !saveScreen(earlier.id)) return false
            }
        }
        return saveScreen(step.id)
    }

    /** Sends a screen's unsaved answers oldest first; false while one of them can't get through. */
    private suspend fun saveScreen(stepId: String): Boolean {
        var checked = false
        val saved =
            screenLocks.getOrPut(stepId, ::Mutex).withLock {
                val queue = unsaved[stepId] ?: return@withLock true

                while (queue.isNotEmpty()) {
                    val pending = queue.first().takeIf { it.isStarted } ?: return@withLock false
                    val outcome = send(pending)

                    if (outcome == CheckOutcome.Failed) {
                        if (sessions.current == owner) hasUnsent = true
                        return@withLock false
                    }
                    if (sessions.current != owner) return@withLock false
                    refusedSteps = if (outcome == CheckOutcome.Refused) refusedSteps + stepId else refusedSteps - stepId
                    if (outcome is CheckOutcome.Checked) {
                        checked = true
                        dispatch(LessonAction.CheckConfirmed(stepId, pending.attemptId, outcome.result.savedMistake))
                    }
                    queue.removeAt(0)
                    hasUnsent = hasUnsent && unsaved.values.any { it.isNotEmpty() }
                    keepUnsent()
                }

                unsaved.remove(stepId)
                true
            }
        if (checked) resendUnsaved()
        return saved
    }

    fun resendUnsaved() {
        sendClock()
        if (admittedRunId == null) return restartFailed()
        if (unsaved.isNotEmpty() && resending?.isActive != true) work.launch { sendUnsent() }
    }

    fun retryFailedFinish() {
        if (mutableState.value?.completion?.status == CompletionStatus.Failed) dispatch(LessonAction.CompletionRetried)
    }

    private suspend fun sendUnsent(): Boolean {
        resending?.takeIf { it.isActive }?.await()
        if (unsaved.isEmpty()) return true
        val pass =
            work.async(start = CoroutineStart.LAZY) {
                keepUnsent()
                unsaved.keys
                    .toList()
                    .map { async { saveScreen(it) } }
                    .awaitAll()
                    .all { it }
            }
        resending = pass
        return pass.await() && unsaved.isEmpty()
    }

    private suspend fun keepUnsent() {
        restoring?.join()
        writeUnsent()
    }

    private suspend fun writeUnsent() =
        unsentLock.withLock {
            val handle = unsentAnswers() ?: return@withLock
            val pending = unsaved.values.flatten() + ungraded.values

            if (pending.isEmpty()) {
                handle.remove()
            } else {
                handle.save(pending.map { UnsentAnswer(it.stepId, ApiJson.encodeToJsonElement(it.input), it.isCorrect, it.answeredAt) })
            }
        }

    private fun unsentAnswers(guestId: String? = null) =
        owner?.let {
            val key = "player.unsent.$lessonId"
            drafts.open(it, if (guestId == null) key else "guest.$guestId.$key", ListSerializer(UnsentAnswer.serializer()))
        }

    /** Gives the answers kept without a run the one the lesson's start gave; true when there were any. */
    private fun giveRun(
        runId: UUID,
        lesson: PlayableLesson,
    ): Boolean {
        forgetChanged(lesson)
        val hasHeld = unsaved.values.flatten().any { !it.isStarted }
        unsaved.values.forEach { checks ->
            checks.replaceAll { if (it.isStarted) it else it.copy(input = it.input.copy(runId = runId)) }
        }
        return hasHeld
    }

    private fun forgetUngraded(stepId: String) {
        if (ungraded.remove(stepId) != null) work.launch { keepUnsent() }
    }

    private fun forgetChanged(lesson: PlayableLesson) {
        val at = Instant.fromEpochMilliseconds(now())
        unsaved.values.forEach { checks -> checks.removeAll { !it.isStarted && !it.stillCounts(lesson, at) } }
        unsaved.values.removeAll { it.isEmpty() }
    }

    private suspend fun restoreWork(opened: PlayableLesson) {
        owner?.let {
            keptPlace = store.places.latest(drafts, it, lessonId)
            val order = opened.playedSteps.map(LessonStep::id)
            val places = store.places.unstarted(drafts, it, lessonId, opened.guestIds)
            unstartedPlace = places.fold(null as LessonPlace?) { all, place -> all.adding(place, order) }
        }
        val kept =
            unsentAnswers()
                ?.value
                ?.first()
                .orEmpty()
                .map { it.pending() }
                .toMutableList()
        val sources =
            (opened.guestRuns.values + opened.guestIds).toSet().mapNotNull { guestId ->
                val handle = unsentAnswers(guestId) ?: return@mapNotNull null
                val answers = handle.value.first() ?: return@mapNotNull null
                val remaining =
                    answers.filter { answer ->
                        val check = answer.pending()
                        val linked = !check.isStarted || opened.guestRuns[check.input.runId.toString()] == guestId
                        if (linked) kept += check
                        !linked
                    }
                suspend { handle.replace(answers, remaining.ifEmpty { null }) }
            }
        val written = kept.filter { !it.isStarted && it.isCorrect == null }
        kept -= written.toSet()
        written.filter { check -> opened.answerable.any { it.id == check.stepId } }.forEach { ungraded.putIfAbsent(it.stepId, it) }
        saved[ANSWERS] =
            HashMap(
                saved.get<Map<String, String>>(ANSWERS).orEmpty() +
                    ungraded.mapNotNull { (id, check) ->
                        savedJson(ApiJson, LessonAnswer.serializer(), check.input.answer.toLessonAnswer())?.let { id to it }
                    },
            )
        val queued = unsaved.values.flatten().mapTo(mutableSetOf(), PendingCheck::attemptId)
        if (sources.isNotEmpty()) kept.sortBy { it.answeredAt }
        val earlier = kept.filter { queued.add(it.attemptId) }.groupBy { it.stepId }
        earlier.forEach { (stepId, checks) -> unsaved.getOrPut(stepId) { mutableListOf() }.addAll(0, checks) }
        if (kept.isEmpty() && written.isEmpty()) return
        forgetChanged(opened)
        writeUnsent()
        sources.forEach { it() }
    }

    private fun UnsentAnswer.pending() = PendingCheck(stepId, ApiJson.decodeFromJsonElement(input), isCorrect, answeredAt)

    private fun markStarted(recorded: Boolean) = listOfNotNull(lessonStarted?.takeIf { recorded }?.replacing(true))

    private suspend fun awaitRun(): Boolean {
        if (!activated) return false
        restartFailed()
        starting?.join()
        return sessions.current == owner && mutableState.value?.run is LessonRun.Started
    }

    private suspend fun send(pending: PendingCheck): CheckOutcome {
        disputes.await()
        val result =
            cache.mutate(
                replacing = { markStarted(recorded = (it as? CheckOutcome.Checked)?.result?.checked == true) },
                shows = ShownFailure.AnswersNotSent,
            ) { session ->
                if (session != owner) return@mutate CheckOutcome.Failed
                try {
                    CheckOutcome.Checked(store.api.check(session, pending.stepId, pending.input))
                } catch (e: ApiException) {
                    if (e.status !in REFUSED_CHECK_STATUSES) throw e
                    // A finished run is expected; an answer that doesn't fit its screen is this app's to fix.
                    if (e.status != RUN_FINISHED) ShownFailures.report(ShownFailure.AnswersNotSent, e)
                    CheckOutcome.Refused
                }
            }

        val outcome = (result as? MutationResult.Done)?.value ?: CheckOutcome.Failed
        if (outcome is CheckOutcome.Checked && pending.stepId in mutableState.value?.openerIds.orEmpty()) {
            store.openerAnswered(lessonId, pending.stepId)
        }
        return outcome
    }

    /** This visit to the lesson: "Not now" on its end's offer that fails says so only on it. */
    val visit = Visit()
    val openElsewhere = visit.outcome<AppRoute>()
    val soundSaveFailed = visit.outcome<Unit>()

    private val offerFailure = visit.outcome<Unit>()

    /** "Not now" on the lesson end's offer to check the learner's level didn't save on this visit. */
    val offerFailed get() = offerFailure.value != null

    /** The learner said "Not now" to the lesson end's offer, which waits until something new happens. */
    var offerDismissed by mutableStateOf(false)
        private set

    var dismissingOffer by mutableStateOf(false)
        private set

    fun dismissOffer() {
        val runId = (mutableState.value?.run as? LessonRun.Started)?.runId ?: return
        if (dismissingOffer) return
        dismissingOffer = true
        offerFailure.clear()
        val asked = visit.number
        viewModelScope.launch {
            when (cache.mutate { session -> store.api.dismissPlacementOffer(session, lessonId, runId) }) {
                is MutationResult.Done -> {
                    offerDismissed = true
                }

                is MutationResult.Failed -> {
                    offerFailure.send(asked, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            dismissingOffer = false
        }
    }

    /** Lesson 1's "See plan" is counting the plan seen. */
    var seeingPlan by mutableStateOf(false)
        private set

    /** Where "See plan" leads once counted: the plan's reveal, with a mission it finished over it. */
    val planSeen = visit.outcome<PlanSeen>()

    private val planSeenFailure = visit.outcome<Unit>()

    val seePlanFailed get() = planSeenFailure.value != null

    /**
     * Lesson 1's "See plan": with the plan ready it counts the first mission's last step, so a mission it finishes plays
     * before the plan; while the plan is built it leads to its wait, whose own "See plan" counts it.
     */
    fun seePlan(
        goalId: String,
        planReady: Boolean,
    ) {
        if (seeingPlan) return
        val asked = visit.number
        val mark = markPlanRevealed
        if (!planReady || mark == null) {
            planSeen.send(asked, PlanSeen(AppRoute.GoalSetup(goalId)))
            return
        }
        seeingPlan = true
        planSeenFailure.clear()
        viewModelScope.launch {
            when (val marked = mark(goalId)) {
                is WriteOutcome.Done -> planSeen.send(asked, PlanSeen(AppRoute.GoalSetup(goalId, reveal = true), marked.value))
                WriteOutcome.Obsolete -> Unit
                else -> planSeenFailure.send(asked, Unit)
            }
            seeingPlan = false
        }
    }

    private fun saveCompletion() {
        if (completing?.isActive != true) completing = work.launch { complete() }
    }

    private suspend fun complete() {
        if (!awaitRun()) {
            dispatch(LessonAction.CompletionFailed)
            return
        }
        checksAwaitingRun.toList().forEach { it.join() }
        disputes.await()
        val allSaved = sendUnsent()
        // The run's study time counts up to its clock's latest transition, so that lands first.
        flushClock()
        val state = mutableState.value ?: return
        val runId = (state.run as? LessonRun.Started)?.runId

        if (!allSaved || runId == null) {
            dispatch(LessonAction.CompletionFailed)
            return
        }

        val result =
            cache.mutate(
                invalidating = setOf(DataDomain.UserProgress, DataDomain.LearnerModel, DataDomain.Goals, DataDomain.UserSession),
            ) { session ->
                if (session != owner) return@mutate null
                try {
                    CompletionOutcome.Completed(
                        store.api.complete(
                            session,
                            lessonId,
                            runId,
                            state.skippedWritingStepIds.filterNot(state.openerIds::contains),
                            state.unplayableStepIds,
                        ),
                    )
                } catch (e: ApiException) {
                    if (e.status == UNPROCESSABLE) CompletionOutcome.Incomplete else throw e
                }
            }

        when (val outcome = (result as? MutationResult.Done)?.value) {
            is CompletionOutcome.Completed -> {
                // The run ended, so its clock sends nothing more.
                clock = null
                readEnding()
                dispatch(LessonAction.CompletionSaved(outcome.completion))
                ratings?.lessonFinished()
            }

            CompletionOutcome.Incomplete -> {
                resync(runId)
            }

            null -> {
                if (result is MutationResult.Failed) dispatch(LessonAction.CompletionFailed)
            }
        }
    }

    /** The server's answers say which screen to go back to; a late picture may have brought its question back. */
    private suspend fun resync(runId: String) {
        val restarted = start(runId) as? StartOutcome.Started

        if (restarted == null || restarted.run.runId.toString() != runId) {
            dispatch(LessonAction.CompletionFailed)
            return
        }

        runClock(restarted.run)

        val read = store.lesson(lessonId)
        read.refresh()
        val pictures = ((read.state.value.value as? LessonLoad.Ready)?.lesson?.steps).orEmpty().pictures()
        val run = restarted.run

        dispatch(
            LessonAction.RunResynced(
                runId = run.runId.toString(),
                answers = run.answers.map(LibraryLessonRunAnswer::toRunAnswer),
                optionalStepIds = run.optionalStepIds.orEmpty().map(UUID::toString),
                pictures = pictures,
                place = run.place,
            ),
        )
    }

    /**
     * A guest's lesson from the catalog ([endsAsGuest]) ends with where it fits and "Build my plan"; a chapter's
     * lesson with its next one, unless the learner had already finished it and came back to review.
     */
    private suspend fun readEnding() {
        val session = owner ?: return

        if (studySessionId != null) return

        val ending =
            try {
                if (endsAsGuest()) {
                    LessonEnding(guest = true, fit = store.api.fit(session, lessonId), tried = tried)
                } else {
                    LessonEnding(nextLessonId = lesson?.chapterId?.takeUnless { replay }?.let { nextLessonIn(it) })
                }
            } catch (e: ApiException) {
                LessonEnding(guest = endsAsGuest(), tried = tried)
            }

        if (sessions.current == session) mutableEnding.value = ending
    }

    private suspend fun nextLessonIn(chapterId: String): String? {
        val goalId = activeGoalId() ?: return null
        val lessons = chapters?.lessons(ChapterKey(UUID.fromString(goalId), UUID.fromString(chapterId))) ?: return null
        return nextPlannedLesson(lessons, lessonId)?.lessonId?.toString()
    }

    /** The work for one learner's run, cancelled when another session opens the lesson. */
    private fun openScope() = CoroutineScope(viewModelScope.coroutineContext + SupervisorJob(viewModelScope.coroutineContext.job))

    private fun LessonPlayerState.answerDurationMs() = (now() - stepStartedAt).coerceIn(0, MAX_ANSWER_DURATION_MS)

    private companion object {
        val TYPED_TIMEOUT = 45.seconds
        val PICTURE_POLL = 4.seconds
        val SPOKEN_TIMEOUT = 60.seconds
        const val MAX_ANSWER_DURATION_MS = 3_600_000L
        const val UNPROCESSABLE = 422
        const val RUN_FINISHED = 409
        val REFUSED_CHECK_STATUSES = setOf(400, 404, RUN_FINISHED, 422)
        const val ROUNDS = "rounds"
        const val REVEALED = "revealed"
        const val ANSWERS = "answers"
        const val DRAWN = "drawn"
        val DRAWN_WORK = MapSerializer(String.serializer(), DrawnWork.serializer())
        const val SHOWN_SCRIPT = "shownScript"
    }
}

private fun LibraryLessonRun.toStartedAction(
    heldAnswers: List<RunAnswer>,
    keepsScreen: Boolean,
) = LessonAction.RunStarted(
    runId = runId.toString(),
    answers = answers.map(LibraryLessonRunAnswer::toRunAnswer),
    hyperdrive = HyperdriveStart(hyperdrive.knownStepIds.map(UUID::toString).toSet(), hyperdrive.streak.toInt()),
    startedAt = startedAt,
    optionalStepIds = optionalStepIds.orEmpty().map(UUID::toString),
    heldAnswers = heldAnswers,
    keepsScreen = keepsScreen,
)

/** A recording saves no answer; one this build can't read keeps its verdict without the pick. */
private fun LibraryLessonRunAnswer.toRunAnswer() =
    RunAnswer(
        stepId.toString(),
        isCorrect,
        answeredAt,
        answer?.toLessonAnswer(),
        result.toStepResult(isRecording = answer == null),
        counted,
    )

private fun List<LessonStep>.pictures(): Map<String, StepImage> = mapNotNull { step -> step.image?.let { step.id to it } }.toMap()

/** Where lesson 1's "See plan" leads, and the missions counting it finished, played over it. */
class PlanSeen(
    val route: AppRoute,
    val missions: OnboardingMissions? = null,
)
