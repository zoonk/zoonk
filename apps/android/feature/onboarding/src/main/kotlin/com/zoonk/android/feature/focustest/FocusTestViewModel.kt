package com.zoonk.android.feature.focustest

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.setup.item
import com.zoonk.android.feature.onboarding.setup.refreshed
import com.zoonk.android.feature.placementtest.AskedStart
import com.zoonk.android.feature.placementtest.TestVisit
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.tap
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.api.models.FocusTest
import com.zoonk.api.models.FocusTestSitting
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.PathPlanChangeDecisionInput
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementLength
import com.zoonk.api.models.PlanChange
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

/** The button a save started from, which shows it's busy while the other waits. */
internal enum class Pressed { Main, Other }

@Serializable
internal data class FocusSubmission(
    val answer: Answer?,
    val durationMs: Long,
    val answered: Long,
)

private data class FailedSubmission(
    val key: String,
    val sent: FocusSubmission,
    val count: Int,
)

private val FocusTestPhase.Question.draftKey get() = "focus.unsent.${sitting.id}.${item.itemId}"

/** The learner's answer to the checkpoint's proposed focus, and the change as it now stands. */
internal data class ProposalAnswer(
    val status: PathPlanChangeDecisionInput.Status,
    val change: PlanChange,
)

/** What the host saves when the learner leaves the test: onboarding its step; a plan nothing. */
internal typealias LeaveTest = suspend () -> WriteOutcome<*>

/**
 * An exam goal's Focus test, in onboarding or opened from the plan. Starting, answering and closing
 * are POSTs from the learner's taps; opening it only reads. Leaving saves [hostSave], then publishes
 * [left] for the host's screen to act on. [askedFor]: the learner already asked for the test (the level
 * question, Learn's "Start the test"), so its offer starts on its own.
 */
internal class FocusTestViewModel(
    private val goalId: String,
    private val store: OnboardingStore,
    private val plans: PlanStore,
    handle: SavedStateHandle,
    private val askedFor: Boolean = false,
    private val hostSave: LeaveTest = { WriteOutcome.Done(Unit) },
) : ViewModel() {
    /** This visit to the test: leaving it, and a save that fails, show only on it. */
    val visit = Visit()

    /** What closing the test finished, played over wherever the learner goes from it. */
    private var earned: OnboardingMissions? = null

    override fun onCleared() = store.missionMoments.hear(earned)

    /** The learner left the test and the host saved it: the host goes on. */
    val left = visit.outcome<Unit>()

    /** When this visit began and whether it opened a sitting, for the first question's analytics. */
    val sitting = TestVisit()

    /** The button whose save failed on this visit. */
    private val failure = visit.outcome<Pressed>()
    private val saveFailure = visit.outcome<FailedSubmission>()
    private val askedStart = AskedStart(visit)

    private var savedEntered by handle.saved { false }

    /** The learner started a sitting in this visit, so its wait shows instead of the offer or the last result. */
    private var entered by mutableStateOf(savedEntered)

    private var closed by mutableStateOf<FocusTest?>(null)

    /** Sittings entered in this visit: a proposal's answer belongs to the result before the next one. */
    private var sittings = 0

    var pressed by mutableStateOf<Pressed?>(null)
        private set

    val failed get() = failure.value != null

    fun failedOn(button: Pressed) = failure.value == button

    var answering by mutableStateOf(false)
        private set

    /** Answers or a stop that didn't save on this visit, said on the question they came from. */
    val saveFailures get() = saveFailure.value?.count ?: 0

    fun held(question: FocusTestPhase.Question) = saveFailure.value?.takeIf { it.key == question.draftKey }?.sent

    suspend fun restore(question: FocusTestPhase.Question) {
        val asked = visit.number
        if (busy || held(question) != null) return
        val sent = store.openDraft(question.draftKey, FocusSubmission.serializer())?.value?.first() ?: return
        if (!busy && sent.answered == question.sitting.answered) {
            saveFailure.send(asked, FailedSubmission(question.draftKey, sent, 1))
        }
    }

    fun retry(question: FocusTestPhase.Question) {
        val sent = held(question) ?: return
        if (sent.answer == null) stop(question) else answer(question, sent.answer, sent.durationMs)
    }

    private fun failed(
        asked: Int,
        question: FocusTestPhase.Question,
        sent: FocusSubmission,
    ) {
        val previous = if (held(question) == null) 0 else saveFailures
        saveFailure.send(asked, FailedSubmission(question.draftKey, sent, previous + 1))
    }

    /** The proposal accepted after its numbers moved, as it now stands: the result asks again with today's. */
    var repricedProposal by mutableStateOf<PlanChange?>(null)
        private set

    var proposalAnswer by mutableStateOf<ProposalAnswer?>(null)
        private set

    var deciding by mutableStateOf<PathPlanChangeDecisionInput.Status?>(null)
        private set

    private val decisionFailure = visit.outcome<Unit>()

    /** The answer to the result's proposal didn't save, on this visit. */
    val decisionFailed get() = decisionFailure.value != null

    val busy get() = pressed != null || answering

    fun phase(placement: LoadState<Placement>): FocusTestPhase {
        val phase = focusTestPhase(placement, entered, closed)
        return when {
            !askedFor || phase !is FocusTestPhase.Offer -> phase
            failed -> FocusTestPhase.StartFailed
            else -> FocusTestPhase.Starting
        }
    }

    /** One of the wait's reads: true when it came back. */
    suspend fun check(): Boolean = store.placements[goalId].refreshed()

    /** [length]: the one the learner picked; the one offered first without it. */
    fun start(length: PlacementLength? = null) =
        save(Pressed.Main) { asked ->
            sitting.started()
            when (val started = store.startPlacementSitting(goalId, length)) {
                is WriteOutcome.Done -> {
                    enter()
                    started.value.sittingOver()?.let { close(asked, it) } ?: true
                }

                WriteOutcome.Obsolete -> {
                    true
                }

                else -> {
                    false
                }
            }
        }

    /** The result's full test: the same start, from its other button. */
    fun continueTest() =
        save(Pressed.Other) {
            sitting.started()
            val started = store.startPlacementSitting(goalId, PlacementLength.WHOLE_COURSE)
            if (started is WriteOutcome.Done) enter()
            started !is WriteOutcome.Failed && started !is WriteOutcome.Refused
        }

    /** A learner who asked for the test on the level question, or pressed Learn's "Start the test", goes straight in. */
    fun startAsked() {
        if (askedStart.take(busy)) start()
    }

    fun answer(
        question: FocusTestPhase.Question,
        answer: Answer,
        durationMs: Long,
    ) {
        val tap = answer.tap() ?: return
        if (busy) return
        answering = true
        failure.clear()
        val asked = visit.number
        viewModelScope.launch {
            val draft = store.openDraft(question.draftKey, FocusSubmission.serializer())
            val submission = FocusSubmission(answer, durationMs, question.sitting.answered)
            draft?.save(submission)
            val attemptId = UUID.fromString(question.sitting.id)
            when (val sent = store.answerPlacement(goalId, question.item.itemId, tap, durationMs, attemptId)) {
                is WriteOutcome.Done -> {
                    draft?.replace(submission, null)
                    saveFailure.clear()
                    // A sitting that's over closes in the same save; if that fails, its screen holds the retry.
                    val ended = sent.value.placement.sittingOver()
                    if (ended?.id == question.sitting.id && !close(asked, ended)) failure.send(asked, Pressed.Main)
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    val current =
                        if (check()) {
                            store.placements[goalId]
                                .state.value.value
                        } else {
                            null
                        }
                    if (current == null ||
                        (current.focusTest?.sitting?.id == question.sitting.id && current.next?.item()?.itemId == question.item.itemId)
                    ) {
                        failed(asked, question, submission)
                    } else {
                        draft?.replace(submission, null)
                        saveFailure.clear()
                    }
                }
            }
            answering = false
        }
    }

    /** "Stop and use my answers": closes the sitting with what it has. */
    fun stop(question: FocusTestPhase.Question) {
        if (busy) return
        answering = true
        val asked = visit.number
        viewModelScope.launch {
            val draft = store.openDraft(question.draftKey, FocusSubmission.serializer())
            val submission = FocusSubmission(null, 0, question.sitting.answered)
            draft?.save(submission)
            if (!close(asked, question.sitting)) {
                failed(asked, question, submission)
            } else {
                draft?.replace(submission, null)
                saveFailure.clear()
            }
            answering = false
        }
    }

    /** "See my result" on a sitting that's over. */
    fun finish(sitting: FocusTestSitting) = save(Pressed.Main) { close(it, sitting) }

    /** A learner who never started has nothing to close on a plan that's already theirs. */
    fun leave(
        closes: Boolean,
        sitting: FocusTestSitting? = null,
    ) = save(Pressed.Other) { if (closes) close(it, sitting) else handBack(it) }

    fun done() = save(Pressed.Main) { handBack(it) }

    fun decide(
        change: PlanChange,
        status: PathPlanChangeDecisionInput.Status,
    ) {
        if (deciding != null) return
        val on = sittings
        deciding = status
        decisionFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            val result = plans.decideChange(UUID.fromString(goalId), change, status)
            if (on != sittings) return@launch
            when (result) {
                is MutationResult.Done -> {
                    val saved = result.value
                    val repriced = status == PathPlanChangeDecisionInput.Status.APPLIED && saved.status == PlanChange.Status.PROPOSED
                    repricedProposal = saved.takeIf { repriced }
                    proposalAnswer = ProposalAnswer(status, saved).takeIf { !repriced }
                }

                is MutationResult.Failed -> {
                    decisionFailure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            deciding = null
        }
    }

    /** A sitting's answers make a new result, so the answer to the last result's proposal stays with it. */
    private fun enter() {
        entered = true
        savedEntered = true
        closed = null
        sittings++
        proposalAnswer = null
        repricedProposal = null
        deciding = null
        decisionFailure.clear()
    }

    /** Closing applies the answers; a test that still has none is only skipped, and the host moves on. */
    private suspend fun close(
        asked: Int,
        sitting: FocusTestSitting?,
    ): Boolean {
        val finished =
            store.finishPlacement(
                goalId,
                fromScratch = false,
                attemptId = sitting?.let { UUID.fromString(it.id) },
                answered = sitting?.answered ?: 0L,
            )
        if (finished == WriteOutcome.Obsolete) return true
        if (finished !is WriteOutcome.Done) {
            if (!check()) return false
            val current =
                store.placements[goalId]
                    .state.value.value
                    ?.focusTest
                    ?.sitting
            return current?.id != sitting?.id || current?.answered != sitting?.answered
        }
        earned = finished.value.onboardingMissions
        val test = finished.value.focusTest?.takeIf { it.checkpoint != null } ?: return handBack(asked)
        entered = false
        savedEntered = false
        closed = test
        return true
    }

    /** The host saves the test left, then goes on while the visit that [asked] lasts. */
    private suspend fun handBack(asked: Int): Boolean {
        val saved = hostSave()
        if (saved is WriteOutcome.Done) left.send(asked, Unit)
        return saved is WriteOutcome.Done || saved == WriteOutcome.Obsolete
    }

    /** [action] gets the visit it was asked on, and says whether it saved. */
    private fun save(
        button: Pressed,
        action: suspend (asked: Int) -> Boolean,
    ) {
        if (busy) return
        pressed = button
        failure.clear()
        val asked = visit.number
        viewModelScope.launch {
            if (!action(asked)) failure.send(asked, button)
            pressed = null
        }
    }
}
