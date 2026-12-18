package com.zoonk.android.feature.tutor

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.memory.MemoryUndo
import com.zoonk.android.feature.memory.memoryUndo
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.startError
import com.zoonk.android.feature.plan.asPlanChange
import com.zoonk.android.feature.player.timeZone
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.CreateLessonQuestionRequest
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathPlanChangeDecisionInput
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TeachingChangeDecisionInput
import com.zoonk.api.models.TutorFigure
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.takeWhile
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.time.Clock
import java.util.UUID
import kotlin.math.min
import kotlin.math.pow
import kotlin.random.Random
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource

@Immutable
data class TutorConversationState(
    /** Shown as the learner's own question until the server's turn takes its place. */
    val sending: SendingQuestion? = null,
    val answeringId: String? = null,
    val askFailure: TutorFailure? = null,
    val answerFailures: Map<String, TutorFailure> = emptyMap(),
    val memoryChanges: Map<String, List<TutorMemoryChange>> = emptyMap(),
    val memoryUndos: Map<String, MemoryUndo> = emptyMap(),
    val decidingChanges: Set<UUID> = emptySet(),
    val failedDecisions: Set<UUID> = emptySet(),
    val refusedUndos: Set<UUID> = emptySet(),
    /** Changes accepted after their numbers moved: each card asks again with today's. */
    val repricedChanges: Set<UUID> = emptySet(),
    /** A setting card's (variety, content country, where you live) save in flight or failed, by its turn; whether it's saved is the setting itself. */
    val offerSaves: Map<String, OfferSave> = emptyMap(),
    val loadingEarlier: Boolean = false,
    val earlierFailed: Boolean = false,
    /** A question whose reply never came: sending again asks it once more, with the same request. */
    val unresolvedQuestion: String? = null,
    /** An answer streamed here links nothing until its saved, checked text arrives. */
    val streamed: Set<String> = emptySet(),
) {
    val asking: Boolean get() = sending != null

    /** Suggestions wait for the first question, which counts from the moment it's sent. */
    fun isEmpty(thread: TutorThread): Boolean = sending == null && thread.turns.isEmpty() && !thread.hasMore

    /**
     * Nothing can be asked until it lifts (a help limit when it resets, a slow-down when its wait is over), so
     * its notice sits above the composer, which keeps the refused question for then.
     */
    fun limit(turns: List<TutorTurn>): Limit? =
        askFailure?.refusal ?: turns.asReversed().firstNotNullOfOrNull { answerFailures[it.id]?.refusal }

    /** A lost question is sent again before anything new, so a suggestion would only resend it. */
    val offersSuggestions: Boolean get() = unresolvedQuestion == null

    fun canAsk(turns: List<TutorTurn>): Boolean = !asking && answeringId == null && limit(turns) == null && turns.none { it.isInProgress }

    /** The answer the conversation follows from the server: one this screen isn't streaming. */
    fun remote(turns: List<TutorTurn>): String? =
        if (answeringId != null) {
            null
        } else {
            (turns.firstOrNull { it.status == TutorTurn.Status.Running } ?: turns.firstOrNull { it.status == TutorTurn.Status.Pending })?.id
        }
}

/** On a repeat attempt, keep the previous answer out of view until the learner checks again. */
internal fun TutorThread.shownIn(scope: TutorScope): TutorThread {
    if (scope.about == TutorTurn.About.Answer) return this
    val visible = turns.filter { it.about != TutorTurn.About.Answer || it.isInProgress }
    return if (visible.size == turns.size) this else copy(turns = visible)
}

@OptIn(SavedStateHandleSaveableApi::class)
class TutorViewModel internal constructor(
    scope: TutorScope,
    private val store: TutorStore,
    private val saved: SavedStateHandle,
    /** When a refusal arrives, as [com.zoonk.android.ui.components.Limit.Reached.received] reads it. */
    private val clock: Clock = Clock.systemUTC(),
    /** Reads a new goal's words, as the goal box does: the draft it saved opens setup already reading them. */
    private val sendGoal: suspend (goal: String, language: String) -> WriteOutcome<PathOnboardingDraft> = { _, _ -> WriteOutcome.Obsolete },
    /** Null when the step isn't free to start anymore. */
    private val openMission: suspend (goalId: UUID, blockId: UUID) -> MutationResult<AppRoute?>,
) : ViewModel() {
    /** The conversation's latest scope (the question now checked) is what its next question is about. */
    var scope: TutorScope by mutableStateOf(scope)
        internal set

    /**
     * Main decides a conversation's plan changes for the learner's active goal unless its scope names one; a call's are its
     * own goal's, or nobody's once that goal is gone.
     */
    var activeGoalId: String? by mutableStateOf(null)
        internal set

    internal val goalId: String?
        get() =
            when (val current = scope) {
                is TutorScope.Call -> current.goalId
                else -> current.goalId ?: activeGoalId
            }

    /** Each goal's chosen country, from the learner summary, so a variety card already in effect shows applied. */
    var goalRegions: Map<UUID, String?> by mutableStateOf(emptyMap())
        internal set

    /** Each goal's content country, from the learner summary, so a content country card already in effect shows applied. */
    var goalCountries: Map<UUID, String?> by mutableStateOf(emptyMap())
        internal set

    /** Where the learner lives, from the learner summary. */
    var homeCountry: String? by mutableStateOf(null)
        internal set

    val thread: Resource<TutorThread> = store.threads[scope.thread]

    /**
     * The question being written, which comes back with the suggestion it started from after Android
     * closes the app in the background, even while it was being sent.
     */
    val draft = saved.saveable(key = "draftField", saver = TextFieldState.Saver) { TextFieldState() }

    init {
        val sent = saved.remove<String>(SENT_DRAFT)
        if (draft.text.isEmpty() && sent != null) draft.setTextAndPlaceCursorAtEnd(sent)
    }

    /** One at a time, so two opens never race. */
    fun openBlock(
        turnId: String,
        blockId: UUID,
    ) {
        if (isOpeningBlock) return
        isOpeningBlock = true
        notice.clear()
        val started = visit.number

        viewModelScope.launch {
            try {
                val goal = goalId?.let(UUID::fromString)
                when (val result = goal?.let { openMission(it, blockId) } ?: MutationResult.Done(null)) {
                    is MutationResult.Done -> {
                        val route = result.value
                        if (route == null) {
                            notice.send(started, BlockNotice(turnId, closed = true))
                        } else {
                            answerRoute.send(started, route)
                        }
                    }

                    is MutationResult.Failed -> {
                        notice.send(started, BlockNotice(turnId, closed = false))
                    }

                    MutationResult.Obsolete -> {}
                }
            } finally {
                isOpeningBlock = false
            }
        }
    }

    var isOpeningBlock by mutableStateOf(false)
        private set

    /** This visit to the conversation: a step link's open leads and says something only on it. */
    private val visit = Visit()

    /**
     * Where an answer's step link or new-goal card leads once its request answered, even after the answer scrolled away or
     * the screen was made again.
     */
    val answerRoute = visit.outcome<AppRoute>()

    private val notice = visit.outcome<BlockNotice>()

    /** Why a step link opened nothing, said under its answer on this visit. */
    val blockNotice get() = notice.value

    /** The turn whose new-goal card is sending its words; one at a time, so two presses never start two goals. */
    var startingGoal by mutableStateOf<String?>(null)
        private set

    private val goalFailure = visit.outcome<GoalNotice>()

    /** Why a new-goal card's press opened nothing, said on that card on this visit. */
    val goalNotice get() = goalFailure.value

    /** Main's `sendGoal`: the card's press reads [goal], and goal setup opens on the draft it saved, already reading it. */
    fun startGoal(
        turnId: String,
        goal: String,
        language: String,
    ) {
        if (startingGoal != null) return
        startingGoal = turnId
        goalFailure.clear()
        val started = visit.number

        viewModelScope.launch {
            try {
                when (val outcome = sendGoal(goal, language)) {
                    is WriteOutcome.Done -> {
                        answerRoute.send(started, AppRoute.StartGoal(draftId = outcome.value.id.toString()))
                    }

                    WriteOutcome.Obsolete -> {}

                    else -> {
                        goalFailure.send(started, GoalNotice(turnId, outcome.startError()))
                    }
                }
            } finally {
                startingGoal = null
            }
        }
    }

    /**
     * The learner left the conversation, so a step link's open still on its way leads and says
     * nothing when it lands, and a screen's ask still waiting for the conversation isn't sent.
     */
    fun leave() {
        screenAsk?.cancel()
        visit.end()
    }

    private val mutableState = MutableStateFlow(TutorConversationState())
    val state: StateFlow<TutorConversationState> = mutableState.asStateFlow()

    private var unresolved: PendingAsk? = null
    private val checking = mutableSetOf<String>()

    private val api get() = store.api
    private val cache get() = store.cache
    private val sessions get() = store.sessions
    private val turns get() =
        thread.state.value.value
            ?.turns

    private var offered: TutorSuggestion? = saved.get<String>(OFFERED_LABEL)?.let { TutorSuggestion(it, saved[OFFERED_ID]) }

    fun send() {
        val question = draft.text.toString().trim()
        ask(question, suggestion = offered?.takeIf { it.label == question }?.id)
    }

    /** A lesson's own suggestion goes by its id, so its shared answer is reused. */
    fun send(suggestion: TutorSuggestion) = ask(suggestion.label, suggestion.id)

    /**
     * A suggestion the learner asked for from the screen ("I didn't get this"): sent once the
     * conversation has loaded, or put in the composer while an earlier question is unanswered,
     * which goes first, as on main, or when the conversation couldn't be read.
     */
    fun ask(suggestion: TutorSuggestion) {
        val written = draft.text.toString()
        screenAsk?.cancel()
        screenAsk =
            viewModelScope.launch {
                val turns =
                    thread.state
                        .first { it.value != null || it is LoadState.Failed }
                        .value
                        ?.turns
                if (draft.text.toString() != written) return@launch
                if (turns != null && unresolved == null && state.value.canAsk(turns)) send(suggestion) else offer(suggestion)
            }
    }

    private var screenAsk: Job? = null

    /** A lesson's suggestion put in the composer, ready to send; sent as it is, it still goes by its id. */
    fun offer(suggestion: TutorSuggestion) {
        draft.setTextAndPlaceCursorAtEnd(suggestion.label)
        offered = suggestion
        saved[OFFERED_LABEL] = suggestion.label
        saved[OFFERED_ID] = suggestion.id
    }

    /** The day the messages cap gave has come. */
    fun limitLifted() = lift { it.refusal.let { limit -> limit != null && limit !is Limit.SlowDown } }

    /** A slow-down lifts once its wait is over, unless something else was asked or refused meanwhile. */
    private fun waitOut(failure: TutorFailure) {
        val slowDown = failure.refusal as? Limit.SlowDown ?: return
        viewModelScope.launch {
            delay(slowDown.retryAfterSeconds.seconds)
            lift { it === failure }
        }
    }

    /** The composer is back, and a question the limit refused stays unanswered with its retry. */
    private fun lift(lifts: (TutorFailure) -> Boolean) {
        mutableState.update { state ->
            state.copy(
                askFailure = state.askFailure?.takeUnless(lifts),
                answerFailures =
                    state.answerFailures.mapValues { (_, failure) ->
                        if (lifts(failure)) TutorFailure.Unanswered else failure
                    },
            )
        }
    }

    fun retryAnswer(id: String) {
        val turn = turns?.firstOrNull { it.id == id } ?: return
        val session = sessions.current ?: return
        val others = turns.orEmpty().any { it.id != id && it.isInProgress }
        if (state.value.asking || state.value.answeringId != null || others) return
        if (turn.status != TutorTurn.Status.Failed && turn.status != TutorTurn.Status.Pending) return
        viewModelScope.launch { streamAnswer(id, session) }
    }

    /** An answer still being written elsewhere: read it, and follow its stream if it's still running. */
    fun checkAgain(id: String) {
        val session = sessions.current ?: return
        if (state.value.answeringId != null || turns?.firstOrNull { it.id == id }?.status != TutorTurn.Status.Running) return
        if (!checking.add(id)) return
        viewModelScope.launch {
            try {
                val turn = read(id, session) ?: return@launch
                if (turn.status == TutorTurn.Status.Running) streamAnswer(id, session) else adopt(turn)
            } finally {
                checking -= id
            }
        }
    }

    fun undoMemory(turnId: String) {
        val changes = state.value.memoryChanges[turnId] ?: return
        if (!(state.value.memoryUndos[turnId] ?: MemoryUndo.Offered).canUndo) return
        mutableState.update { it.copy(memoryUndos = it.memoryUndos + (turnId to MemoryUndo.Undoing)) }
        viewModelScope.launch {
            val undo = store.undoMemory(changes.map { it.shown.reference }).memoryUndo()
            mutableState.update { it.copy(memoryUndos = it.memoryUndos + (turnId to undo)) }
        }
    }

    internal val learnedSuggestion get() = (scope as? TutorScope.Step)?.let { store.learned[it.stepId] }

    internal suspend fun followFigure(id: String) {
        val session = sessions.current ?: return
        withTimeoutOrNull(120_000L) {
            while (session == sessions.current && turns?.find { it.id == id }?.figure?.status == TutorFigure.Status.DRAWING) {
                delay(2_000)
                val fresh =
                    try {
                        api.question(id, session)
                    } catch (error: ApiException) {
                        if (error.error == ApiError.Unauthorized) sessions.expire(session)
                        continue
                    }
                if (sessions.current != session) return@withTimeoutOrNull
                update(id) { old ->
                    if (old.figure?.status != TutorFigure.Status.DRAWING || fresh.figure == null) {
                        old
                    } else {
                        old.copy(figure = fresh.figure, teachingChange = fresh.teachingChange)
                    }
                }
            }
        }
    }

    internal fun decideTeachingChange(turn: TutorTurn) {
        val change = turn.teachingChange ?: return
        val id = change.id
        if (id in state.value.decidingChanges || id in state.value.refusedUndos) return
        val status =
            when (change.status) {
                TeachingChange.Status.PROPOSED, TeachingChange.Status.UNDONE -> {
                    if (!change.canApply) return
                    TeachingChangeDecisionInput.Status.APPLIED
                }

                TeachingChange.Status.APPLIED -> {
                    TeachingChangeDecisionInput.Status.UNDONE
                }

                else -> {
                    return
                }
            }
        val input = TeachingChangeDecisionInput(status = status, quote = turn.planChange?.quote, timeZone = timeZone())
        val goal = goalId
        val lesson =
            when (val here = scope) {
                is TutorScope.Lesson -> here.lessonId
                is TutorScope.Step -> here.lessonId
                is TutorScope.Answer -> here.lessonId
                else -> null
            }
        mutableState.update { it.copy(decidingChanges = it.decidingChanges + id, failedDecisions = it.failedDecisions - id) }
        viewModelScope.launch {
            val result = store.decideTeachingChange(goal, lesson, turn, input)
            val conflict = result is MutationResult.Failed && result.status == CONFLICT
            val refused = conflict && status == TeachingChangeDecisionInput.Status.UNDONE
            val drawing = conflict && !refused && turn.figure != null
            if (drawing) {
                update(turn.id) { it.copy(figure = it.figure?.copy(status = TutorFigure.Status.DRAWING)) }
            }
            val saved = (result as? MutationResult.Done)?.value
            if (saved != null) {
                val plan =
                    saved.planChange?.asPlanChange()?.let { updated ->
                        turn.planChange?.let { updated.copy(deepen = it.deepen, examDocument = it.examDocument) } ?: updated
                    }
                plan?.let { answered(it) }
                val page = thread.state.value.value
                if (page != null) {
                    thread.replace(
                        page.updating(turn.id) {
                            it.copy(figure = saved.figure, teachingChange = saved.change)
                        },
                    )
                }
            }
            mutableState.update {
                it.copy(
                    decidingChanges = it.decidingChanges - id,
                    refusedUndos = if (refused) it.refusedUndos + id else it.refusedUndos,
                    failedDecisions =
                        if (result is MutationResult.Failed && !refused &&
                            !drawing
                        ) {
                            it.failedDecisions + id
                        } else {
                            it.failedDecisions
                        },
                    repricedChanges =
                        if (saved?.change?.status ==
                            TeachingChange.Status.PROPOSED
                        ) {
                            it.repricedChanges + id
                        } else {
                            it.repricedChanges - id
                        },
                )
            }
        }
    }

    fun decidePlanChange(
        change: PlanChange,
        status: PathPlanChangeDecisionInput.Status,
    ) {
        val goal = goalId ?: return
        val changeId = change.id
        if (changeId in state.value.decidingChanges) return
        mutableState.update { it.copy(decidingChanges = it.decidingChanges + changeId, failedDecisions = it.failedDecisions - changeId) }
        viewModelScope.launch {
            val result = store.decidePlanChange(UUID.fromString(goal), change, status)
            val saved = (result as? MutationResult.Done)?.value
            saved?.let { answered(it) }
            val repriced = status == PathPlanChangeDecisionInput.Status.APPLIED && saved?.status == PlanChange.Status.PROPOSED
            mutableState.update {
                it.copy(
                    decidingChanges = it.decidingChanges - changeId,
                    failedDecisions = if (result is MutationResult.Failed) it.failedDecisions + changeId else it.failedDecisions,
                    repricedChanges = if (repriced) it.repricedChanges + changeId else it.repricedChanges - changeId,
                )
            }
        }
    }

    /** Saves the country a variety card offers; nothing changed before this tap. */
    fun applyVariety(
        turnId: String,
        goalId: UUID,
        region: String,
    ) = applyOffer(turnId, { store.setRegion(goalId, region).saved() }) { goalRegions = goalRegions + (goalId to region) }

    /** A variety card reads saved exactly while its goal has the country it offers, so a later card's country takes over. */
    fun varietySave(
        turnId: String,
        goalId: UUID,
        region: String,
    ): OfferSave? = OfferSave.Saved.takeIf { goalRegions[goalId] == region } ?: state.value.offerSaves[turnId]

    /** Saves the content country a card offers, which rebuilds the plan for it; nothing changed before this tap. */
    fun applyContentCountry(
        turnId: String,
        goalId: UUID,
        country: String,
    ) = applyOffer(turnId, { store.setContentCountry(goalId, country).saved() }) { goalCountries = goalCountries + (goalId to country) }

    fun contentCountrySave(
        turnId: String,
        goalId: UUID,
        country: String,
    ): OfferSave? = OfferSave.Saved.takeIf { goalCountries[goalId] == country } ?: state.value.offerSaves[turnId]

    /** Saves where the learner lives, as a card offers; no plan changes. */
    fun applyHomeCountry(
        turnId: String,
        country: CountryChoice,
    ) = applyOffer(turnId, { store.setHomeCountry(country) }) { homeCountry = country.code }

    fun homeCountrySave(
        turnId: String,
        country: String,
    ): OfferSave? = OfferSave.Saved.takeIf { homeCountry == country } ?: state.value.offerSaves[turnId]

    /** [saved] runs ahead of the summary's own update, so the card never shows its button between the save and it. */
    private fun applyOffer(
        turnId: String,
        write: suspend () -> Boolean?,
        saved: () -> Unit,
    ) {
        if (state.value.offerSaves[turnId] == OfferSave.Saving) return
        mutableState.update { it.copy(offerSaves = it.offerSaves + (turnId to OfferSave.Saving)) }
        viewModelScope.launch {
            val result = write()
            if (result == true) saved()
            mutableState.update {
                it.copy(offerSaves = if (result == false) it.offerSaves + (turnId to OfferSave.Failed) else it.offerSaves - turnId)
            }
        }
    }

    fun loadEarlier() {
        val page = thread.state.value.value ?: return
        val cursor = page.nextCursor ?: return
        val session = sessions.current ?: return
        if (!page.hasMore || state.value.loadingEarlier) return
        val first = page.turns.firstOrNull()?.id
        mutableState.update { it.copy(loadingEarlier = true, earlierFailed = false) }
        viewModelScope.launch {
            try {
                val earlier = api.thread(scope.thread, cursor, session) ?: TutorThread.Empty
                if (sessions.current != session) return@launch
                thread.update { now ->
                    if (now.turns.firstOrNull()?.id !=
                        first
                    ) {
                        now
                    } else {
                        TutorThread(earlier.turns + now.turns, earlier.hasMore, earlier.nextCursor)
                    }
                }
            } catch (e: ApiException) {
                if (e.error == ApiError.Unauthorized) sessions.expire(session)
                mutableState.update { it.copy(earlierFailed = true) }
            } finally {
                mutableState.update { it.copy(loadingEarlier = false) }
            }
        }
    }

    /**
     * Follows an answer written elsewhere (another device, before the app was closed) while the
     * conversation shows, backing off up to 8 reads in a minute, as main does.
     */
    suspend fun followRemote(id: String) {
        val session = sessions.current ?: return
        val started = TimeSource.Monotonic.markNow()
        var attempt = 0
        while (attempt < MAX_POLLS && started.elapsedNow().inWholeMilliseconds < MAX_POLLING_MILLIS) {
            delay(pollDelay(attempt))
            attempt++
            if (sessions.current != session) return
            val turn =
                try {
                    api.question(id, session)
                } catch (e: ApiException) {
                    if (e.error == ApiError.Network || e.error == ApiError.Unavailable) continue
                    if (e.error == ApiError.Unauthorized) sessions.expire(session)
                    fail(id, e.toTutorFailure(clock.instant()))
                    return
                }
            if (sessions.current != session) return
            adopt(turn)
            if (!turn.isInProgress) return
        }
    }

    private fun ask(
        question: String,
        suggestion: String?,
    ) {
        val turns = turns ?: return
        val session = sessions.current ?: return
        val pending =
            unresolved?.takeIf { it.session == session } ?: PendingAsk(question, suggestion, UUID.randomUUID().toString(), scope, session)
        if (pending.question.isEmpty() || !state.value.canAsk(turns)) return
        unresolved = pending
        // The composer's text leaves with the question it says, and comes back if asking fails or Android closes the app first.
        val written =
            draft.text
                .toString()
                .takeIf { it.trim() == pending.question }
                .orEmpty()
        saved[SENT_DRAFT] = written
        if (written.isNotEmpty()) draft.clearText()
        mutableState.update {
            it.copy(
                sending = SendingQuestion(pending.question, pending.scope.about, pending.scope.topic),
                askFailure = null,
                unresolvedQuestion = null,
            )
        }

        viewModelScope.launch {
            // A learner's first question earns the Diamond glasses, which the collection and the buddy count read as progress.
            val listed = setOfNotNull(DataDomain.UserProgress, DataDomain.BuddyConversations.takeIf { pending.scope is TutorScope.Plan })
            val result =
                cache.request(
                    invalidating = listed,
                    explained = { it.status == CONFLICT || it.toTutorFailure(clock.instant()) != TutorFailure.Failed },
                ) { session ->
                    api.ask(pending.scope, pending.question, pending.suggestion, pending.requestId, session) to session
                }
            mutableState.update { it.copy(sending = null) }
            saved.remove<String>(SENT_DRAFT)
            if (result !is MutationResult.Done && draft.text.isEmpty()) draft.setTextAndPlaceCursorAtEnd(written)

            when (result) {
                is MutationResult.Done -> {
                    val (asked, session) = result.value
                    unresolved = null
                    store.asked(pending.scope, asked.turn)
                    // Replacing cancels an older read still in flight, which would drop the new question.
                    thread.state.value.value?.let { page ->
                        thread.replace(page.copy(turns = page.turns.filterNot { it.id == asked.turn.id } + asked.turn))
                    }
                    if (asked.missionMoment != null) cache.invalidate(setOf(DataDomain.UserSession))
                    if (asked.turn.status == TutorTurn.Status.Pending || asked.turn.status == TutorTurn.Status.Failed) {
                        streamAnswer(asked.turn.id, session)
                    }
                }

                is MutationResult.Failed -> {
                    if (result.status == CONFLICT) {
                        unresolved = null
                        // An earlier question goes first, so this one waits in the composer, still going by its
                        // suggestion. It's there before the read, so a question sent during it can't be overwritten.
                        if (draft.text.isEmpty()) {
                            if (pending.suggestion == null) {
                                draft.setTextAndPlaceCursorAtEnd(pending.question)
                            } else {
                                offer(TutorSuggestion(pending.question, pending.suggestion))
                            }
                        }
                        thread.refresh()
                        return@launch
                    }
                    val failure = result.toTutorFailure(clock.instant())
                    // The question may have been saved: only then is it sent again with the same request.
                    if (failure != TutorFailure.Failed) unresolved = null
                    mutableState.update { it.copy(askFailure = failure, unresolvedQuestion = unresolved?.question) }
                    waitOut(failure)
                }

                MutationResult.Obsolete -> {
                    unresolved = null
                }
            }
        }
    }

    private suspend fun streamAnswer(
        id: String,
        session: AuthenticatedSession,
    ) {
        if (state.value.answeringId != null) return
        mutableState.update { it.copy(answeringId = id, answerFailures = it.answerFailures - id, streamed = it.streamed + id) }
        update(id) { it.copy(status = TutorTurn.Status.Running) }
        var text = ""
        var saved = false

        try {
            api.answer(id, session).takeWhile { sessions.current == session }.collect { event ->
                when (event) {
                    is TutorAnswerEvent.Text -> {
                        text += event.delta
                        update(id) { it.copy(answer = text) }
                    }

                    is TutorAnswerEvent.SavedAnswer -> {
                        text = event.answer
                        update(id) { it.copy(answer = text) }
                        mutableState.update { it.copy(streamed = it.streamed - id) }
                    }

                    is TutorAnswerEvent.Teaching -> {
                        update(id) { it.copy(teachingChange = event.change) }
                    }

                    is TutorAnswerEvent.Drawing -> {
                        update(id) { it.copy(figure = event.figure) }
                    }

                    is TutorAnswerEvent.Proposed -> {
                        update(id) { it.copy(planChange = event.change) }
                    }

                    is TutorAnswerEvent.Replaced -> {
                        thread.update { page ->
                            page.copy(
                                turns =
                                    page.turns.map { turn ->
                                        val change = turn.planChange
                                        if (change?.status == PlanChange.Status.PROPOSED && change.id.toString() in event.ids) {
                                            turn.copy(planChange = change.copy(status = PlanChange.Status.REPLACED))
                                        } else {
                                            turn
                                        }
                                    },
                            )
                        }
                    }

                    is TutorAnswerEvent.Offered -> {
                        update(id) { it.copy(toolOffer = event.offer) }
                    }

                    is TutorAnswerEvent.Remembered -> {
                        mutableState.update { it.copy(memoryChanges = it.memoryChanges + (id to event.changes)) }
                        cache.invalidate(setOf(DataDomain.Memory))
                    }

                    TutorAnswerEvent.Finish -> {
                        saved = true
                        update(id) { it.copy(status = TutorTurn.Status.Completed) }
                        mutableState.update { it.copy(answeringId = null) }
                    }
                }
            }
            if (sessions.current != session) return
            if (!saved) update(id) { it.copy(status = TutorTurn.Status.Completed) }
        } catch (e: ApiException) {
            if (e.error == ApiError.Unauthorized) sessions.expire(session)
            if (!saved && sessions.current == session) reconcile(id, e.toTutorFailure(clock.instant()), session)
        } finally {
            mutableState.update { if (it.answeringId == id) it.copy(answeringId = null) else it }
            // Core claims the tutor message when the answer starts, not when the question is asked.
            if (sessions.current == session) cache.invalidate(setOf(DataDomain.Allowance))
        }
    }

    /**
     * Main's reconciliation: an applied or undone change moves the plan, so no earlier change can be
     * undone anymore. Replacing cancels an older read still in flight, which would bring the change back.
     */
    private fun answered(change: PlanChange) {
        val page = thread.state.value.value ?: return
        val moved = change.status == PlanChange.Status.APPLIED || change.status == PlanChange.Status.UNDONE
        val turns =
            page.turns.map { turn ->
                val shown = turn.planChange
                when {
                    shown?.id == change.id -> turn.copy(planChange = change)
                    moved && shown?.canUndo == true -> turn.copy(planChange = shown.copy(canUndo = false))
                    else -> turn
                }
            }
        thread.replace(page.copy(turns = turns))
    }

    /** A dropped stream may still have saved its answer: read it before calling it failed. */
    private suspend fun reconcile(
        id: String,
        reason: TutorFailure,
        session: AuthenticatedSession,
    ) {
        val turn =
            try {
                api.question(id, session)
            } catch (e: ApiException) {
                if (e.error == ApiError.Unauthorized) {
                    sessions.expire(session)
                    return
                }
                null
            }
        if (sessions.current != session) return
        if (turn != null && turn.status != TutorTurn.Status.Pending) adopt(turn)
        if (turn == null || turn.status == TutorTurn.Status.Pending || turn.status == TutorTurn.Status.Failed) fail(id, reason)
    }

    private suspend fun read(
        id: String,
        session: AuthenticatedSession,
    ): TutorTurn? =
        try {
            api.question(id, session).takeIf { sessions.current == session }
        } catch (e: ApiException) {
            if (e.error == ApiError.Unauthorized) sessions.expire(session)
            if (e.error != ApiError.Network && e.error != ApiError.Unavailable) fail(id, e.toTutorFailure(clock.instant()))
            null
        }

    private fun fail(
        id: String,
        reason: TutorFailure,
    ) {
        update(id) { it.copy(status = TutorTurn.Status.Failed) }
        mutableState.update { it.copy(answerFailures = it.answerFailures + (id to reason)) }
        waitOut(reason)
    }

    /** The server's own copy of a turn: its answer is the saved one, whose links were checked. */
    private fun adopt(turn: TutorTurn) {
        update(turn.id) { turn }
        mutableState.update { it.copy(streamed = it.streamed - turn.id) }
    }

    private fun update(
        id: String,
        change: (TutorTurn) -> TutorTurn,
    ) = thread.update { it.updating(id, change) }

    /** Sent again exactly as it was, by the session that asked it. */
    private class PendingAsk(
        val question: String,
        val suggestion: String?,
        val requestId: String,
        val scope: TutorScope,
        val session: AuthenticatedSession,
    )
}

@Immutable
data class SendingQuestion(
    val question: String,
    val about: TutorTurn.About,
    val topic: String = about.name,
)

@Immutable
data class TutorSuggestion(
    val label: String,
    val id: String? = CreateLessonQuestionRequest.Suggestion.PERSONAL.value,
)

/** A suggestion a screen hands the buddy as it opens: put in its composer, or [asked] at once. */
@Immutable
data class TutorOffer(
    val suggestion: TutorSuggestion,
    val asked: Boolean = false,
)

/** Main's backoff: 1 s doubling up to 5 s, each within 20% either way. */
internal fun pollDelay(
    attempt: Int,
    random: Double = Random.nextDouble(),
): Long {
    val base = min(INITIAL_POLL_MILLIS * 2.0.pow(attempt), MAX_POLL_MILLIS)
    return (base * (MIN_JITTER + random * JITTER_RANGE)).toLong()
}

private const val SENT_DRAFT = "sentDraft"
private const val OFFERED_LABEL = "offeredLabel"
private const val OFFERED_ID = "offeredId"
private const val MAX_POLLS = 8
private const val MAX_POLLING_MILLIS = 60_000L
private const val INITIAL_POLL_MILLIS = 1_000.0
private const val MAX_POLL_MILLIS = 5_000.0
private const val MIN_JITTER = 0.8
private const val JITTER_RANGE = 0.4

enum class OfferSave { Saving, Saved, Failed }

/** True once saved, false when it failed, null when it no longer matters (the session changed). */
private fun MutationResult<*>.saved(): Boolean? =
    when (this) {
        is MutationResult.Done -> true
        is MutationResult.Failed -> false
        MutationResult.Obsolete -> null
    }

@Immutable
data class GoalNotice(
    val turnId: String,
    val error: GoalError,
)

@Immutable
data class BlockNotice(
    val turnId: String,
    val closed: Boolean,
)
