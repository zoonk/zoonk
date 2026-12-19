package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.goalLimitReason
import com.zoonk.android.feature.onboarding.sendAttempt
import com.zoonk.android.feature.onboarding.startError
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.BuddyInput
import com.zoonk.api.models.GoalClarificationAnswer
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.MaterialQuestionAnswer
import com.zoonk.api.models.OnboardingFirstLesson
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.PathGoalCreateInput
import com.zoonk.api.models.PathGoalUnderstanding
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathOnboardingDraftEdit
import com.zoonk.api.models.SetupReplacement
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable
enum class MaterialIntent { Exam, Understand, Questions }

@Serializable
sealed interface StartScreen {
    @Serializable
    data object Entry : StartScreen

    @Serializable
    data object Questions : StartScreen

    /** Material sent with no words: what the learner wants from it. */
    @Serializable
    data object Intent : StartScreen

    @Serializable
    data class Sending(
        val goal: String,
        val words: String = goal,
    ) : StartScreen

    /** [turn]: an earlier question the learner went back to, by its place among the draft's answers. */
    @Serializable
    data class Draft(
        val id: String,
        val turn: Int? = null,
    ) : StartScreen
}

@Serializable
data class ConfirmedCard(
    val draftId: String,
    val goalIds: List<String>,
    val activeGoalsLeft: Long?,
)

/** What survives process death: the screen, the words and the box's material, not what was on its way. */
@Serializable
data class StartFlowState(
    val screen: StartScreen = StartScreen.Entry,
    val material: List<KeptChip> = emptyList(),
    val owner: String? = null,
    val editingMaterial: Boolean = false,
    val firstQuestion: String? = null,
    /** When the wait for the draft's read began on this device: its send, a Try again that starts it over or the screen opening on it. */
    val waitStartedAt: Long? = null,
    val attemptId: String? = null,
)

enum class WaitlistOutcome { Joined, SignInRequired, Failed }

private val ANSWERED_DRAFT = setOf(PathOnboardingDraft.Status.UNDERSTANDING, PathOnboardingDraft.Status.UNDERSTOOD)

/**
 * What a goal made from a draft opens: its setup ([Setup], the overview once its required questions are answered), its
 * questions at once ([Personalize], the overview passed), lesson 1 first ([LessonFirst], made with the questions put
 * off), or the explanation a question asks for.
 */
sealed interface GoalOpens {
    data object Setup : GoalOpens

    data object Explanation : GoalOpens

    data object Personalize : GoalOpens

    data object LessonFirst : GoalOpens
}

data class CreatedGoal(
    val id: String,
    val opens: GoalOpens,
    val firstLesson: OnboardingFirstLesson? = null,
    val missions: OnboardingMissions? = null,
)

/**
 * Reading words, reading them again and creating goals are POSTs from the learner's taps; opening a draft only reads it.
 * [attach] opens with the paperclip's menu, for a paperclip pressed on a goal box outside the start screen.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class StartGoalViewModel(
    private val store: OnboardingStore,
    private val handle: SavedStateHandle,
    goal: String?,
    draftId: String?,
    private val planId: String?,
    private val analytics: EventTracker = EventTracker {},
    attach: Boolean = false,
    /** Saves the learner's buddy, picked before a first goal is made. */
    private val saveBuddy: suspend (Buddy.Kind, String?) -> Boolean = { _, _ -> false },
) : ViewModel() {
    /** This visit to the start screen: the goal it made opens, or its failure shows, only on it. */
    val visit = Visit(::stopWaiting)

    /** The goal the card made, for the screen to open. */
    val created = visit.outcome<CreatedGoal>()

    /** The choice's card opened to change what was read; Done closes it. */
    var editsCard by mutableStateOf(handle.get<Boolean>(EDITS_CARD) ?: false)
        private set

    fun editCard(edits: Boolean) {
        editsCard = edits
        handle[EDITS_CARD] = edits
    }

    /** The buddy was picked on this visit, so the draft shows its overview next. */
    var buddyChosen by mutableStateOf(handle.get<Boolean>(BUDDY_CHOSEN) ?: false)
        private set

    var isSavingBuddy by mutableStateOf(false)
        private set

    private val buddyFailure = visit.outcome<Unit>()

    val buddyFailed get() = buddyFailure.value != null

    /**
     * Saves the first goal's buddy. A goal with required questions left is made at once ([createWith]): those are asked
     * in its setup, with the buddy saying why, before its overview.
     */
    fun chooseBuddy(
        buddy: BuddyInput,
        createWith: PathGoalCreateInput?,
    ) {
        if (isSavingBuddy || isCreating) return
        isSavingBuddy = true
        buddyFailure.clear()
        val asked = visit.number
        val kind = Buddy.Kind.entries.first { it.value == buddy.kind.value }
        viewModelScope.launch {
            val saved = saveBuddy(kind, buddy.name)
            isSavingBuddy = false
            if (asked != visit.number) return@launch
            if (!saved) {
                buddyFailure.send(asked, Unit)
                return@launch
            }
            buddyChosen = true
            handle[BUDDY_CHOSEN] = true
            createWith?.let { create(it, GoalOpens.Setup) }
        }
    }

    /** What the press that's making the goal starts, so only that control is busy. */
    var creatingStart by mutableStateOf<GoalOpens?>(null)
        private set

    private val creationFailure = visit.outcome<GoalError>()

    private var saved by handle.saved {
        StartFlowState(
            screen = draftId?.let(StartScreen::Draft) ?: StartScreen.Entry,
            waitStartedAt = draftId?.let { System.currentTimeMillis() },
        )
    }

    var flow by mutableStateOf(
        saved.let {
            if (it.screen is StartScreen.Sending) it.copy(screen = StartScreen.Entry) else it
        },
    )
        private set

    private val replacementFailure = visit.outcome<GoalError>()
    val replacementError get() = replacementFailure.value

    private var savedCard by handle.saved<ConfirmedCard?> { null }
    var confirmed by mutableStateOf(savedCard)
        private set

    private fun rememberCard(card: ConfirmedCard?) {
        confirmed = card
        savedCard = card
    }

    var entryError by mutableStateOf<GoalError?>(null)
        private set

    /** Ids of attached material the last send found gone, marked until it's removed or added again. */
    var gone by mutableStateOf(emptySet<String>())
        private set

    /** A draft whose read hit a limit when started again. */
    var draftLimit by mutableStateOf<GoalError?>(null)
        private set

    /** The read finished, but reading its result didn't. */
    var readFailed by mutableStateOf(false)
        private set

    var isCreating by mutableStateOf(false)
        private set

    val creationError get() = creationFailure.value

    var waitlist by mutableStateOf<WaitlistOutcome?>(null)
        private set

    var isJoining by mutableStateOf(false)
        private set

    /** The paperclip's menu opens once with the screen, for a paperclip pressed outside it. */
    val opensAttach = attach

    /** A learner without an account reached for the paperclip: the box says what an account adds. */
    var signUpAsked by mutableStateOf(attach)
        private set

    private val freshStart = draftId == null && planId == null && goal.isNullOrBlank() && !attach
    internal var unsent by mutableStateOf<UnsentMaterial?>(null)
        private set

    /** The material in the box, kept across a reclaimed process. */
    val composer =
        MaterialComposer(
            store,
            viewModelScope,
            visit,
            restored = saved.material,
            onSaved = { material ->
                update { it.copy(material = material) }
                if (flow.screen == StartScreen.Entry) unsent?.change(material)
            },
        )

    /** A visit to "What do you want to do?": a pick waiting for held material to register goes on only while it lasts. */
    val intentVisit = visit.opening()
    val materialEditVisit = visit.opening()
    val materialWords = handle.saveable(key = "materialWords", saver = TextFieldState.Saver) { TextFieldState() }

    /** Text held on the device being registered before the goal goes with it. */
    var isRegistering by mutableStateOf(false)
        private set

    var turns by mutableStateOf(emptyList<MaterialTurn>())
        private set

    /** The question on its way: asked, waiting for its answer or for the material to be read. */
    var asking by mutableStateOf<String?>(null)
        private set

    val isAsking get() = asking != null

    private var askJob: Job? = null

    /** Words sent while material was still being added: they go once it's added, with it. */
    var heldGoal by mutableStateOf<String?>(null)
        private set

    /** The question being typed, kept here so one that comes back unasked returns to the box. */
    val question = handle.saveable(key = "materialQuestion", saver = TextFieldState.Saver) { TextFieldState() }

    var isRetrying by mutableStateOf(false)
        private set

    /** The fact being fixed in place, its save on its way, and the last one that didn't save. */
    var editing by mutableStateOf<String?>(null)
        private set

    var savingEdit by mutableStateOf<String?>(null)
        private set

    private val editFailure = visit.outcome<String>()

    val failedEdit get() = editFailure.value

    /** The session this flow's words, material and answers belong to. */
    private var sessionKey: String? = saved.owner
    private var sessionHasAccount = saved.owner != null

    /** The run the screen's draft is read by, so the same run isn't followed from the start again. */
    private var followed: String? = null

    val follower =
        GenerationFollower(
            kind = GenerationKind.Understanding,
            scope = viewModelScope,
            source = store.generations,
            restart = ::restartRead,
        )

    init {
        viewModelScope.launch {
            follower.run.collect { run -> if (run.status == GenerationRun.Status.Ready) loadRead() }
        }
    }

    val words =
        handle.saveable(key = "goalWords", saver = TextFieldState.Saver) {
            TextFieldState((saved.screen as? StartScreen.Sending)?.words ?: goal.orEmpty())
        }

    /** Material a screenshot or a test puts in the box, as a draft brings it back. */
    fun setAttached(attached: List<AttachedSource>) = composer.show(attached)

    /** The paperclip, a picture or a held paste from a learner without an account: the box says to make one. */
    fun askSignUp() {
        signUpAsked = true
    }

    /** A paste the box doesn't keep as words; false leaves it there. */
    fun paste(
        material: PastedMaterial,
        hasAccount: Boolean,
        canUpload: Boolean,
        language: String,
    ): Boolean {
        val taken = composer.paste(material, hasAccount, canUpload && composer.uploadsOpen, language)
        if (taken && !hasAccount) askSignUp()
        return taken
    }

    fun addFile(
        file: PickedFile,
        language: String,
        preview: String? = null,
    ) = composer.addFile(file, language, preview)

    /** Pictures a keyboard sent or a drag dropped on the box, each with what shows it on its chip. */
    fun receivePictures(
        pictures: List<Pair<PickedFile, String?>>,
        hasAccount: Boolean,
        canUpload: Boolean,
        language: String,
    ) {
        when {
            !hasAccount -> {
                askSignUp()
            }

            !canUpload || !composer.uploadsOpen -> {}

            else -> {
                pictures.forEach { (file, preview) -> addFile(file, language, preview) }
            }
        }
    }

    /** What a goal box outside Start handed over as it opened Start; a link that can't be added goes in as words. */
    fun takeHandedOver(
        hasAccount: Boolean,
        canUpload: Boolean,
        language: String,
    ) {
        val pasted = store.takeHandedOver() ?: return
        if (!paste(pasted, hasAccount, canUpload, language) && pasted is PastedMaterial.Link) {
            words.edit { append(if (length == 0) pasted.url else " ${pasted.url}") }
        }
    }

    /** A held text back in the words, after them; the sheet offers it only while both fit. */
    fun putBack(key: String) {
        // On a line of its own under the words, its line breaks kept, as main's box puts it back.
        val text = composer.takeText(key) ?: return
        words.edit {
            val typed = toString().trimEnd()
            replace(0, length, if (typed.isBlank()) text else "$typed\n$text")
        }
    }

    /** Back from what the material is for: the box as the learner left it. */
    fun backToBox() = update { it.copy(screen = StartScreen.Entry) }

    fun leaveQuestions() {
        val original = flow.firstQuestion
        showEntry(original ?: question.text.toString())
        turns = emptyList()
        if (original == null || question.text.toString() == original) question.clearText()
    }

    fun removeAttached(key: String) {
        gone -= key
        composer.remove(key)
    }

    /** Sending is the request: a question about material still being read is asked again every few seconds until it's read. */
    fun ask(language: String) {
        val asked = question.text.trim().toString()
        if (isAsking || asked.isEmpty()) return
        question.clearText()
        ask(asked, language)
    }

    private fun ask(
        asked: String,
        language: String,
    ) {
        if (isAsking) return
        asking = asked
        askJob =
            viewModelScope.launch {
                val outcome = askOnceRead(asked, language)
                if (outcome != WriteOutcome.Obsolete) turns = turns + MaterialTurn(asked, outcome)
                asking = null
            }
    }

    private suspend fun askOnceRead(
        asked: String,
        language: String,
    ): WriteOutcome<MaterialQuestionAnswer> {
        while (true) {
            val outcome = store.askMaterial(asked, composer.sourceIds, language)
            if (outcome != WriteOutcome.Refused(Refusal.MaterialReading)) return outcome
            delay(READ_CHECK)
        }
    }

    /**
     * Words go with the material and say what it's for; material alone asks what the learner wants from it first. Words
     * sent while material is being added wait for it. With neither, as when everything a send waited for was taken out,
     * nothing goes.
     */
    fun submit(
        typed: String,
        language: String,
    ) {
        if (composer.isAdding) {
            heldGoal = typed
            return
        }
        heldGoal = null
        if (composer.chips.isEmpty() && typed.isBlank()) return
        when {
            composer.chips.isEmpty() -> send(typed, language)

            typed.isBlank() -> update { it.copy(screen = StartScreen.Intent) }

            composer.chips.none { it.held } -> send(typed, language)

            // Material added while the rest was registered goes too: submitted again, a file still being added is waited for.
            else -> registerThen(language, visit) { submit(typed, language) }
        }
    }

    /** Words held while material was added go once it is; if it couldn't be, nothing is sent and the box says why. */
    fun sendHeld(language: String) {
        val held = heldGoal ?: return
        if (composer.isAdding) return
        if (composer.failure != null) {
            heldGoal = null
            return
        }
        submit(held, language)
    }

    /** The learner's pick for material sent with no words: questions stay here, and the rest are read as [materialGoal]. */
    fun pick(
        intent: MaterialIntent,
        materialGoal: String,
        language: String,
    ) = registerThen(language, intentVisit) {
        if (intent == MaterialIntent.Questions) {
            unsent?.complete()
            update { it.copy(screen = StartScreen.Questions, firstQuestion = null) }
        } else {
            send(materialGoal, language, words = "", intent = intent)
        }
    }

    /**
     * Text held on the device is registered first; if a piece can't be, nothing is sent and the box says why. What
     * follows belongs to [asker]'s visit: left before the material is registered, nothing is sent or opened. What was
     * registered stays in the box.
     */
    private fun registerThen(
        language: String,
        asker: Visit,
        then: () -> Unit,
    ) {
        if (isRegistering) return
        if (composer.chips.none { it.held }) {
            then()
            return
        }
        isRegistering = true
        val asked = asker.number
        viewModelScope.launch {
            val registered = composer.registerHeld(language)
            isRegistering = false
            when {
                asker.number != asked -> {}

                registered -> {
                    then()
                }

                flow.screen == StartScreen.Intent -> {
                    update { it.copy(screen = StartScreen.Entry) }
                }
            }
        }
    }

    /**
     * One goal on its way at a time; a goal that isn't read gives the entry back its [words], what the learner typed. Only
     * a pick on the intent screen says what the material is for ([intent]); typed words say it themselves.
     */
    fun send(
        goal: String,
        language: String,
        words: String = goal,
        intent: MaterialIntent? = null,
    ) {
        if (flow.screen is StartScreen.Sending) return
        val card = (flow.screen as? StartScreen.Draft)?.takeIf { confirmed != null }
        val sourceIds = composer.sourceIds.map(UUID::fromString).ifEmpty { null }
        val materialIntent =
            when (intent.takeIf { sourceIds != null }) {
                MaterialIntent.Exam -> GoalUnderstandingInput.MaterialIntent.EXAM
                MaterialIntent.Understand -> GoalUnderstandingInput.MaterialIntent.UNDERSTAND
                MaterialIntent.Questions, null -> null
            }
        val fromEntry = flow.screen == StartScreen.Entry || flow.screen == StartScreen.Intent
        val submittedMaterial = fromEntry && sourceIds != null
        val original =
            confirmed?.takeIf { fromEntry }?.let {
                store.drafts[it.draftId]
                    .state.value.value
            }
        if (original != null && goal == original.prompt && original.sources.map { it.id } == sourceIds.orEmpty() &&
            (materialIntent == null || materialIntent.value == original.materialIntent?.value)
        ) {
            showDraft(original, submittedMaterial)
            return
        }
        val sentBy = sessionKey
        val editor = flow.takeIf { it.editingMaterial }
        val attempt = AnalyticsEvent.GoalTyped(hasAttachment = sourceIds != null)
        draftId?.let(store::forgetSent)
        entryError = null
        update {
            it.copy(
                screen = StartScreen.Sending(goal, words),
                editingMaterial = false,
                waitStartedAt = attempt.submittedAt,
                attemptId = attempt.attemptId,
            )
        }
        val replacing = confirmed
        if (replacing != null) savedCard = null
        val started = visit.number
        viewModelScope.launch {
            val replacement = replacing?.let { SetupReplacement(UUID.fromString(it.draftId), it.goalIds.map(UUID::fromString)) }
            val outcome = store.sendAttempt(attempt, analytics, goal, language, sourceIds, materialIntent, replacement)

            fun isCurrentAttempt() =
                flow.screen is StartScreen.Sending && flow.attemptId == attempt.attemptId && (sentBy == null || sessionKey == sentBy)

            if (!isCurrentAttempt()) {
                if (outcome is WriteOutcome.Done) store.forgetSent(outcome.value.id.toString())
                return@launch
            }
            if (replacing != null && confirmed == replacing && outcome !is WriteOutcome.Done) {
                if (outcome is WriteOutcome.Failed) {
                    verifyConfirmation(replacing)
                    if (!isCurrentAttempt()) return@launch
                }
                savedCard = confirmed
            }
            if (card != null && outcome !is WriteOutcome.Done && outcome !is WriteOutcome.Obsolete &&
                (outcome as? WriteOutcome.Refused)?.refusal !is Refusal.MaterialUnavailable
            ) {
                replacementFailure.send(started, outcome.startError())
                update { it.copy(screen = card) }
                return@launch
            }
            when (outcome) {
                is WriteOutcome.Done -> {
                    if (replacing != null && confirmed == replacing) rememberCard(null)
                    showDraft(outcome.value, submittedMaterial)
                }

                WriteOutcome.Obsolete -> {
                    showEntry(words)
                }

                else -> {
                    val missing = ((outcome as? WriteOutcome.Refused)?.refusal as? Refusal.MaterialUnavailable)?.sourceIds
                    val error = outcome.startError().takeIf { missing == null }
                    if (editor == null) {
                        showEntry(words, error)
                    } else {
                        update { editor }
                        entryError = error
                    }
                    gone = missing.orEmpty().toSet()
                }
            }
        }
    }

    fun backToEntry(words: String) = showEntry(words)

    /** An answer on its way: its question stays, busy, until the next reading comes back. */
    var isAnswering by mutableStateOf(false)
        private set

    /**
     * Main's `clarify`: an earlier answer kept as it was moves on to the question after it; any other answer is read with
     * the goal's words and the answers before it, as a new draft.
     */
    fun clarify(
        draft: PathOnboardingDraft,
        answer: String,
        language: String,
    ) {
        val screen = flow.screen as? StartScreen.Draft ?: return
        if (isAnswering || isCreating || screen.id != draft.id.toString()) return
        val turn = screen.turn
        val turns = draft.clarifications.orEmpty()
        creationFailure.clear()
        if (turn != null && turns.getOrNull(turn)?.answer == answer) {
            update { it.copy(screen = screen.copy(turn = (turn + 1).takeIf { next -> next < turns.size })) }
            return
        }
        isAnswering = true
        val asked = visit.number
        val sentBy = sessionKey
        val attempt = AnalyticsEvent.GoalTyped(hasAttachment = false)
        val answering = GoalClarificationAnswer(answer, draft.id, turn?.toLong())
        viewModelScope.launch {
            val outcome = store.sendAttempt(attempt, analytics, draft.prompt, language, answering = answering)
            isAnswering = false
            if (asked != visit.number || flow.screen != screen || (sentBy != null && sessionKey != sentBy)) {
                if (outcome is WriteOutcome.Done) store.forgetSent(outcome.value.id.toString())
                return@launch
            }
            when (outcome) {
                is WriteOutcome.Done -> {
                    store.forgetSent(screen.id)
                    update { it.copy(waitStartedAt = attempt.submittedAt, attemptId = attempt.attemptId) }
                    showDraft(outcome.value, submittedMaterial = false)
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    creationFailure.send(asked, outcome.startError())
                }
            }
        }
    }

    /**
     * Main's start bar: Back reopens the question answered before this one, with its answer, then the learner's words;
     * while the next question is read too.
     */
    fun backFrom(draft: PathOnboardingDraft) {
        val screen = flow.screen as? StartScreen.Draft
        val history =
            draft.clarifications
                .orEmpty()
                .takeIf { draft.goalId == null && draft.status in ANSWERED_DRAFT }
                .orEmpty()
        val previous = screen?.turn ?: history.size
        if (screen != null && previous > 0 && previous <= history.size) {
            creationFailure.clear()
            editCard(false)
            update { it.copy(screen = screen.copy(turn = previous - 1)) }
        } else {
            editDraft(draft)
        }
    }

    fun editDraft(draft: PathOnboardingDraft) {
        restoreDraftMaterial(draft)
        showEntry(draft.prompt)
    }

    /**
     * Another learner, or none, sees nothing of this one's words, material or answers. A guest who
     * signs in keeps them: their draft moves to the account, which reads it with its own room.
     */
    fun followSession(
        key: String?,
        hasAccount: Boolean,
    ) {
        val previous = sessionKey
        val upgradesGuest = previous != null && !sessionHasAccount && key != null && hasAccount
        if (previous != null && previous != key && !upgradesGuest) rememberCard(null)
        sessionKey = key
        sessionHasAccount = hasAccount
        val owner = key.takeIf { hasAccount }
        update { it.copy(owner = owner) }
        if (previous != key) unsent = null
        if (previous != null && previous != key && !upgradesGuest) {
            turns = emptyList()
            signUpAsked = false
            composer.clear()
            showEntry("")
            question.clearText()
            materialWords.clearText()
        }
        if (freshStart && owner != null && unsent == null) {
            unsent = UnsentMaterial(owner, store, viewModelScope)
        }
        if (upgradesGuest) {
            replacementFailure.clear()
            entryError = null
            creationFailure.clear()
            draftLimit = null
            waitlist = null
        }
    }

    fun editMaterial(draft: PathOnboardingDraft) {
        edit(null)
        composer.clearFailure()
        composer.restore(draft.sources.filterNot { it.readStatus == SourceReadStatus.UNREADABLE })
        update { it.copy(editingMaterial = true) }
    }

    fun dismissMaterial(draft: PathOnboardingDraft) {
        materialWords.clearText()
        entryError = null
        gone = emptySet()
        restoreDraftMaterial(draft)
        update { it.copy(editingMaterial = false) }
    }

    fun saveMaterial(
        draft: PathOnboardingDraft,
        language: String,
    ) {
        if (composer.isAdding || isRegistering || !flow.editingMaterial) return
        val typed = materialWords.text.trim().toString()
        if (typed.isNotEmpty()) {
            if (composer.isFull) return
            composer.paste(PastedMaterial.Text(typed), hasAccount = true, canUpload = false, language = language)
            materialWords.clearText()
        }
        val intent =
            when (draft.materialIntent) {
                PathOnboardingDraft.MaterialIntent.EXAM -> MaterialIntent.Exam
                PathOnboardingDraft.MaterialIntent.UNDERSTAND -> MaterialIntent.Understand
                PathOnboardingDraft.MaterialIntent.UNKNOWN_DEFAULT_OPEN_API, null -> null
            }
        registerThen(language, materialEditVisit) {
            if (flow.editingMaterial && composer.sourceIds.isNotEmpty()) send(draft.prompt, language, intent = intent)
        }
    }

    fun edit(field: String?) {
        replacementFailure.clear()
        editing = field
        editFailure.clear()
    }

    /** Follows the draft the screen shows while it's read; a draft read before needs nothing. */
    fun follow(draft: PathOnboardingDraft) {
        val id = draft.generationId.takeIf { draft.status == PathOnboardingDraft.Status.UNDERSTANDING }
        if (id == followed) return
        followed = id
        if (id != null) follower.follow(id) else follower.stop()
    }

    /** A read that failed or never started waits for this tap, since starting it is new work. */
    fun retryRead() {
        val id = draftId ?: return
        if (isRetrying) return
        startWaitAgain()
        isRetrying = true
        viewModelScope.launch {
            when (val outcome = store.readAgain(id)) {
                is WriteOutcome.Done -> {
                    readFailed = false
                }

                is WriteOutcome.Refused -> {
                    draftLimit = outcome.startError().takeIf { it !is GoalError.OneMoment && it !is GoalError.CouldNotRead }
                }

                else -> {}
            }
            isRetrying = false
        }
    }

    /** A run started again is a new wait; one whose connection dropped goes on from its bar. */
    fun retryRun() {
        if (follower.run.value.failure != GenerationFailure.Connection) startWaitAgain()
        follower.retry()
    }

    fun reloadRead() {
        viewModelScope.launch { loadRead() }
    }

    /** Reads the card's draft again after that read failed, so the card can offer its create again. */
    fun readDraftAgain() {
        val id = draftId ?: return
        viewModelScope.launch { store.drafts[id].refresh() }
    }

    /** A fact that couldn't be saved keeps its editor open. */
    fun revise(
        field: String,
        edit: PathOnboardingDraftEdit,
    ) {
        val id = draftId ?: return
        if (savingEdit != null || isCreating) return
        savingEdit = field
        editFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (if (releaseConfirmed()) store.revise(id, edit) else WriteOutcome.Failed) {
                is WriteOutcome.Done -> {
                    if (editing == field) editing = null
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    if (replacementError != null) editing = null else editFailure.send(started, field)
                }
            }
            savingEdit = null
        }
    }

    fun rewrite(
        draft: PathOnboardingDraft,
        words: String,
        language: String,
    ) {
        restoreDraftMaterial(draft)
        send(words, language)
    }

    /** A draft's material back in the box. What it was for isn't: words say it again, or the learner picks it again. */
    private fun restoreDraftMaterial(draft: PathOnboardingDraft) = composer.restore(draft.sources)

    private suspend fun verifyConfirmation(card: ConfirmedCard) {
        val draft = store.drafts[card.draftId]
        draft.refresh()
        if (confirmed != card) return
        val current =
            draft.state.value.value
                ?.goalId
                ?.toString()
        if (draft.freshState.value !is LoadState.Loaded || current != card.goalIds.first()) rememberCard(null)
    }

    private suspend fun releaseConfirmed(): Boolean {
        val card = confirmed ?: return true
        val started = visit.number
        replacementFailure.clear()
        when (val outcome = store.releaseConfirmedSetup(card.draftId, card.goalIds)) {
            is WriteOutcome.Done -> {
                if (confirmed != card) return false
                rememberCard(null)
                return true
            }

            is WriteOutcome.Refused -> {
                replacementFailure.send(started, GoalError.Limit(outcome.refusal.goalLimitReason()))
            }

            WriteOutcome.Failed -> {
                replacementFailure.send(started, GoalError.CouldNotSave)
            }

            WriteOutcome.Obsolete -> {}
        }
        return false
    }

    fun confirm(
        input: PathGoalCreateInput,
        opens: GoalOpens = GoalOpens.Setup,
    ) {
        val card = confirmed
        if (card == null) {
            create(input, opens)
        } else {
            // The goal exists: its lesson 1 is read where it opens.
            created.send(visit.number, CreatedGoal(card.goalIds.first(), opens))
        }
    }

    fun joinWaitlist(
        instrument: String,
        language: String,
    ) {
        if (isJoining) return
        isJoining = true
        creationFailure.clear()
        viewModelScope.launch {
            waitlist =
                when (val outcome = store.joinWaitlist(instrument, language)) {
                    is WriteOutcome.Done -> {
                        WaitlistOutcome.Joined
                    }

                    is WriteOutcome.Refused -> {
                        WaitlistOutcome.SignInRequired.takeIf { outcome.refusal == Refusal.SignUpRequired }
                            ?: WaitlistOutcome.Failed
                    }

                    WriteOutcome.Failed -> {
                        WaitlistOutcome.Failed
                    }

                    WriteOutcome.Obsolete -> {
                        null
                    }
                }
            isJoining = false
        }
    }

    /**
     * A goal this process sent from a tap that turns out to be a question opens its explanation at once, or, sent with
     * material, is asked about that material; coming back to it later waits for "Explain it".
     */
    fun settle(
        draft: PathOnboardingDraft,
        language: String,
        explanation: (PathOnboardingDraft, String) -> PathGoalCreateInput,
    ) {
        val id = draft.id.toString()
        val read = (draft.understanding as? PathGoalUnderstanding.PathGoalUnderstandingExplainValue)?.value
        if (draft.status != PathOnboardingDraft.Status.UNDERSTOOD || !store.wasSentHere(id)) return
        store.forgetSent(id)
        when {
            read == null -> {}

            // A question about the learner's own material is answered from it, with its pages: their words, asked once.
            draft.sources.isNotEmpty() && composer.sourceIds.isNotEmpty() -> {
                update { it.copy(screen = StartScreen.Questions, firstQuestion = draft.prompt) }
                ask(draft.prompt, language)
            }

            else -> {
                create(explanation(draft, read.question), GoalOpens.Explanation)
            }
        }
    }

    /** A refusal for the goals the plan follows lasts until a draft read after it has room again. */
    fun readRoom(activeGoalsLeft: Long?) {
        if (activeGoalsLeft != 0L && (creationError as? GoalError.Limit)?.reason == GoalLimitReason.ActiveGoals) creationFailure.clear()
    }

    fun isOpeningExplanation(draft: PathOnboardingDraft) = isCreating || store.wasSentHere(draft.id.toString())

    /** A card creates only from a draft read since its last create whose outcome this device didn't learn. */
    fun create(
        input: PathGoalCreateInput,
        opens: GoalOpens,
    ) {
        if (isCreating || draftId?.let { store.drafts[it].freshState.value !is LoadState.Loaded } == true) return
        isCreating = true
        creatingStart = opens
        creationFailure.clear()
        if (waitlist != WaitlistOutcome.Joined) waitlist = null
        val asked = visit.number
        val card =
            draftId
                ?.takeIf { planId == null && opens != GoalOpens.Explanation }
                ?.let {
                    store.drafts[it]
                        .state.value.value
                }?.takeIf { it.understanding is PathGoalUnderstanding.PathGoalUnderstandingGoalsValue }
        viewModelScope.launch {
            when (val outcome = store.createGoals(input, planId, draftId)) {
                is WriteOutcome.Done -> {
                    if (card != null && asked == visit.number && card.id.toString() == draftId) {
                        rememberCard(ConfirmedCard(card.id.toString(), outcome.value.ids, card.activeGoalsLeft))
                    }
                    created.send(asked, CreatedGoal(outcome.value.ids.first(), opens, outcome.value.firstLesson, outcome.value.missions))
                }

                is WriteOutcome.Refused -> {
                    val reason = outcome.refusal.goalLimitReason()
                    creationFailure.send(asked, GoalError.Limit(reason))
                    // The draft's room was read before this refusal; read it again so the card counts the goals followed now.
                    if (reason == GoalLimitReason.ActiveGoals) draftId?.let { store.drafts[it].refresh() }
                }

                WriteOutcome.Failed -> {
                    creationFailure.send(asked, GoalError.CouldNotSave)
                }

                WriteOutcome.Obsolete -> {}
            }
            isCreating = false
            creatingStart = null
        }
    }

    private val draftId get() = (flow.screen as? StartScreen.Draft)?.id

    private suspend fun restartRead(): String? {
        val id = draftId ?: return null
        return when (val outcome = store.readAgain(id)) {
            is WriteOutcome.Done -> {
                val draft = outcome.value
                when (draft.status) {
                    PathOnboardingDraft.Status.UNDERSTOOD -> null
                    else -> (draft.generationId ?: error("The read couldn't start again")).also { followed = it }
                }
            }

            is WriteOutcome.Refused -> {
                draftLimit = outcome.startError()
                error("The read hit a limit")
            }

            else -> {
                error("The read couldn't start again")
            }
        }
    }

    private suspend fun loadRead() {
        val id = draftId ?: return
        val draft = store.drafts[id]
        draft.refresh()
        readFailed = draft.state
            .first()
            .value
            ?.status != PathOnboardingDraft.Status.UNDERSTOOD
    }

    private fun showDraft(
        draft: PathOnboardingDraft,
        submittedMaterial: Boolean,
    ) {
        if (submittedMaterial) unsent?.complete()
        readFailed = false
        draftLimit = null
        waitlist = null
        editing = null
        editCard(false)
        update { it.copy(screen = StartScreen.Draft(draft.id.toString())) }
    }

    private fun showEntry(
        words: String,
        error: GoalError? = null,
    ) {
        draftId?.let(store::forgetSent)
        follower.stop()
        followed = null
        readFailed = false
        draftLimit = null
        waitlist = null
        editing = null
        creationFailure.clear()
        entryError = error
        stopWaiting()
        gone = emptySet()
        this.words.setTextAndPlaceCursorAtEnd(words)
        if (flow.screen == StartScreen.Questions || flow.screen is StartScreen.Draft) unsent?.change(flow.material)
        update { it.copy(screen = StartScreen.Entry, editingMaterial = false, firstQuestion = null) }
    }

    /** Leaving the questions or the screen stops what still waits: nothing is answered or sent for no one, and a question goes back to the box. */
    private fun stopWaiting() {
        heldGoal = null
        askJob?.cancel()
        asking?.let { if (question.text.isEmpty()) question.setTextAndPlaceCursorAtEnd(it) }
        asking = null
    }

    /** Leaving the draft takes back what the tap that sent it allowed, so a later visit only reads it. */
    override fun onCleared() {
        draftId?.let(store::forgetSent)
        composer.close()
    }

    private fun startWaitAgain() = update { it.copy(waitStartedAt = System.currentTimeMillis()) }

    private fun update(transform: (StartFlowState) -> StartFlowState) {
        flow = transform(flow)
        saved = flow
    }
}

private const val EDITS_CARD = "editsCard"
private const val BUDDY_CHOSEN = "buddyChosen"
