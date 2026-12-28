package com.zoonk.android.feature.mock.runner

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.WritingWaits
import com.zoonk.android.data.Written
import com.zoonk.android.data.recode
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.isMulti
import com.zoonk.api.ApiJson
import com.zoonk.api.models.MockAnswer
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockExamCurrent
import com.zoonk.api.models.MockExamCurrentPlaysInner
import com.zoonk.api.models.MockExamCurrentQuestionsInner
import com.zoonk.api.models.MockExamSectionsInner
import com.zoonk.api.models.WritingPromptOutput
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.util.UUID
import kotlin.time.Clock
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource

data class MockQuestion(
    val question: Question,
    val number: Int,
    val essay: Boolean,
    /** A written test's question: its line limit, counted as the answer is typed. */
    val writing: WritingPromptOutput? = null,
) {
    val itemId: String get() = question.itemId
}

/** An essay is long typed text to the question kit, which has no essays. */
fun MockExamCurrentQuestionsInner.toMockQuestion(): MockQuestion {
    val essay = format == MockExamCurrentQuestionsInner.Format.ESSAY
    val json = ApiJson.encodeToJsonElement(MockExamCurrentQuestionsInner.serializer(), this).jsonObject
    val question =
        ApiJson.decodeFromJsonElement<Question>(
            JsonObject(json + ("format" to JsonPrimitive(if (essay) "typed" else format.value))),
        )
    return MockQuestion(question, number.toInt(), essay, writing)
}

enum class MockStep { Submit, EndBreak, StartSpeaking, Finish }

enum class EssayGrading { Idle, Grading, Failed }

/** The running mock as the learner sees it; [view] is the mock as the server last answered. */
data class MockRun(
    val view: MockExam,
    val questions: List<MockQuestion>,
    val position: Int,
    val reached: Int,
    val drafts: Map<String, MockDraft>,
    /** The questions a forward-only section's review changed, each charged once. */
    val changed: Set<Int>,
    val timeUp: Boolean,
    val busy: MockStep? = null,
    val error: Boolean = false,
    val slow: Boolean = false,
    val storedDrafts: Map<String, MockDraft> = drafts,
    val failedDrafts: Map<String, MockDraft> = emptyMap(),
) {
    val pending: Boolean get() = busy != null
    val question: MockQuestion? get() = questions.getOrNull(position)
    val counts: SectionCounts get() = sectionCounts(questions, drafts, ::isCountedAsAnswered)
    val moves: SectionMoves =
        SectionMoves.of(
            navigation = currentSection?.navigation,
            answered = drafts[question?.itemId].isAnswered,
            position = position,
            reached = reached,
            total = questions.size,
            changed = changed,
            changesLeft =
                view.current?.changesLeft?.toInt()?.let {
                    (
                        it -
                            (
                                changed -
                                    view.chargedPositions(
                                        questions,
                                    )
                            ).size
                    ).coerceAtLeast(0)
                },
        )

    fun isCountedAsAnswered(itemId: String): Boolean {
        val draft = drafts[itemId]
        return draft.isAnswered && (draft?.answer != failedDrafts[itemId]?.answer || draft?.answer == storedDrafts[itemId]?.answer)
    }

    val isLastSection: Boolean get() = view.sections.lastOrNull()?.status == MockExamSectionsInner.Status.CURRENT
    val currentSection: MockExamSectionsInner? get() = view.sections.firstOrNull { it.status == MockExamSectionsInner.Status.CURRENT }

    fun played(setId: String): Int =
        view.current
            ?.plays
            ?.firstOrNull { it.setId.toString() == setId }
            ?.played
            ?.toInt() ?: 0
}

/**
 * Main's `useMockRunner` and `useMockDrafts`: one question at a time, answers saved in order as
 * they're given (typed ones after a pause), the time spent on each, the ones marked not sure, the section's moves and
 * its clocks, and the steps that hand in, end a break, start speaking or grade it. Nothing here
 * says whether an answer is right.
 */
class MockRunnerViewModel(
    private val store: MockRunStore,
    private val sessions: SessionSource,
    private val blockId: String,
    opened: OpenedMock,
    private val reread: suspend () -> Unit,
    writingWaits: WritingWaits,
    private val clock: Clock = Clock.System,
    private val time: TimeSource = TimeSource.Monotonic,
) : ViewModel() {
    private val owner: AuthenticatedSession? = sessions.current
    private val unsent = owner?.let { store.unsent(it, blockId) }
    private val queue = MockSaveQueue(scope = store.saveScope, send = ::send, onPendingChange = ::keepOnDevice)
    private var questionTimeUp = isLastQuestionExpired(opened.view)
    private val kept = opened.keptHere
    private val run = MutableStateFlow(start(opened.view, kept))
    private var shown: Pair<String, TimeMark>? = null
    private var unsavedText: MockDraft? = null
    private var textSave: Job? = null
    private var sectionClock: Job? = null
    private var lastRead = opened.view
    private var heldRead: MockExam? = null
    private var timedOutDuringStep = false
    private var away = false
    private var left = false
    private val grading = MutableStateFlow(EssayGrading.Idle)
    private var rereads: Job? = null

    /** When this screen first saw the mock still settling, which reads it often at first. */
    private var unsettledSince: TimeMark? = null

    /** When this device handed the mock in: a settlement still pending a moment later is woken once. */
    private var handedInHere: TimeMark? = null
    private var wokenUp = false

    val state: StateFlow<MockRun> = run.asStateFlow()

    /** A result opened finished and settled was seen before, so it never celebrates again. */
    val openedFinished: Boolean = opened.view.status == MockExam.Status.FINISHED && !opened.view.settling
    val saveStatus: StateFlow<DraftSaveStatus> = queue.status
    val essayGrading: StateFlow<EssayGrading> = grading.asStateFlow()

    /** Main's `useSpeakingStart`: a paper that isn't written yet is waited on, then the part starts again. */
    val speakingPaper = writingWaits.create(GenerationKind.SpeakingPaper, viewModelScope)

    init {
        enter(opened.view, kept)
    }

    fun answer(answer: Answer?) {
        val question = run.value.question ?: return
        val saved = answer.takeUnless { it == Answer.DontKnow }
        if (!canAnswer(saved)) return
        val draft = withTimeSpent(question.itemId).copy(answer = saved, blankPicked = answer == Answer.DontKnow)
        persist(draft.nextEdit())
    }

    /** The question's [index]th option, tapped or by its number key: picks toggle, and a single pick tapped again clears unless an answer is required. */
    fun pickOption(index: Int) {
        val current = run.value
        val question = current.question ?: return
        if (index !in
            question.question.options
                .orEmpty()
                .indices
        ) {
            return
        }
        val saved = current.drafts[question.itemId]?.answer
        if (question.question.select.isMulti) {
            val picks = (saved as? Answer.Choices)?.indexes.orEmpty()
            val next = if (index in picks) picks - index else picks + index
            answer(if (next.isEmpty()) null else Answer.Choices(next))
            return
        }
        val option = Answer.Choice(index)
        val picked = saved == option
        if (!(picked && current.moves.mustAnswer)) answer(if (picked) null else option)
    }

    /** A typed answer: kept on the device as it's typed, and sent once typing pauses, as main does. */
    fun write(answer: Answer?) {
        val question = run.value.question ?: return
        if (!canAnswer(answer)) return
        val draft = (run.value.drafts[question.itemId] ?: MockDraft(question.itemId)).copy(answer = answer).nextEdit()
        run.update { it.copy(drafts = it.drafts + (draft.itemId to draft)) }
        unsavedText = draft
        keepOnDevice()
        textSave?.cancel()
        textSave =
            viewModelScope.launch {
                delay(TEXT_SAVE_DELAY)
                saveText()
            }
    }

    fun toggleUnsure() {
        val current = run.value
        val question = current.question ?: return
        if (current.pending || current.timeUp) return
        val draft = withTimeSpent(question.itemId)
        persist(draft.copy(unsure = !draft.unsure).nextEdit())
    }

    fun go(target: Int) = move(target, timedOut = false)

    /** The question's own clock ran out: the next one opens, or the section's time is up after the last. */
    fun timeOutQuestion() = move(run.value.position + 1, timedOut = true)

    fun retrySaves() = queue.retryNow()

    override fun onCleared() {
        left = true
        queue.finish()
    }

    private var leavingOn: Int? = null

    /** This visit to the mock: [leave]'s close shows only on it. */
    val visit = Visit { speakingPaper.clear() }

    /** [leave]'s close, once its answers went out, while the visit that asked lasts. */
    val closed = visit.outcome<Unit>()

    /**
     * Leaving waits at most a few seconds for answers going out, so the close action always leaves, even offline.
     * Pressed again while they go out, it still closes only the mock; a visit that ended before they went out closes
     * nothing, and the next one can leave again.
     */
    fun leave() {
        val started = visit.number
        if (leavingOn == started) return
        leavingOn = started
        viewModelScope.launch {
            run.value.question?.let { leaveQuestion(it.itemId) }
            saveText()
            queue.retryNow()
            withTimeoutOrNull(LEAVE_WAIT) { queue.idle() }
            closed.send(started, Unit)
        }
    }

    /**
     * A play the server counted, or not; false stops the recording: none were left. The count goes
     * on when the recording leaves the screen, since its sound already started.
     */
    suspend fun play(setId: String): Boolean =
        viewModelScope
            .async {
                when (val result = store.play(blockId, setId)) {
                    is MutationResult.Done -> {
                        when (val outcome = result.value) {
                            is PlayOutcome.Counted -> {
                                run.update { it.copy(view = it.view.withPlayed(setId, outcome.played)) }
                                true
                            }

                            PlayOutcome.UsedUp -> {
                                run.update { it.copy(view = it.view.withPlayed(setId, Int.MAX_VALUE)) }
                                false
                            }
                        }
                    }

                    // One the server couldn't count keeps playing, counted here.
                    is MutationResult.Failed, MutationResult.Obsolete -> {
                        run.update { it.copy(view = it.view.withPlayed(setId, it.played(setId) + 1)) }
                        true
                    }
                }
            }.await()

    fun submitSection() =
        step(MockStep.Submit) {
            store.submitSection(
                blockId,
                run.value.view.current
                    ?.section
                    ?.toInt() ?: 0,
            )
        }

    fun endBreak() = step(MockStep.EndBreak) { store.endBreak(blockId) }

    fun startSpeaking() = startSpeaking(visit.number)

    private fun startSpeaking(asked: Int) {
        step(MockStep.StartSpeaking) {
            val started =
                try {
                    store.startSpeaking(blockId)
                } catch (e: CancellationException) {
                    speakingPaper.clear()
                    throw e
                }
            if (asked != visit.number) return@step null
            when (started) {
                is MutationResult.Done -> {
                    val written = started.value
                    when (speakingPaper.answered((written as? Written.Writing)?.generationId) { startSpeaking(asked) }) {
                        ContentWritingWait.Answer.Proceed -> MutationResult.Done((written as Written.Ready).value)
                        ContentWritingWait.Answer.Waiting -> null
                        ContentWritingWait.Answer.Failed -> MutationResult.Failed(ApiError.Unavailable)
                    }
                }

                is MutationResult.Failed -> {
                    speakingPaper.clear()
                    started
                }

                MutationResult.Obsolete -> {
                    speakingPaper.clear()
                    MutationResult.Obsolete
                }
            }
        }
    }

    fun finish() = step(MockStep.Finish) { store.finish(blockId) }

    /**
     * As main's runner: while essays grade, the mock is read again every 3 s; while what it earned is still being
     * recorded, every second at first, then every 3 s. A settlement still pending a moment after this device handed it
     * in, or after the screen opened on it, gets one more finish, which starts it again if its start was lost.
     */
    private fun follow() {
        if (away) return
        val view = run.value.view
        if (view.gradingEssays) grading.value = EssayGrading.Grading
        if (!view.gradingEssays && !view.unsettled) return
        if (rereads?.isActive == true) return
        rereads =
            viewModelScope.launch {
                while (sessions.current == owner) {
                    val now = run.value.view
                    if (!now.gradingEssays && !now.unsettled) break
                    val early = now.unsettled && (unsettledSince?.elapsedNow() ?: Duration.ZERO) < OFTEN_FOR
                    delay(if (early) OFTEN else REREAD)
                    if (wakeUpDue()) wakeUp() else reread()
                }
            }
    }

    /** Pending a few seconds after this device handed it in, or after the screen opened on it. */
    private fun wakeUpDue(): Boolean {
        val since = handedInHere ?: unsettledSince ?: return false
        return !wokenUp && run.value.view.unsettled && since.elapsedNow() >= WAKE_UP_AFTER
    }

    private suspend fun wakeUp() {
        wokenUp = true
        (store.finish(blockId) as? MutationResult.Done)?.value?.let(::show)
    }

    fun gradeEssays() {
        if (grading.value == EssayGrading.Grading) return
        grading.value = EssayGrading.Grading
        viewModelScope.launch {
            val result = withTimeoutOrNull(ESSAY_GRADING_TIMEOUT) { store.gradeEssays(blockId) }
            val graded = (result as? MutationResult.Done)?.value
            if (graded != null) reset(graded)
            grading.value =
                when {
                    graded != null -> EssayGrading.Idle
                    result == MutationResult.Obsolete -> EssayGrading.Idle
                    else -> EssayGrading.Failed
                }
        }
    }

    /**
     * Back on screen, the clocks catch up with the time away, and the mock is read again where it
     * may have moved on: a call that finished a speaking task, or a deadline long past. Never hands
     * it in.
     */
    fun onStart() {
        if (!away) return
        away = false
        follow()
        watchDeadline(run.value.view)
        val current = run.value.view.current ?: return
        val abandoned = clock.now() > current.deadline + ABANDONMENT_DELAY
        if (current.kind == MockExamCurrent.Kind.SPEAKING || abandoned) viewModelScope.launch { reread() }
    }

    /** Off screen, what's typed reaches the disk now rather than after the pause. */
    fun onStop() {
        away = true
        rereads?.cancel()
        viewModelScope.launch { unsent?.flush() }
    }

    /**
     * A read of the mock while it's open. As main's runner, it moves the run only where the mock
     * moved on without it (expired, a step on another device) or where the run holds no answers
     * (a break, speaking); the answers being given stay as they are. A read during a step waits
     * for the step to fail.
     */
    fun show(read: MockExam) {
        if (read == lastRead) return
        lastRead = read
        if (run.value.pending) {
            heldRead = read
            return
        }
        if (movedOn(read)) reset(read)
    }

    private fun movedOn(read: MockExam): Boolean {
        val view = run.value.view
        val place = { mock: MockExam -> Triple(mock.status, mock.current?.section, mock.current?.kind) }
        return read != view && (run.value.questions.isEmpty() || place(read) != place(view))
    }

    /** [request] answers null while it waits on a run writing what it needs. */
    private fun step(
        kind: MockStep,
        request: suspend () -> MutationResult<MockExam?>?,
    ) {
        if (run.value.pending) return
        val refusals = queue.refusals
        val before = run.value.view
        run.value.question?.let { leaveQuestion(it.itemId) }
        run.update { it.copy(busy = kind, error = false) }
        viewModelScope.launch {
            val slow = launch { delay(SLOW_AFTER).also { run.update { it.copy(slow = true) } } }
            val answered =
                withTimeoutOrNull(STEP_TIMEOUT) {
                    saveText()
                    queue.retryNow()
                    queue.idle()
                    if (queue.refusals != refusals) null else Answered(request())
                }
            slow.cancel()
            if (answered != null && answered.result == null) return@launch run.update { it.copy(busy = null, slow = false) }
            val result = answered?.result
            val next = (result as? MutationResult.Done)?.value
            run.update {
                it.copy(
                    busy = null,
                    slow = false,
                    error = next == null && result !is MutationResult.Obsolete && queue.refusals == refusals,
                )
            }
            if (next == null) return@launch afterFailedStep()
            handedIn(before, kind, next)
            reset(next)
        }
    }

    /** A hand-in starts the wait for what it earned; "See result" pressed while it waits is its one wake-up. */
    private fun handedIn(
        before: MockExam,
        kind: MockStep,
        next: MockExam,
    ) {
        if (before.unsettled && kind == MockStep.Finish) wokenUp = true
        if (!before.unsettled && next.unsettled && handedInHere == null) handedInHere = time.markNow()
    }

    /** A step that didn't go through leaves the question on screen, unless a read meanwhile moved the mock on or its clock ran out. */
    private fun afterFailedStep() {
        val read = heldRead
        heldRead = null
        if (read != null && movedOn(read)) return reset(read)
        syncShown()
        if (timedOutDuringStep) {
            timedOutDuringStep = false
            timeOutQuestion()
        }
    }

    private fun reset(next: MockExam) {
        shown = null
        questionTimeUp = false
        timedOutDuringStep = false
        heldRead = null
        textSave?.cancel()
        unsavedText = null
        queue.forgetRefusals()
        val was = run.value.view
        if (was.gradingEssays && !next.gradingEssays) {
            grading.value = EssayGrading.Idle
            store.gradesReceived()
        }
        if (was.unsettled && !next.unsettled) store.settled()
        run.value = start(next)
        enter(next, kept = emptyList())
    }

    /** Starts on a mock as read: what the device kept goes out before anything else, then the clocks and the question on screen. */
    private fun enter(
        view: MockExam,
        kept: List<MockDraft>,
    ) {
        if (view.status in CLOSED) {
            unsettledSince = if (view.unsettled) unsettledSince ?: time.markNow() else null
            follow()
            viewModelScope.launch { unsent?.remove() }
            return
        }
        kept.forEach(queue::add)
        watchDeadline(view)
        syncShown()
    }

    private fun start(
        view: MockExam,
        kept: List<MockDraft> = emptyList(),
    ): MockRun {
        val questions =
            view.current
                ?.questions
                .orEmpty()
                .map { it.toMockQuestion() }
        val resume = view.current?.resume?.toInt() ?: 0
        val storedDrafts =
            view.current?.drafts.orEmpty().associate {
                it.itemId.toString() to
                    MockDraft(it.itemId.toString(), it.answer?.toAnswer(), it.durationMs, it.flagged, it.revision?.toString())
            }
        val deadline = view.current?.deadline
        val stored =
            MockRun(
                view = view,
                questions = questions,
                position = resume,
                reached = resume,
                drafts = storedDrafts,
                failedDrafts = kept.associateBy(MockDraft::itemId),
                changed = view.chargedPositions(questions),
                timeUp = (deadline != null && clock.now() >= deadline) || questionTimeUp,
            )
        val replayed = kept.fold(stored) { run, draft -> run.replaying(draft) }
        return replayed.copy(position = if (replayed.moves.forwardOnly) replayed.reached else resume)
    }

    private fun move(
        target: Int,
        timedOut: Boolean,
    ) {
        val current = run.value
        if (current.timeUp || (timedOut && current.moves.itemSeconds == null)) return
        if (current.pending) {
            timedOutDuringStep = timedOutDuringStep || timedOut
            return
        }
        if (timedOut && target == current.questions.size) {
            questionTimeUp = true
            setTimeUp()
            return
        }
        if (!(if (timedOut) current.moves.canOpenAfterTimeout(target) else current.moves.canOpen(target))) return
        current.question?.takeIf { target != current.position }?.let { leaveQuestion(it.itemId) }
        run.update { it.copy(position = target, reached = maxOf(it.reached, target)) }
        syncShown()
    }

    private fun canAnswer(next: Answer?): Boolean {
        val current = run.value
        val question = current.question ?: return false
        if (current.pending || current.timeUp) return false
        val changed = current.moves.changedAfter(current.drafts[question.itemId]?.answer, next) ?: return false
        run.update { it.copy(changed = changed) }
        return true
    }

    /** What isn't stored yet stays on the device, typing included, so a closed app sends it the next time the mock opens. */
    private fun keepOnDevice() {
        if (left) return
        unsent?.saveDebounced((queue.pending + listOfNotNull(unsavedText)).associateBy(MockDraft::itemId).values.toList())
    }

    /** A draft holds the text typed so far, so the save typing left waiting is dropped, not sent after it. */
    private fun persist(draft: MockDraft) {
        if (unsavedText?.itemId == draft.itemId) unsavedText = null
        run.update { it.copy(drafts = it.drafts + (draft.itemId to draft)) }
        queue.add(draft)
    }

    private fun saveText() {
        textSave?.cancel()
        textSave = null
        val draft = unsavedText ?: return
        unsavedText = null
        persist(draft)
    }

    /** A question's time so far: what its draft saved, and the current visit while it's on screen. */
    fun timeOnQuestionMs(itemId: String): Long {
        val saved = run.value.drafts[itemId]?.durationMs ?: 0L
        val visit = shown?.takeIf { it.first == itemId }?.second?.elapsedNow() ?: Duration.ZERO
        return saved + visit.inWholeMilliseconds
    }

    private fun withTimeSpent(itemId: String): MockDraft {
        val current = run.value
        val draft = current.drafts[itemId] ?: MockDraft(itemId)
        val since = shown?.takeIf { it.first == itemId }?.second
        shown = itemId to time.markNow()
        val afterDeadline = current.view.current?.let { (clock.now() - it.deadline).coerceAtLeast(Duration.ZERO) } ?: Duration.ZERO
        val elapsed = ((since?.elapsedNow() ?: Duration.ZERO) - afterDeadline).inWholeMilliseconds.coerceAtLeast(0)
        val limit = if (current.question?.essay == true) 86_400_000L else 3_600_000L
        return draft.copy(durationMs = (draft.durationMs + elapsed).coerceAtMost(limit))
    }

    private fun leaveQuestion(itemId: String) {
        if (shown?.first != itemId) return
        val canSaveTime =
            run.value.view.current
                ?.let { clock.now() <= it.deadline + ANSWER_DEADLINE_GRACE } ?: true
        val shouldSave = unsavedText != null || (canSaveTime && !queue.wasRefused(itemId))
        unsavedText = null
        saveText()
        if (shouldSave) persist(withTimeSpent(itemId).nextEdit())
        shown = null
    }

    /** Starts the clock on the question on screen; a forward-only section saves it as visited. */
    private fun syncShown() {
        val current = run.value
        val question = current.question
        if (current.timeUp || question == null) {
            question?.let { leaveQuestion(it.itemId) }
            return
        }
        shown = question.itemId to time.markNow()
        if (current.moves.forwardOnly && question.itemId !in current.drafts) persist(MockDraft(question.itemId).nextEdit())
    }

    private fun watchDeadline(view: MockExam) {
        sectionClock?.cancel()
        val deadline = view.current?.deadline ?: return
        sectionClock =
            viewModelScope.launch {
                delay((deadline - clock.now()).coerceAtLeast(0.milliseconds))
                setTimeUp()
                // Main's `useRefreshPastMockDeadline`: long past it, a read may show it expired.
                delay((deadline + ABANDONMENT_DELAY - clock.now()).coerceAtLeast(0.milliseconds) + 1.milliseconds)
                reread()
            }
    }

    private fun setTimeUp() {
        if (run.value.timeUp) return
        run.value.question?.let { leaveQuestion(it.itemId) }
        run.update { it.copy(timeUp = true) }
    }

    private fun isLastQuestionExpired(view: MockExam): Boolean {
        val current = view.current ?: return false
        val reached = current.resume.toInt()
        val seconds =
            SectionMoves
                .of(
                    navigation = view.sections.firstOrNull { it.index == current.section }?.navigation,
                    answered = false,
                    position = reached,
                    reached = reached,
                    total = current.questions.size,
                    changed = emptySet(),
                    changesLeft = null,
                ).itemSeconds
        val last = current.questions.lastOrNull()?.itemId ?: return false
        val draft = current.drafts.firstOrNull { it.itemId == last }
        return seconds != null && (draft?.durationMs ?: 0) >= seconds * 1000L
    }

    private suspend fun send(draft: MockDraft): SendResult {
        if (sessions.current != owner) return SendResult.Stop
        val outcome =
            when (val result = store.save(blockId, draft)) {
                is MutationResult.Done -> if (result.value == SaveOutcome.Stored) SendResult.Stored else SendResult.Refused
                is MutationResult.Failed -> SendResult.Unreachable
                MutationResult.Obsolete -> SendResult.Stop
            }
        run.update { current ->
            when (outcome) {
                SendResult.Stored -> {
                    current.copy(
                        storedDrafts = current.storedDrafts + (draft.itemId to draft),
                        failedDrafts = current.failedDrafts - draft.itemId,
                    )
                }

                SendResult.Unreachable, SendResult.Refused -> {
                    current.copy(failedDrafts = current.failedDrafts + (draft.itemId to draft))
                }

                SendResult.Stop -> {
                    current
                }
            }
        }
        if (left && (outcome == SendResult.Stored || outcome == SendResult.Refused)) dropFromDevice(draft)
        return outcome
    }

    /** Only this version: the mock may be open again, keeping newer answers on the device. */
    private suspend fun dropFromDevice(draft: MockDraft) {
        val unsent = unsent ?: return
        unsent.flush()
        val kept = unsent.value.first()
        unsent.replace(expected = kept, next = kept?.minus(draft))
    }

    private companion object {
        val TEXT_SAVE_DELAY = 1500.milliseconds
        val ANSWER_DEADLINE_GRACE = 30.seconds
        val LEAVE_WAIT = 5.seconds
        val SLOW_AFTER = 10.seconds

        /** A retry after the timeout is safe: a handed-in section stays handed in. */
        val STEP_TIMEOUT = 45.seconds

        /** Core's `MOCK_ABANDONMENT_DELAY_MS`. */
        val ABANDONMENT_DELAY = 10.minutes

        /**
         * Essays grade at once, so this is well past how long they take, on the fallback model too.
         */
        val ESSAY_GRADING_TIMEOUT = 120.seconds

        val REREAD = 3.seconds

        /** What a hand-in earned is usually recorded within a second or two. */
        val OFTEN = 1.seconds
        val OFTEN_FOR = 10.seconds
        val WAKE_UP_AFTER = 5.seconds

        val CLOSED = setOf(MockExam.Status.HANDED_IN, MockExam.Status.FINISHED, MockExam.Status.EXPIRED)
    }
}

/** What the device kept for the section on screen; answers to one handed in since can't be saved any more. */
private val OpenedMock.keptHere: List<MockDraft>
    get() {
        val items =
            view.current
                ?.questions
                .orEmpty()
                .map { it.itemId.toString() }
                .toSet()
        return unsent.filter { it.itemId in items }.map { if (it.edit == null) it.nextEdit() else it }
    }

/** The questions the server already charged a review change for: each may change again for free. */
private fun MockExam.chargedPositions(questions: List<MockQuestion>): Set<Int> {
    val charged =
        current
            ?.changedItemIds
            .orEmpty()
            .map(UUID::toString)
            .toSet()
    return questions.indices.filter { questions[it].itemId in charged }.toSet()
}

/** A kept answer given again, through the rule a live change follows, so the place reached and the review's changes come back. */
private fun MockRun.replaying(draft: MockDraft): MockRun {
    val target = questions.indexOfFirst { it.itemId == draft.itemId }
    val at = copy(position = target, reached = maxOf(reached, target))
    return at.copy(
        drafts = drafts + (draft.itemId to draft),
        changed = at.moves.changedAfter(drafts[draft.itemId]?.answer, draft.answer) ?: changed,
    )
}

private val MockExam.gradingEssays: Boolean
    get() = essays.any { it.grading == true }

/** Handed in, with its score or what it earned still being recorded. */
internal val MockExam.unsettled: Boolean
    get() = status == MockExam.Status.HANDED_IN || settling

private fun MockExam.withPlayed(
    setId: String,
    played: Int,
): MockExam {
    val current = current ?: return this
    val plays = current.plays.filter { it.setId.toString() != setId } + MockExamCurrentPlaysInner(played.toLong(), UUID.fromString(setId))
    return copy(current = current.copy(plays = plays))
}

private fun MockAnswer.toAnswer(): Answer = recode()

private class Answered(
    val result: MutationResult<MockExam?>?,
)
