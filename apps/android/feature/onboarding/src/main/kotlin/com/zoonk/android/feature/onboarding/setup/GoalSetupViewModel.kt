package com.zoonk.android.feature.onboarding.setup

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.placementtest.Sitting
import com.zoonk.android.feature.profile.ProfileDraft
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.profile.profileSkipAll
import com.zoonk.android.feature.profile.suggestedSupports
import com.zoonk.api.models.Onboarding
import com.zoonk.api.models.OnboardingAnswerInput
import com.zoonk.api.models.OnboardingStep
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** The screens one per question, before placement and the plan, that the dots count. */
internal val QUESTION_SCREENS =
    setOf(
        OnboardingStep.CONTENT_COUNTRY,
        OnboardingStep.PURPOSE,
        OnboardingStep.ROLE,
        OnboardingStep.REASON,
        OnboardingStep.TARGET,
        OnboardingStep.TARGET_DATE,
        OnboardingStep.FOLLOW_UPS,
        OnboardingStep.EXAM_CHOICE,
        OnboardingStep.LEVEL,
        OnboardingStep.SCHEDULE,
        OnboardingStep.BUDDY,
        OnboardingStep.PLACEMENT,
    )

internal data class SetupProgress(
    val answered: Int,
    val total: Int,
)

/**
 * Placement is optional and the plan isn't a question, so neither counts, and placement shows no dots. The questions
 * about the learner share one dot, so the setup keeps one display throughout.
 * Each question counts once, where the learner meets it: an earlier one opened again from a later
 * screen keeps its place, and the screen it was opened from is still ahead. Until the count is known
 * there are no dots: a question whose answer can add one (core's `QUESTIONS_THAT_ADD_QUESTIONS`) is
 * current or ahead, and dots would promise an end that moves.
 */
internal fun setupProgress(
    flow: SetupFlow,
    steps: List<OnboardingStep>,
): SetupProgress? {
    val current = flow.current?.takeIf(::countsAsQuestion) ?: return null
    if ((steps + current).any { it in QUESTIONS_THAT_ADD_QUESTIONS }) return null
    val ahead = steps.filter(::countsAsQuestion)
    val behind = flow.history.filter { countsAsQuestion(it) && (it == current || it !in ahead) }
    val order = (behind + current + ahead).map { if (it.profileQuestion != null) OnboardingStep.WORK else it }.distinct()
    return SetupProgress(order.indexOf(if (current.profileQuestion != null) OnboardingStep.WORK else current), order.size)
}

/**
 * A work or career-change purpose asks the role next; a language reason that names a certificate asks
 * the exam's questions.
 */
private val QUESTIONS_THAT_ADD_QUESTIONS = setOf(OnboardingStep.PURPOSE, OnboardingStep.REASON)

internal enum class SetupExit { Back, FinishLater, CloseTest }

private fun countsAsQuestion(step: OnboardingStep) =
    (step in QUESTION_SCREENS || step.profileQuestion != null) && step != OnboardingStep.PLACEMENT

/**
 * Each answer is a POST from the learner's tap, and its reply is the goal's whole new setup. An answer shows the next
 * screen at once and goes out behind it ([SetupFlow]); only one that decides what follows keeps its screen until it's
 * saved.
 */
internal class GoalSetupViewModel(
    private val store: OnboardingStore,
    private val drafts: SetupDrafts?,
    private val handle: SavedStateHandle,
    goalId: String,
) : ViewModel() {
    /** This visit to the setup: what its saves lead to (a failure, lesson 1) shows only on it. */
    val visit = Visit()

    private var saved by handle.saved { SetupFlow(goalId) }
    private var savedProfiles by handle.saved { emptyMap<ProfileQuestion, ProfileDraft>() }
    private var profileDrafts by mutableStateOf(savedProfiles)
    var supportsSuggested by mutableStateOf(false)
        private set

    fun profileDraft(
        question: ProfileQuestionView,
        role: String?,
    ): ProfileDraft = profileDrafts[question.id] ?: ProfileDraft.from(question, role)

    fun changeProfile(
        question: ProfileQuestion,
        draft: ProfileDraft,
    ) {
        profileDrafts = profileDrafts + (question to draft)
        savedProfiles = profileDrafts - ProfileQuestion.CONDITIONS
    }

    /** The aim sheet's opening: a save asked from an earlier opening closes nothing in a later one. */
    val aimSheet = visit.opening()

    /** The aim the learner picked saved: the sheet that asked closes. */
    val aimSaved = aimSheet.outcome<Unit>()

    private val aimFailure = aimSheet.outcome<Unit>()

    /** The aim didn't save, said in the sheet that asked. */
    val aimFailed get() = aimFailure.value != null

    fun changeAim(
        plans: com.zoonk.android.feature.plan.PlanStore,
        aim: String,
    ) {
        if (isSaving) return
        isSaving = true
        aimFailure.clear()
        val sheet = aimSheet.number
        viewModelScope.launch {
            when (
                val result =
                    plans.change(
                        java.util.UUID.fromString(goalId),
                        listOf(
                            com.zoonk.android.feature.plan.PlanOp
                                .Aim(aim),
                        ),
                    )
            ) {
                is com.zoonk.android.data.MutationResult.Done -> {
                    if (result.value.status == com.zoonk.api.models.PlanChangeResult.Status.APPLIED) {
                        store.onboardings[goalId].refresh()
                        aimSaved.send(sheet, Unit)
                    } else {
                        aimFailure.send(sheet, Unit)
                    }
                }

                com.zoonk.android.data.MutationResult.Obsolete -> {}

                else -> {
                    aimFailure.send(sheet, Unit)
                }
            }
            isSaving = false
        }
    }

    /** A request a reclaimed process lost never answered, so it goes out again. */
    var flow by mutableStateOf(saved.unsent())
        private set

    /** The aim sheet's save; answers never wait for it or for one another. */
    var isSaving by mutableStateOf(false)
        private set

    private val failure = visit.outcome<SaveFailure>()

    /** Start over didn't go through; an answer's own failure is the queue's. */
    val saveFailed get() = failure.value != null

    var isStartingOver by mutableStateOf(false)
        private set

    private val exitRequested = visit.outcome<SetupExit>()
    val readyToLeave = visit.outcome<SetupExit>()

    val leaving get() = exitRequested.value

    /** Ordinary answers save behind the next question. Leaving waits for all of them. */
    val answerPending get() = flow.waitingOnAnswer || isStartingOver || leaving != null

    /** A placement test's question on screen: its bar takes the step dots' place, and its ✕ Back's. */
    var placementProgress by mutableStateOf<Sitting?>(null)

    val goalId: String get() = flow.goalId

    val follower =
        GenerationFollower(
            kind = GenerationKind.Placement,
            scope = viewModelScope,
            source = store.generations,
            readGenerationId = {
                store.generationRuns[this.goalId].run {
                    refresh()
                    (state.value as? LoadState.Loaded)?.value?.generationId
                }
            },
            restart = { (store.writeGoal(this.goalId) as? WriteOutcome.Done)?.value ?: error("The plan couldn't start again") },
        )

    private var followed = false

    fun begin(view: Onboarding) {
        if (!followed) {
            followed = true
            follower.follow(view.generationId)
        }
        if (flow.current == null) {
            update(SetupFlow(flow.goalId, view.steps.firstOrNull() ?: OnboardingStep.PLAN, answeredScreens(view), view.steps))
        }
        send()
    }

    /** The words of each answer on its way, removed once the server has them. */
    private val unsentWords = mutableMapOf<Int, DraftHandle<List<String>>?>()

    /** Bumped by Start over, so a reply to an answer from before it changes nothing. */
    private var answers = 0

    /**
     * Takes the answer for the screen shown and moves on at once; it goes out behind the learner, one at a time. An
     * answer that decides what follows (core's `decidesWhatFollows`) keeps its screen until it's saved. Says whether it
     * was taken: an answer for a screen no longer shown, or a second press, isn't.
     */
    fun answer(
        input: OnboardingAnswerInput,
        profileAnswer: ProfileDraft? = null,
    ): Boolean {
        if (leaving != null) return false
        val step = flow.current ?: return false
        val view = (store.onboardings[goalId].state.value as? LoadState.Loaded)?.value
        val next = flow.answering(input, step, waits = view?.decidesWhatFollows.orEmpty().contains(step))
        if (next === flow) return false
        exitRequested.clear()
        clearFailure()
        unsentWords[flow.queue.nextId] = drafts?.sending(goalId, step.value)
        update(next)
        step.profileQuestion?.let { keepProfile(it, profileAnswer, view) }
        send()
        return true
    }

    private fun keepProfile(
        question: ProfileQuestion,
        answer: ProfileDraft?,
        view: Onboarding?,
    ) {
        if (answer == null) {
            // Skipping conditions takes back the supports their picks prechecked.
            val unchecks = question == ProfileQuestion.CONDITIONS && supportsSuggested
            profileDrafts = profileDrafts - question - if (unchecks) setOf(ProfileQuestion.LEARNING_SUPPORT) else emptySet()
            savedProfiles = profileDrafts - ProfileQuestion.CONDITIONS
            if (unchecks) supportsSuggested = false
            return
        }
        val support = view?.profile?.questions?.find { it.id == ProfileQuestion.LEARNING_SUPPORT }
        val suggestions = suggestedSupports(answer.picks)
        if (question == ProfileQuestion.CONDITIONS && flow.current == OnboardingStep.LEARNING_SUPPORT && support != null &&
            suggestions.isNotEmpty() && ProfileQuestion.LEARNING_SUPPORT !in profileDrafts
        ) {
            val previous = ProfileDraft.from(support)
            changeProfile(
                ProfileQuestion.LEARNING_SUPPORT,
                previous.copy(picks = (previous.picks + suggestions).distinct(), declined = false),
            )
            supportsSuggested = true
        }
    }

    /** Sends the oldest answer not saved yet, unless one is out, a save failed or a refusal holds the rest. */
    private fun send() {
        val answer = flow.queue.toSend ?: return
        update(flow.sending(answer.id))
        val sentWith = answers
        val goal = goalId
        viewModelScope.launch {
            val outcome = store.answer(goal, answer.input)
            if (sentWith != answers) return@launch
            when (outcome) {
                is WriteOutcome.Done -> {
                    unsentWords.remove(answer.id)?.remove()
                    saved(answer, outcome.value)
                }

                is WriteOutcome.Refused -> {
                    unsentWords.remove(answer.id)
                    exitRequested.clear()
                    update(flow.refused(answer.id, outcome.refusal as? Refusal.DayTooShort))
                }

                WriteOutcome.Failed -> {
                    exitRequested.clear()
                    update(flow.failed())
                }

                WriteOutcome.Obsolete -> {
                    exitRequested.clear()
                    update(flow.failed())
                }
            }
            send()
            leaveWhenSaved()
        }
    }

    private fun saved(
        answer: QueuedAnswer,
        view: Onboarding,
    ) {
        val goalId = view.goal.id.toString()
        val movedGoal = goalId != flow.goalId
        update(flow.saved(answer.id, goalId, view.steps))
        if (answer.skipsProfile) {
            profileDrafts = emptyMap()
            savedProfiles = emptyMap()
            supportsSuggested = false
        }
        // "Pass an exam" moved a language goal to an exam goal, whose curriculum starts now.
        if (movedGoal) {
            followed = true
            follower.follow(view.generationId)
        }
    }

    /** "Try again" on a save that didn't go through: the answers go out again from the oldest. */
    fun retry() {
        update(flow.retrying())
        send()
    }

    /**
     * Leaving waits for the answers on their way. Once one failed or was refused, it goes now: what didn't save is asked
     * again next time, so a learner with no network is never held here.
     */
    fun requestExit(exit: SetupExit) {
        if (isStartingOver || leaving != null) return
        val queue = flow.queue
        if (queue.failed || queue.refused != null) {
            answers++
            unsentWords.clear()
            update(flow.dropped())
            readyToLeave.send(visit.number, exit)
            return
        }
        exitRequested.send(visit.number, exit)
        send()
        leaveWhenSaved()
    }

    private fun leaveWhenSaved() {
        if (flow.queue.answers.isEmpty()) leaving?.let { readyToLeave.send(visit.number, it) }
    }

    fun back() {
        if (answerPending) return
        val previous = flow.goingBack() ?: return
        exitRequested.clear()
        clearFailure()
        update(previous)
    }

    fun skipProfiles(forever: Boolean) {
        answer(profileSkipAll(forever))
    }

    /** The time question's link to the date question: its Back returns to the time unchanged. */
    fun changeDate() {
        if (answerPending) return
        exitRequested.clear()
        clearFailure()
        update(flow.opening(OnboardingStep.TARGET_DATE))
    }

    /** Start over archived what this setup made: the learner starts again from their words. */
    val startedOver = visit.outcome<Unit>()

    /** Answers not sent yet are dropped, and a reply still on its way changes nothing. */
    fun startOver(goalIds: List<String>) {
        if (answerPending) return
        isStartingOver = true
        exitRequested.clear()
        answers++
        unsentWords.clear()
        update(flow.dropped())
        clearFailure()
        val started = visit.number
        viewModelScope.launch {
            if (store.startOver(goalIds) is WriteOutcome.Done) startedOver.send(started, Unit) else failure.send(started, SaveFailure())
            isStartingOver = false
        }
    }

    fun reload() {
        viewModelScope.launch { store.onboardings[goalId].refresh() }
    }

    private fun clearFailure() = failure.clear()

    private fun update(next: SetupFlow) {
        flow = next
        saved = next
    }
}

internal fun answeredScreens(view: Onboarding): List<OnboardingStep> =
    (view.goal.details["answered"] as? JsonArray)
        .orEmpty()
        .mapNotNull { answer -> OnboardingStep.entries.find { it.value == (answer as? JsonPrimitive)?.contentOrNull } }
        .filter { it in QUESTION_SCREENS || it.profileQuestion != null }

/** Start over that failed on the setup's visit. */
internal class SaveFailure
