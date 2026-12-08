package com.zoonk.android.feature.plan

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.app.shell.GoalSwitch
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.VisitOutcome
import com.zoonk.android.data.WritingWaits
import com.zoonk.android.data.Written
import com.zoonk.android.data.value
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanBase
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.PlanChangePreview
import com.zoonk.api.models.PlanChangeResult
import com.zoonk.api.models.PlanEffect
import com.zoonk.api.models.PlanExtraOffer
import com.zoonk.api.models.PlanFitOffer
import com.zoonk.api.models.PlanTimeToCover
import com.zoonk.api.models.ReadingScript
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

/** What a write did that the screen acts on: an archived goal, which leaves the Plan. */
data class PlanArchive(
    val visit: Int,
    val goalRevision: Long,
)

enum class ResumeFailure { GoalLimit, Failed }

/** A place that saves plan edits: each waits and fails on its own, as each of main's `usePlanChange` does. */
enum class PlanPart {
    Aim,
    LanguageFocus,
    Region,
    Script,
    Country,
    CountryRebuild,
    Audience,
    AudienceRebuild,
    Date,
    Schedule,
    ExamChoices,
    Bases,
    Activities,
    Writing,
    Steering,
    Tools,
    FullCourse,
    Focus,
    Suggestion,
}

/** [Started] stays: the new goal becomes the active one, which the Plan then shows. */
enum class NextLevelStart { Idle, Starting, Started, Failed }

data class RenameDialog(
    val saving: Boolean = false,
    val failed: Boolean = false,
)

/** The editor's latest applied change, which it shows with Undo. */
data class EditorChange(
    val change: PlanChange,
    val undone: Boolean = change.status == PlanChange.Status.UNDONE,
    val undoing: Boolean = false,
    val undoFailed: Boolean = false,
)

class PlanViewModel(
    private val store: PlanStore,
    private val goalId: UUID,
    writingWaits: WritingWaits,
    private val navigation: PlanNavigationModel? = null,
    private val scripts: ReadingScriptStore? = null,
) : ViewModel() {
    private val saving = MutableStateFlow(false)
    private val savingParts = MutableStateFlow(emptySet<PlanPart>())
    private val askedOperations = MutableStateFlow(emptyMap<PlanPart, List<PlanOp>>())
    private val trackedChanges = MutableStateFlow(emptyMap<UUID, EditorChange>())
    private val editorChangeIds = MutableStateFlow(emptySet<UUID>())
    private val sheetAnswersState = MutableStateFlow(emptyMap<UUID, PlanChangeResult?>())
    private val timeToCoverState = MutableStateFlow<TimeToCoverState>(TimeToCoverState.Idle)
    private var search: TimeToCoverSearch? = null
    private val previewState = MutableStateFlow<PlanPreviewState>(PlanPreviewState.Idle)
    private val slotPreviewState = MutableStateFlow<PlanPreviewState>(PlanPreviewState.Idle)
    private val renameDialog = MutableStateFlow<RenameDialog?>(null)

    /** Counts the editor's openings, so a change saved in one doesn't show its answer in the next. */
    private var openings = 0

    val isSaving: StateFlow<Boolean> = saving.asStateFlow()

    /** This visit to the Plan: what its writes lead to shows only on it. */
    val visit = Visit()

    private val resumeFailed = visit.outcome<ResumeFailure>()

    /** Why the bar's Resume didn't save on this visit, said over the bar until the next try. */
    val resumeFailure: ResumeFailure? get() = resumeFailed.value

    /** What a write did that the screen acts on, while the visit that made it lasts. */
    val event get() = checkNotNull(navigation).event

    /** What the editor's and the slot's saves and searches lead to, while the visit that asked lasts. */
    internal val outcomes =
        PlanOutcomes(
            visit,
            endTools = { setupLessons.clear() },
            endSuggestion = {
                clearSlotPreview()
                slotState.asking = null
                slotState.intent = CoverageIntent.Time
                slotState.waiting = 0
                if (slotState.dateSearch == DateSearch.Finding) slotState.dateSearch = null
            },
        )

    /** Parts whose change is saving, which take no other tap meanwhile. */
    val pending: StateFlow<Set<PlanPart>> = savingParts.asStateFlow()

    /** What each saving part asked for, shown over the plan meanwhile: a tap shows at once and survives turning the device. */
    val asked: StateFlow<Map<PlanPart, List<PlanOp>>> = askedOperations.asStateFlow()

    /** The editor's parts whose change didn't save, while the editor opening that asked lasts. */
    val failed: Set<PlanPart> get() = outcomes.failedParts.value.orEmpty()

    /** Every change made here, so a sheet or the slot keeps its own, with its Undo, after a newer one or the editor reopening. */
    val changes: StateFlow<Map<UUID, EditorChange>> = trackedChanges.asStateFlow()

    /**
     * What each sheet opening's save answered (null: it didn't save), kept here so the sheet showing
     * that opening finds it, after turning the device too, and an earlier opening's never reaches it.
     */
    val sheetAnswers: StateFlow<Map<UUID, PlanChangeResult?>> = sheetAnswersState.asStateFlow()

    /** The change this opening of the editor made last, which it shows with Undo; answers can arrive out of order. */
    val latest: StateFlow<EditorChange?> =
        combine(trackedChanges, editorChangeIds) { all, ids -> ids.mapNotNull(all::get).maxByOrNull { it.change.createdAt } }
            .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    /** The suggestion slot's state, kept here so a save's answer, with its Undo, survives turning the device. */
    internal val slotState = SlotState(visit = visit)

    /** Read it with [forPlan]: it's the plan revision it was asked of. */
    val timeToCover: StateFlow<TimeToCoverState> = timeToCoverState.asStateFlow()

    /** Read it with [of]: it's the operations and plan it was asked of. */
    val preview: StateFlow<PlanPreviewState> = previewState.asStateFlow()

    /** The suggestion slot's own, as main's: Study everything's preview never replaces what the slot shows. */
    val slotPreview: StateFlow<PlanPreviewState> = slotPreviewState.asStateFlow()

    private var nextLevelStart by mutableStateOf(NextLevelStart.Idle)

    private val nextLevelFailure = visit.outcome<Unit>()

    /** Failed only on the visit that asked. */
    val nextLevel: NextLevelStart get() = if (nextLevelFailure.value != null) NextLevelStart.Failed else nextLevelStart

    val rename: StateFlow<RenameDialog?> = renameDialog.asStateFlow()

    fun openRename() {
        renameDialog.value = RenameDialog()
    }

    fun closeRename() {
        if (renameDialog.value?.saving != true) renameDialog.value = null
    }

    fun rename(displayName: String) {
        if (renameDialog.value?.saving != false) return
        renameDialog.value = RenameDialog(saving = true)
        viewModelScope.launch {
            renameDialog.value =
                when (store.rename(goalId, displayName)) {
                    is MutationResult.Failed -> RenameDialog(failed = true)
                    is MutationResult.Done, MutationResult.Obsolete -> null
                }
        }
    }

    fun setStatus(status: LearnerSummaryGoal.Status) {
        if (saving.value) return
        val navigation = checkNotNull(navigation)
        saving.value = true
        val resuming = status == LearnerSummaryGoal.Status.ACTIVE
        if (resuming) resumeFailed.clear()
        val started = visit.number
        val navigationStarted = navigation.begin()
        viewModelScope.launch {
            when (val result = store.setStatus(goalId, status)) {
                is MutationResult.Done -> {
                    if (status == LearnerSummaryGoal.Status.ARCHIVED) navigation.archived(navigationStarted)
                }

                is MutationResult.Failed -> {
                    if (resuming) {
                        resumeFailed.send(
                            started,
                            if (result.status ==
                                TOO_MANY_REQUESTS
                            ) {
                                ResumeFailure.GoalLimit
                            } else {
                                ResumeFailure.Failed
                            },
                        )
                    } else {
                        outcomes.saveFailed.send(started, Unit)
                    }
                }

                MutationResult.Obsolete -> {}
            }
            saving.value = false
        }
    }

    /** A language goal's country: the plan stays as it is, so its picker closes once the server has it. */
    fun setRegion(region: String?) =
        saveGoal(PlanPart.Region, outcomes.varietyPicker, outcomes.regionSaved) { store.setRegion(goalId, region) }

    /** The letters the goal's language is read in, chosen in place in the editor. */
    fun setReadingScript(
        language: String,
        script: ReadingScript,
    ) {
        val store = scripts ?: return
        saveGoal(PlanPart.Script, outcomes.editor, saved = null) { store.set(language, script) }
    }

    /** A learn goal's content country: the plan stays until its rebuild saves the new one; its question closes once the server has it. */
    fun setContentCountry(country: String) =
        saveGoal(PlanPart.Country, outcomes.countryPicker, outcomes.countrySaved) { store.setContentCountry(goalId, country) }

    fun setAudience(audience: String) =
        saveGoal(PlanPart.Audience, outcomes.editor, outcomes.audienceSaved) { store.setAudience(goalId, audience) }

    fun retryAudienceRebuild() = saveGoal(PlanPart.AudienceRebuild, outcomes.editor, saved = null) { store.retryCountryRebuild(goalId) }

    /** Prepares the new country's plan again after that failed; a retry that doesn't start says so in a snackbar. */
    fun retryCountryRebuild() =
        saveGoal(PlanPart.CountryRebuild, visit, saved = null, failed = outcomes.saveFailed) { store.retryCountryRebuild(goalId) }

    /**
     * What [write] did shows only on the visit of what asked ([asker]: the editor opening for a picker, the Plan for a
     * retry), its success and its failure alike, noted when it's asked.
     */
    private fun saveGoal(
        part: PlanPart,
        asker: Visit,
        saved: VisitOutcome<Unit>?,
        failed: VisitOutcome<Unit>? = null,
        write: suspend () -> MutationResult<Unit>,
    ) {
        if (part in savingParts.value) return
        savingParts.update { it + part }
        retried(part)
        val asked = asker.number
        val editorOpened = outcomes.editor.number
        viewModelScope.launch {
            when (write()) {
                is MutationResult.Done -> {
                    saved?.send(asked, Unit)
                }

                is MutationResult.Failed -> {
                    if (asked == asker.number) markFailed(part, editorOpened)
                    failed?.send(asked, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            savingParts.update { it - part }
        }
    }

    /**
     * The part takes no other tap until the plan shown has the change. [asker] gets what it did, or
     * that it didn't save or the plan couldn't be read again, as main's page couldn't be.
     */
    internal fun change(
        part: PlanPart,
        operations: List<PlanOp>,
        asker: PlanAsker? = null,
    ) = save(part, operations, asker, visit.number) { store.change(goalId, operations) }

    internal fun chooseExamOption(
        group: String,
        subjects: List<String>,
        asker: PlanAsker? = null,
    ) = save(PlanPart.ExamChoices, listOf(PlanOp.ExamChoice(group, subjects)), asker, visit.number) {
        store.chooseExamOption(goalId, group, subjects)
    }

    /** Main's `useToolChoice`: a setup lesson nobody has needed yet is written first, then the same choice is sent again. */
    val setupLessons = writingWaits.create(GenerationKind.SetupLesson, viewModelScope)

    internal fun chooseTools(
        answer: ToolAnswer,
        asker: PlanAsker? = null,
    ) = chooseTools(answer, asker, visit.number, outcomes.tools.number)

    /** Sent again once its setup lesson is written, still for the visit that chose. */
    private fun chooseTools(
        answer: ToolAnswer,
        asker: PlanAsker?,
        started: Int,
        opened: Int,
    ): Unit =
        save(PlanPart.Tools, listOf(answer.operation), asker, started) {
            val result = store.chooseTools(goalId, answer)
            when (result) {
                is MutationResult.Done -> {
                    val written = result.value
                    if (written is Written.Writing && (started != visit.number || opened != outcomes.tools.number)) return@save null
                    when (
                        setupLessons.answered(
                            (written as? Written.Writing)?.generationId,
                        ) { chooseTools(answer, asker, started, opened) }
                    ) {
                        ContentWritingWait.Answer.Proceed -> MutationResult.Done((written as Written.Ready).value)
                        ContentWritingWait.Answer.Waiting -> null
                        ContentWritingWait.Answer.Failed -> MutationResult.Failed(ApiError.Unavailable)
                    }
                }

                is MutationResult.Failed -> {
                    setupLessons.clear()
                    result
                }

                MutationResult.Obsolete -> {
                    setupLessons.clear()
                    MutationResult.Obsolete
                }
            }
        }

    private val basesAdviceState = MutableStateFlow<BasesAdviceAsk?>(null)

    /** The one recommendation request out from this screen: another plan's ask, a save or an undo cancels it. */
    private var basesAdviceJob: Job? = null

    /** Read it with [recommendedFor]: it's the plan revision it was asked of. */
    val basesAdvice: StateFlow<BasesAdviceAsk?> = basesAdviceState.asStateFlow()

    /**
     * Main's `useBasesAdviceStore`: the tap that opens the prerequisites sheet asks. The server plans the
     * whole goal to answer, so a reopen while the plan and day are the same keeps the answer, or waits for
     * the one still out, however long; one that never came is asked for on the next opening.
     */
    fun askBasesAdvice(plan: Plan) {
        val revision = planAdviceRevision(plan)
        val asked = basesAdviceState.value?.takeIf { it.revision == revision }
        if (asked != null && asked.status != BasesAdviceAsk.Status.Unanswered) return
        val pending = BasesAdviceAsk(revision, BasesAdviceAsk.Status.Pending)
        basesAdviceJob?.cancel()
        basesAdviceState.value = pending
        basesAdviceJob =
            viewModelScope.launch {
                val advice = (store.basesAdvice(goalId) as? MutationResult.Done)?.value
                val recommended = advice?.recommended?.takeIf { advice.ready }?.let { PlanBase.Choice.valueOf(it.name) }
                val status = if (recommended != null) BasesAdviceAsk.Status.Answered else BasesAdviceAsk.Status.Unanswered
                basesAdviceState.compareAndSet(pending, pending.copy(status = status, recommended = recommended))
            }
    }

    private fun dropBasesAdvice() {
        basesAdviceJob?.cancel()
        basesAdviceState.value = null
    }

    /** Null when it couldn't be asked. */
    suspend fun preview(operations: List<PlanOp>): PlanChangePreview? = (store.preview(goalId, operations) as? MutationResult.Done)?.value

    /**
     * [write] saves [operations], which show as asked for until the plan shown has them; it answers null while it waits
     * on a run. What it did shows only on the visit that [started] it.
     */
    private fun save(
        part: PlanPart,
        operations: List<PlanOp>,
        asker: PlanAsker?,
        started: Int,
        write: suspend () -> MutationResult<PlanChangeResult>?,
    ) {
        if (part in savingParts.value) return
        val opening = openings
        val opened = outcomes.editor.number
        savingParts.update { it + part }
        retried(part)
        askedOperations.update { it + (part to operations) }
        viewModelScope.launch {
            val result = write()
            if (result == null) {
                askedOperations.update { it - part }
                savingParts.update { it - part }
                return@launch
            }
            val saved = (result as? MutationResult.Done)?.value
            // The recommendation was the plan's before this change, even when the plan can't be read again.
            if (saved != null) dropBasesAdvice()
            val shown = if (saved != null) store.awaitWritesShown(goalId) else null
            val sameOpening = opening == openings
            if (saved != null && shown == PlanShown.Current) {
                if (saved.status == PlanChangeResult.Status.APPLIED) saved.change?.let { report(it, editor = sameOpening) }
                answer(asker, started, opened, saved)
            } else if (asker is PlanAsker.Offer && result.refused()) {
                store.plan[goalId].refresh()
            } else if (result is MutationResult.Failed || shown == PlanShown.Stale) {
                if (sameOpening) markFailed(part, opened)
                answer(asker, started, opened, null)
            }
            askedOperations.update { it - part }
            savingParts.update { it - part }
        }
    }

    fun undo(change: PlanChange) {
        if (trackedChanges.value[change.id]?.undoing == true) return
        trackedChanges.update { all ->
            all + (change.id to (all[change.id] ?: EditorChange(change)).copy(undoing = true, undoFailed = false))
        }
        viewModelScope.launch {
            val result = store.undo(goalId, change.id)
            if (result is MutationResult.Done) dropBasesAdvice()
            val shown = if (result is MutationResult.Done) store.awaitWritesShown(goalId) else null
            update(change.id) {
                copy(
                    undone = undone || shown == PlanShown.Current,
                    undoing = false,
                    undoFailed = result is MutationResult.Failed || shown == PlanShown.Stale,
                )
            }
        }
    }

    /**
     * What the save [asker] asked for does once [result] (null: it didn't save) is in; a visit that ended shows nothing of
     * it, nor does an editor opening that closed since [opened].
     */
    private fun answer(
        asker: PlanAsker?,
        started: Int,
        opened: Int,
        result: PlanChangeResult?,
    ) {
        val applied = result?.takeIf { it.status == PlanChangeResult.Status.APPLIED }
        if (started != visit.number) return
        when (asker) {
            null -> {}

            PlanAsker.SaysFailure -> {
                if (result == null) outcomes.saveFailed.send(started, Unit)
            }

            is PlanAsker.Sheet -> {
                sheetAnswersState.update { it + (asker.opening to result) }
            }

            is PlanAsker.Suggestion -> {
                if (result == null) slotState.failed = asker.item.key
                applied?.let { showInSlot(asker.item, it.change) }
            }

            is PlanAsker.Offer -> {
                if (result == null) outcomes.saveFailed.send(started, Unit)
                applied?.let { showInSlot(asker.item, it.change) }
            }

            is PlanAsker.SuggestedChoice -> {
                applied?.change?.let { slotState.result = SlotResult(asker.item, it) }
            }

            PlanAsker.MoveDate -> {
                if (result != null) outcomes.dateMoved.send(opened, Unit)
            }
        }
    }

    private fun showInSlot(
        item: SlotItem,
        change: PlanChange?,
    ) {
        clearSlotPreview()
        slotState.result = SlotResult(item, change)
    }

    private fun report(
        change: PlanChange,
        editor: Boolean,
    ) {
        trackedChanges.update { it + (change.id to EditorChange(change)) }
        if (editor) editorChangeIds.update { it + change.id }
    }

    private fun update(
        id: UUID,
        transform: EditorChange.() -> EditorChange,
    ) = trackedChanges.update { all -> all[id]?.let { all + (id to it.transform()) } ?: all }

    /**
     * Main's time-to-cover store: one search per plan revision, which [asker] joins while it runs,
     * and an answer stays only for the plan it was found for. Only from the learner's tap: it plans
     * the goal at each daily time. What it found goes to [asker] while the opening that asked lasts.
     */
    internal fun findTimeToCover(
        plan: Plan,
        asker: TimeAsker? = null,
    ) {
        val revision = planAdviceRevision(plan)
        val ask = asker?.let(outcomes::ask)
        (timeToCoverState.value as? TimeToCoverState.Answered)?.takeIf { it.revision == revision }?.let { answered ->
            ask?.let { outcomes.found(it, TimeToCoverOutcome.Answered(answered.time)) }
            return
        }
        val running = search?.takeIf { it.revision == revision } ?: startSearch(revision)
        ask ?: return
        viewModelScope.launch {
            val result = running.result.await()
            outcomes.found(ask, if (shownRevision() != revision) TimeToCoverOutcome.Stale else result.outcome())
        }
    }

    private fun startSearch(revision: List<Any?>): TimeToCoverSearch {
        timeToCoverState.value = TimeToCoverState.Pending(revision)
        val started = TimeToCoverSearch(revision, viewModelScope.async { store.timeToCover(goalId) })
        search = started
        viewModelScope.launch {
            val result = started.result.await()
            if (search === started) search = null
            timeToCoverState.update {
                when {
                    it != TimeToCoverState.Pending(revision) -> it
                    shownRevision() != revision -> TimeToCoverState.Idle
                    else -> result.state(revision)
                }
            }
        }
        return started
    }

    private fun shownPlan() =
        store.plan[goalId]
            .state.value.value
            ?.plan

    private fun shownRevision() = shownPlan()?.let(::planAdviceRevision)

    private class TimeToCoverSearch(
        val revision: List<Any?>,
        val result: Deferred<MutationResult<PlanTimeToCover>>,
    )

    private fun MutationResult<PlanTimeToCover>.outcome(): TimeToCoverOutcome =
        when (this) {
            is MutationResult.Done -> if (value.ready) TimeToCoverOutcome.Answered(value) else TimeToCoverOutcome.Building
            is MutationResult.Failed -> TimeToCoverOutcome.Failed
            MutationResult.Obsolete -> TimeToCoverOutcome.Stale
        }

    private fun MutationResult<PlanTimeToCover>.state(revision: List<Any?>): TimeToCoverState =
        when (this) {
            is MutationResult.Done -> if (value.ready) TimeToCoverState.Answered(revision, value) else TimeToCoverState.Building(revision)
            is MutationResult.Failed -> TimeToCoverState.Failed(revision)
            MutationResult.Obsolete -> TimeToCoverState.Idle
        }

    /** What [operations] would do to [plan], from the learner's tap: it saves nothing. */
    fun requestPreview(
        plan: Plan,
        operations: List<PlanOp>,
    ) = ask(previewState, plan, operations)

    fun requestSlotPreview(
        plan: Plan,
        operations: List<PlanOp>,
    ) = ask(slotPreviewState, plan, operations)

    fun clearSlotPreview() {
        slotPreviewState.value = PlanPreviewState.Idle
    }

    fun addFitOffer(
        plan: Plan,
        offer: PlanFitOffer,
    ) = addOffer(plan, SlotItem.FitLessons(offer), offer.operations.map { it.op }, offer.effect, offer.canApply)

    fun addExtraOffer(
        plan: Plan,
        offer: PlanExtraOffer,
    ) = addOffer(plan, SlotItem.ExtraOffer(offer), offer.operations.map { it.op }, offer.effect, offer.canApply)

    /**
     * Main's fit offer, which the exam strategy offer shares: adds its lessons when its numbers are
     * today's, and applies the numbers a check showed instead on the next tap. Otherwise it checks
     * today's first, in the slot's preview, and adds them only when they're the card's, while the
     * suggestion's opening that asked lasts: Not now, closing the suggestion, a recreated layout that
     * no longer shows it, or leaving the Plan drops the check, so a late answer adds nothing. A check
     * the plan refuses, or one that finds the plan already holds the offer, reads the plan again.
     */
    private fun addOffer(
        plan: Plan,
        item: SlotItem,
        operations: List<PlanOp>,
        effect: PlanEffect,
        canApply: Boolean,
    ) {
        val shown = slotPreviewState.value.of(operations, plan)
        if (canApply || (shown is PlanPreviewState.Ready && !shown.preview.unchanged && shown.preview.effect != null)) {
            addOfferLessons(item, operations)
            return
        }

        val request = PlanPreviewState.Loading(operations, plan)
        val opened = outcomes.suggestion.number
        slotPreviewState.value = request
        viewModelScope.launch {
            val result = store.preview(goalId, operations)
            if (result is MutationResult.Obsolete) return@launch
            val today = (result as? MutationResult.Done)?.value
            if (result.refused() || (today?.ready == true && today.unchanged)) {
                store.plan[goalId].refresh()
                slotPreviewState.compareAndSet(request, PlanPreviewState.Idle)
                return@launch
            }
            val same = today != null && today.ready && !today.unchanged && today.effect == effect
            val asking = opened == outcomes.suggestion.number
            var wanted = false
            slotPreviewState.update { current ->
                wanted = current === request && asking && request.matchesPlan(shownPlan())
                when {
                    current === request && !wanted -> PlanPreviewState.Idle
                    wanted && same -> PlanPreviewState.Idle
                    else -> current.resolve(request, today)
                }
            }
            if (wanted && same) addOfferLessons(item, operations)
        }
    }

    /**
     * The plan no longer holds what an offer asked for: it changed since it was read, on this device or another. Asking
     * again would be refused again, so the plan is read again and shows the offer it holds now, if any.
     */
    private fun MutationResult<*>.refused() = this is MutationResult.Failed && status == UNPROCESSABLE

    private fun addOfferLessons(
        item: SlotItem,
        operations: List<PlanOp>,
    ) = change(PlanPart.Suggestion, operations, PlanAsker.Offer(item))

    private fun ask(
        state: MutableStateFlow<PlanPreviewState>,
        plan: Plan,
        operations: List<PlanOp>,
    ) {
        val request = PlanPreviewState.Loading(operations, plan)
        state.value = request
        viewModelScope.launch {
            val result = store.preview(goalId, operations)
            if (result is MutationResult.Obsolete) return@launch
            state.update {
                when {
                    it !== request -> it
                    !request.matchesPlan(shownPlan()) -> PlanPreviewState.Idle
                    else -> it.resolve(request, (result as? MutationResult.Done)?.value)
                }
            }
        }
    }

    fun continueAtNextLevel() {
        if (nextLevelStart == NextLevelStart.Starting || nextLevelStart == NextLevelStart.Started) return
        nextLevelStart = NextLevelStart.Starting
        nextLevelFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            val result = store.continueAtNextLevel(goalId)
            nextLevelStart = if (result is MutationResult.Done) NextLevelStart.Started else NextLevelStart.Idle
            if (result is MutationResult.Failed) nextLevelFailure.send(started, Unit)
        }
    }

    private fun markFailed(
        part: PlanPart,
        editorOpened: Int,
    ) = outcomes.failedParts.send(editorOpened, failed + part)

    private fun retried(part: PlanPart) {
        outcomes.failedParts.value?.let { outcomes.failedParts.send(outcomes.editor.number, it - part) }
    }

    /** The editor opens without the change it showed last time, as main's does. */
    fun forgetLatest() {
        openings++
        editorChangeIds.value = emptySet()
        sheetAnswersState.value = emptyMap()
        outcomes.failedParts.clear()
    }

    private companion object {
        const val TOO_MANY_REQUESTS = 429
        const val UNPROCESSABLE = 422
    }
}

class PlanNavigationModel(
    private val goals: GoalSwitch,
) : ViewModel() {
    val visit = Visit()
    val event = visit.outcome<PlanArchive>()

    fun begin() = PlanArchive(visit.number, goals.revision)

    fun isCurrent(archive: PlanArchive) = archive.goalRevision == goals.revision

    fun archived(started: PlanArchive) {
        if (isCurrent(started)) event.send(started.visit, started)
    }
}
