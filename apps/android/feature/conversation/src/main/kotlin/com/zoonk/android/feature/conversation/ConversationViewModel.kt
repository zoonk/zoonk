package com.zoonk.android.feature.conversation

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.livecall.CallSoFar
import com.zoonk.android.feature.livecall.LiveCall
import com.zoonk.android.feature.livecall.LiveCallPhase
import com.zoonk.android.feature.livecall.LiveCallTask
import com.zoonk.android.feature.livecall.OngoingCalls
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationCompletionInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.serialization.builtins.serializer
import java.util.UUID

/** How the call's save is going once it ended. */
enum class CallSave { Saving, Closing, Failed, Ended, TakenOver }

/**
 * One call attempt at a time (main's `LiveCallRun`): starting again leaves the last one, which the
 * server hangs up, and continues what it said. Leaving the screen does the same, so a call never
 * outlives its screen.
 */
class ConversationViewModel(
    private val conversationId: UUID,
    private val store: ConversationStore,
    private val newCall: (LiveCallTask, CallSoFar) -> LiveCall,
    private val ongoing: OngoingCalls,
    private val timeZone: () -> String,
    private val prep: PrepTimes,
    /** The app's: a call's save outlives its screen, so leaving while its feedback is written keeps the result. */
    private val scope: CoroutineScope,
) : ViewModel() {
    val conversation = store.conversation(conversationId)

    /**
     * The mock this task's sitting still runs in, as a read made now finds it: null once the sitting has ended. Offline, the
     * cached call answers, so a learner who can't reach the server goes back to the mock it last knew.
     */
    suspend fun confirmRunningMock(): UUID? {
        conversation.refresh()
        return (conversation.state.value as? LoadState.Loaded)?.value?.runningMockId
    }

    /** When the learner started preparing this task's card, on this device; null before. */
    val prepStartedAt: Flow<Long?> = prep.startedAt(conversationId)

    /** A start that lands after the learner left opens nothing on return. */
    private val visit = Visit()

    /** Another try being started; the screen opens it once started. */
    var startingAgain by mutableStateOf(false)
        private set

    /** The conversation another try started on this visit, for the screen to open. */
    val againStarted = visit.outcome<UUID>()

    private val againFailure = visit.outcome<Unit>()

    val startAgainFailed get() = againFailure.value != null

    /** The run writing another try's card or mock, made with that try's kind. */
    var againWriting by mutableStateOf<ContentWritingWait?>(null)
        private set

    private var owner: AuthenticatedSession? = null

    /** Null on the intro, before a start. */
    var call by mutableStateOf<LiveCall?>(null)
        private set

    var save by mutableStateOf<CallSave?>(null)
        private set

    /** The result just saved, with its ceremony and the day's moment; a call opened after it ended shows its stored result. */
    var completed by mutableStateOf<CompletedLanguageConversation?>(null)
        private set

    /** From the learner's tap, once the microphone was asked for. */
    fun start(
        conversation: LanguageConversation,
        microphone: Boolean,
        takeover: Boolean = false,
    ) {
        val task = conversation.callTask ?: return
        val learner = store.learner ?: return
        val left = call
        left?.leave()
        save = null
        viewModelScope.launch {
            // A dropped call's reconnect may still be reserving: the next start must name its connection.
            left?.settle()
            // Ended meanwhile, it's being saved under that connection: no other may start.
            if (store.learner != learner || call !== left || left?.state?.value?.phase == LiveCallPhase.Ended) return@launch
            val next = newCall(task, left?.takeIf { owner == learner }?.soFar ?: CallSoFar())
            owner = learner
            call = next
            next.start(microphone, takeover)
            // The notification's Hang up does what End does.
            ongoing.keep(next, conversation.character.name) { end(next) }
            // A dropped call the learner then ends is saved too.
            next.state.first { it.phase == LiveCallPhase.Ended }
            if (call === next) scope.launch { save(next) }
        }
    }

    private var startedOnOpen = false

    /** The start a screen opened with, once: back from a later state, it doesn't call again. */
    fun startOnce(
        conversation: LanguageConversation,
        microphone: Boolean,
    ) {
        if (startedOnOpen) return
        startedOnOpen = true
        start(conversation, microphone)
    }

    /** End: a first call still ringing goes back to its intro; any other call ends, on what was said. */
    fun end() {
        call?.let(::end)
    }

    private fun end(current: LiveCall) {
        if (ringsFirst(current.state.value.phase, current.continuing)) cancel() else current.hangUp()
    }

    /**
     * Ending a call that hasn't connected, or a refused microphone, goes back to the intro, unless a
     * dropped call is left to save: it stays dropped, to end or call again.
     */
    fun cancel() {
        val current = call
        current?.leave()
        if (current?.hasCallToSave == true) return
        call = null
        save = null
    }

    fun startPrep() {
        viewModelScope.launch { prep.start(conversationId, System.currentTimeMillis()) }
    }

    /** Another try at a speaking mock or an exam task: a new conversation, from the learner's tap. */
    fun startAgain(request: CallRequest) = startAgain(request, visit.number)

    /** Sent again once its card is written, for the visit that asked. */
    private fun startAgain(
        request: CallRequest,
        asked: Int,
    ) {
        if (startingAgain) return
        startingAgain = true
        againFailure.clear()
        val kind = if (request is CallRequest.SpeakingMock) GenerationKind.SpeakingMock else GenerationKind.ExamSpeaking
        val writing = againWriting ?: store.writingWaits.create(kind, viewModelScope).also { againWriting = it }
        viewModelScope.launch {
            val started = store.start(request)
            startingAgain = false
            if (visit.number != asked) return@launch
            when (writing.answered((started as? CallStart.Writing)?.generationId) { startAgain(request, asked) }) {
                ContentWritingWait.Answer.Waiting -> {
                    return@launch
                }

                ContentWritingWait.Answer.Failed -> {
                    againFailure.send(asked, Unit)
                }

                ContentWritingWait.Answer.Proceed -> {
                    if (started is CallStart.Started) {
                        againStarted.send(asked, started.conversationId)
                    } else {
                        againFailure.send(asked, Unit)
                    }
                }
            }
        }
    }

    /** The screen left for real: a try still starting or being written leads nowhere, and the next visit offers Try again. */
    fun endVisit() {
        visit.end()
        againWriting?.clear()
        againWriting = null
    }

    fun saveAgain() {
        val current = call ?: return
        scope.launch { save(current) }
    }

    /** Nothing is saved, reviewed or rewarded until the server confirmed the call closed. */
    private suspend fun save(current: LiveCall) {
        if (call !== current) return
        save = CallSave.Saving
        val summary = current.finish()
        if (!stillSaving(current)) return
        if (summary == null) {
            save = CallSave.Closing
            return
        }
        val input =
            LanguageConversationCompletionInput(
                summary.connectionId,
                summary.spokenSeconds,
                summary.turns,
                summary.usedHelp,
                timeZone(),
            )
        val completion = store.complete(conversationId, input)
        if (!stillSaving(current)) return
        save =
            when (completion) {
                is CallCompletion.Completed -> {
                    completed = completion.conversation
                    null
                }

                CallCompletion.Ended -> {
                    CallSave.Ended
                }

                CallCompletion.TakenOver -> {
                    CallSave.TakenOver
                }

                CallCompletion.Failed -> {
                    CallSave.Failed
                }
            }
    }

    private fun stillSaving(current: LiveCall): Boolean {
        if (call !== current) return false
        if (store.learner == owner) return true
        save = null
        return false
    }

    override fun onCleared() {
        call?.leave()
    }
}

val LanguageConversation.callTask: LiveCallTask?
    get() {
        return LiveCallTask(
            kind =
                when (kind) {
                    LanguageConversation.Kind.UNKNOWN_DEFAULT_OPEN_API -> return null
                    LanguageConversation.Kind.PRACTICE -> "practice"
                    LanguageConversation.Kind.CHECKPOINT -> "checkpoint"
                    LanguageConversation.Kind.SPEAKING_MOCK -> "speaking_mock"
                    LanguageConversation.Kind.EXAM_SPEAKING -> "exam_speaking"
                },
            objectives = objectives.map { it.label },
            met = objectives.filter { it.met }.map { it.label },
            talkSeconds = talkSeconds,
            examCues = examTask?.cues,
        )
    }

/** The whole call's talk time; a connection after a drop gets what's left of it. */
internal val LanguageConversation.talkSeconds get() = minutes * 60

/** The preparation clock's start per card, kept on the device for the signed-in learner (main keeps it in device storage). */
interface PrepTimes {
    fun startedAt(card: UUID): Flow<Long?>

    suspend fun start(
        card: UUID,
        at: Long,
    )
}

/** A start older than this is a past attempt, not this one's preparation. */
private const val PREP_STALE_MS = 6 * 60 * 60 * 1000L

class DraftPrepTimes(
    private val drafts: DraftStore,
    private val sessions: SessionSource,
) : PrepTimes {
    override fun startedAt(card: UUID): Flow<Long?> =
        handle(card)?.value?.map { at -> at?.takeIf { System.currentTimeMillis() - it < PREP_STALE_MS } } ?: flowOf(null)

    override suspend fun start(
        card: UUID,
        at: Long,
    ) {
        handle(card)?.save(at)
    }

    private fun handle(card: UUID) = sessions.current?.let { drafts.open(it, "conversation.prep.$card", Long.serializer()) }
}

/**
 * A first call still ringing has nothing said to lose: End and Back go back to its intro, without
 * asking. A call the server continues counts as a first one when this app holds nothing from it.
 */
internal fun ringsFirst(
    phase: LiveCallPhase,
    continuing: Boolean,
) = phase == LiveCallPhase.Connecting && !continuing
