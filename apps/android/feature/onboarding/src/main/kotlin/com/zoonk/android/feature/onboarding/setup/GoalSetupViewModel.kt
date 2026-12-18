package com.zoonk.android.feature.onboarding.setup

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.placementtest.Sitting
import com.zoonk.android.feature.profile.ProfileDraft
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.profile.profileSkipAll
import com.zoonk.android.feature.profile.suggestedSupports
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.PathOnboarding
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingAnswerInputQuestionsLater
import com.zoonk.api.models.PathOnboardingStep
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

/** The screens one per question, before placement and the plan, that the dots count. */
internal val QUESTION_SCREENS =
    setOf(
        PathOnboardingStep.CONTENT_COUNTRY,
        PathOnboardingStep.PURPOSE,
        PathOnboardingStep.ROLE,
        PathOnboardingStep.REASON,
        PathOnboardingStep.TARGET,
        PathOnboardingStep.TARGET_DATE,
        PathOnboardingStep.FOLLOW_UPS,
        PathOnboardingStep.EXAM_CHOICE,
        PathOnboardingStep.LEVEL,
        PathOnboardingStep.BUDDY,
        PathOnboardingStep.PLACEMENT,
    )

internal data class SetupProgress(
    val answered: Int,
    val total: Int,
)

/**
 * Placement is optional and has no dash. The plan is the last dash. The questions
 * about the learner share one dot, so the setup keeps one display throughout.
 * Each question counts once, where the learner meets it: an earlier one opened again from a later
 * screen keeps its place, and the screen it was opened from is still ahead. A question an answer adds gets its dash
 * then.
 */
internal fun setupProgress(
    flow: SetupFlow,
    followUpCount: Int,
    followUpIndex: Int,
): SetupProgress? {
    val steps = flow.stepsAhead
    val current = flow.current?.takeIf(::countsAsQuestion) ?: return null
    val ahead = steps.filter(::countsAsQuestion)
    val behind = flow.history.filter { countsAsQuestion(it) && (it == current || it !in ahead) }
    val order = (behind + current + ahead).map { if (it.profileQuestion != null) PathOnboardingStep.WORK else it }.distinct()
    val index = order.indexOf(if (current.profileQuestion != null) PathOnboardingStep.WORK else current)
    val followUps = order.indexOf(PathOnboardingStep.FOLLOW_UPS)
    if (followUps < 0 || followUpCount < 2) return SetupProgress(index, order.size)
    val extra = followUpCount - 1
    val offset =
        when {
            index < followUps -> 0
            index == followUps -> followUpIndex
            else -> extra
        }
    return SetupProgress(index + offset, order.size + extra)
}

internal enum class SetupExit { Back, FinishLater, CloseTest }

private fun countsAsQuestion(step: PathOnboardingStep) =
    step != PathOnboardingStep.PLACEMENT && (step in QUESTION_SCREENS || step.profileQuestion != null || step == PathOnboardingStep.PLAN)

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
    /** The learner asked to tailor the plan: every question, answering as the main action. */
    val tailor: Boolean = false,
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

    /** Required questions answered on this visit: the overview follows them, and no other visit brings it back. */
    private var requiredAnswered by mutableStateOf(handle.get<ArrayList<String>>(REQUIRED_ANSWERED).orEmpty().toSet())

    /** The overview shows next: a required answer on this visit led here, and Personalize isn't pressed yet. */
    val overviewOwed get() = requiredAnswered.isNotEmpty() && !overviewPassed

    /** The server stops listing a required question once it's answered, but Back still shows it as required. */
    fun isRequired(
        step: PathOnboardingStep,
        view: PathOnboarding,
    ) = step in view.required || step.value in requiredAnswered

    /** The overview's Personalize was pressed on this visit: the questions follow. */
    var overviewPassed by mutableStateOf(handle.get<Boolean>(OVERVIEW_PASSED) ?: false)
        private set

    fun passOverview() {
        overviewPassed = true
        handle[OVERVIEW_PASSED] = true
    }

    /** "Answer now" on the About-you intro, on this visit. */
    var aboutYouPassed by mutableStateOf(handle.get<Boolean>(ABOUT_YOU_PASSED) ?: false)
        private set

    fun passAboutYou() {
        aboutYouPassed = true
        handle[ABOUT_YOU_PASSED] = true
    }

    /** The overview's way to lesson 1 is saving. */
    var puttingOff by mutableStateOf(false)
        private set

    /** The questions are put off: the lesson 1 that was ready opens, or the wait shows (null). */
    val lessonFirst = visit.outcome<LessonFirst>()

    /**
     * The overview's "Play lesson 1" or "Wait for lesson 1": the plan's questions wait until after lesson 1, so its build
     * waits for none of them. Required questions stay. [lessonId] is lesson 1 when it's ready, to open once saved.
     */
    fun putQuestionsOff(lessonId: String?) {
        if (puttingOff || answerPending) return
        puttingOff = true
        clearFailure()
        val asked = visit.number
        val input =
            PathOnboardingAnswerInput.PathOnboardingAnswerInputQuestionsLaterValue(
                PathOnboardingAnswerInputQuestionsLater(PathOnboardingAnswerInputQuestionsLater.Question.QUESTIONS_LATER),
            )
        viewModelScope.launch {
            when (store.answer(goalId, input, tailor)) {
                is WriteOutcome.Done -> {
                    passOverview()
                    lessonFirst.send(asked, LessonFirst(lessonId))
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    failure.send(asked, SaveFailure())
                }
            }
            puttingOff = false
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

    fun begin(view: PathOnboarding) {
        if (!followed) {
            followed = true
            follower.follow(view.generationId)
        }
        if (flow.current == null) {
            update(SetupFlow(flow.goalId, view.steps.firstOrNull() ?: PathOnboardingStep.PLAN, answeredScreens(view), view.steps))
        }
        send()
    }

    /** A fresh read of the setup, such as on coming back from lesson 1: a question it no longer lists isn't kept. */
    fun read(view: PathOnboarding) {
        if (view.goal.id.toString() == flow.goalId) update(flow.read(view.steps, view.required))
    }

    /**
     * The words of each answer on its way, removed once the server has them unless the learner went Back and typed
     * newer ones.
     */
    private val unsentWords = mutableMapOf<Int, SentWords>()

    /** Bumped by Start over, so a reply to an answer from before it changes nothing. */
    private var answers = 0

    /**
     * Takes the answer for the screen shown and moves on at once; it goes out behind the learner, one at a time. An
     * answer that decides what follows (core's `decidesWhatFollows`) keeps its screen until it's saved. Says whether it
     * was taken: an answer for a screen no longer shown, or a second press, isn't. [words] are the fields it was
     * written in, whose unsent copy it clears once saved.
     */
    fun answer(
        input: PathOnboardingAnswerInput,
        profileAnswer: ProfileDraft? = null,
        words: List<String>? = null,
    ): Boolean {
        if (answerPending) return false
        val step = flow.current ?: return false
        val view = (store.onboarding(goalId, tailor).state.value as? LoadState.Loaded)?.value
        val next = flow.answering(input, step, waits = view?.decidesWhatFollows.orEmpty().contains(step))
        if (next === flow) return false
        exitRequested.clear()
        clearFailure()
        if (words != null) drafts?.sending(goalId, step.value)?.let { unsentWords[flow.queue.nextId] = SentWords(it, words) }
        update(next)
        if (step == PathOnboardingStep.BUDDY || view?.required?.contains(step) == true) {
            requiredAnswered = requiredAnswered + step.value
            handle[REQUIRED_ANSWERED] = ArrayList(requiredAnswered)
        }
        step.profileQuestion?.let { keepProfile(it, profileAnswer, view) }
        send()
        return true
    }

    private fun keepProfile(
        question: ProfileQuestion,
        answer: ProfileDraft?,
        view: PathOnboarding?,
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
        if (question == ProfileQuestion.CONDITIONS && flow.current == PathOnboardingStep.LEARNING_SUPPORT && support != null &&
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
            val outcome = store.answer(goal, answer.input, tailor)
            if (sentWith != answers) return@launch
            when (outcome) {
                is WriteOutcome.Done -> {
                    unsentWords.remove(answer.id)?.run { draft.replace(words, null) }
                    saved(answer, outcome.value)
                }

                is WriteOutcome.Refused -> {
                    unsentWords.remove(answer.id)
                    exitRequested.clear()
                    update(flow.refused(answer.id))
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

    /** A mission an answer finished: its one-screen story over the setup, which its Continue uncovers. */
    val missionsDone = visit.outcome<OnboardingMissions>()

    private fun saved(
        answer: QueuedAnswer,
        view: PathOnboarding,
    ) {
        view.onboardingMissions?.takeIf { it.finished.isNotEmpty() }?.let { missionsDone.send(visit.number, it) }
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

    var followUpIndex by mutableIntStateOf(0)
        private set

    fun nextFollowUp() {
        if (!answerPending && flow.current == PathOnboardingStep.FOLLOW_UPS) followUpIndex++
    }

    fun back() {
        if (answerPending) return
        if (flow.current == PathOnboardingStep.FOLLOW_UPS && followUpIndex > 0) {
            followUpIndex--
            return
        }
        val previous = flow.goingBack() ?: return
        if (previous.current == PathOnboardingStep.FOLLOW_UPS) {
            val view = (store.onboarding(goalId, tailor).state.value as? LoadState.Loaded)?.value
            followUpIndex =
                view
                    ?.followUps
                    .orEmpty()
                    .lastIndex
                    .coerceAtLeast(0)
        }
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
        update(flow.opening(PathOnboardingStep.TARGET_DATE))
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
        viewModelScope.launch { store.onboarding(goalId, tailor).refresh() }
    }

    private fun clearFailure() = failure.clear()

    private fun update(next: SetupFlow) {
        if (next.current != PathOnboardingStep.FOLLOW_UPS) followUpIndex = 0
        flow = next
        saved = next
    }
}

internal fun answeredScreens(view: PathOnboarding): List<PathOnboardingStep> =
    (view.goal.details["answered"] as? JsonArray)
        .orEmpty()
        .mapNotNull { answer -> PathOnboardingStep.entries.find { it.value == (answer as? JsonPrimitive)?.contentOrNull } }
        .filter { it in QUESTION_SCREENS || it.profileQuestion != null }

private class SentWords(
    val draft: DraftHandle<List<String>>,
    val words: List<String>,
)

/** Start over that failed on the setup's visit. */
internal class SaveFailure

/** Lesson 1 to open once the questions are put off, or none while it's written. */
internal data class LessonFirst(
    val lessonId: String?,
)

private const val OVERVIEW_PASSED = "overviewPassed"
private const val REQUIRED_ANSWERED = "requiredAnswers"
private const val ABOUT_YOU_PASSED = "aboutYouPassed"
