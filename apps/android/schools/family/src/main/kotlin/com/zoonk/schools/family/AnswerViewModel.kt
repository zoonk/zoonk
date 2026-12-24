package com.zoonk.schools.family

import android.content.Context
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.schools.api.models.AnswerMessageInput
import com.zoonk.schools.api.models.AnswerMessageOutput
import com.zoonk.schools.api.models.SendAnswerFileOutput
import com.zoonk.schools.data.FamilyFile
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.data.refusal
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import java.util.UUID

/** What a spoken answer sounded like, for its person to look at before it goes. */
data class HeardAnswer(
    val choice: String?,
    /** Null when it couldn't be kept, and the words written from it are all there is. */
    val voice: SendAnswerFileOutput?,
)

/** Why something they did isn't done, said where they are. */
enum class AnswerProblem { NotSent, FileNotSent, TimeTaken, MicrophoneOff }

/** One family answering one message: with a tap, in words, by voice, with a paper, or by taking a time. */
@OptIn(SavedStateHandleSaveableApi::class)
class AnswerViewModel(
    private val messages: FamilyMessages,
    private val deliveryId: UUID,
    handle: SavedStateHandle,
    recorder: (ViewModel) -> VoiceRecorder?,
    private val newKey: () -> UUID = UUID::randomUUID,
) : ViewModel() {
    /** Null on a device with no microphone. */
    val recorder: VoiceRecorder? = recorder(this)
    val words = handle.saveable(key = "words", saver = TextFieldState.Saver) { TextFieldState() }

    var heard by mutableStateOf<HeardAnswer?>(null)
        private set

    /** The choice on its way, or [WORDS], [FILE] or a time's id. One at a time. */
    var busy by mutableStateOf<String?>(null)
        private set
    var problem by mutableStateOf<AnswerProblem?>(null)
        private set

    val visit = Visit()

    /** The school is looking for this child now, which the message's own page says. */
    val looking = visit.outcome<Unit>()

    /** What's on its way with its own key: a try the phone never heard back from may have been saved. */
    private var sent: Pair<AnswerMessageInput, UUID>? = null

    fun choose(key: String) = send(key, AnswerMessageInput(choice = key, deliveryId = deliveryId, words = null))

    fun say() {
        val said = words.text.toString().trim()
        val spoken = heard
        if (said.isEmpty() && spoken == null) return
        val answer =
            AnswerMessageInput(
                choice = spoken?.choice,
                deliveryId = deliveryId,
                words = said.ifEmpty { null },
                voice = spoken?.voice,
            )
        send(WORDS, answer) {
            // They may have gone on writing meanwhile.
            if (words.text.toString().trim() == said) words.clearText()
            heard = null
        }
    }

    fun sendPaper(file: FamilyFile) =
        ask(FILE) {
            when (val stored = messages.sendFile(deliveryId, file)) {
                is MutationResult.Done -> {
                    save(AnswerMessageInput(choice = null, deliveryId = deliveryId, words = null, file = stored.value))
                }

                is MutationResult.Failed -> {
                    problem = AnswerProblem.FileNotSent
                }

                MutationResult.Obsolete -> {}
            }
        }

    /** Null gives the time they had back. */
    fun book(slotId: String?) =
        ask(slotId ?: GIVE_BACK) {
            val result = messages.book(deliveryId, slotId?.let(UUID::fromString), newKey())
            if (result is MutationResult.Failed) {
                problem = if (result.refusal == "taken") AnswerProblem.TimeTaken else AnswerProblem.NotSent
                messages.times(deliveryId).refresh()
            }
        }

    fun record() {
        problem = null
        recorder?.start(::hear)
    }

    fun microphoneRefused() {
        problem = AnswerProblem.MicrophoneOff
    }

    /** Kept and written down at once. When nobody could write it down, the school hears it. */
    private fun hear(recording: VoiceRecording) =
        ask(VOICE) {
            val file = FamilyFile("voice.m4a", "audio/mp4", recording.audio)
            val (stored, said) =
                coroutineScope {
                    val stored = async { messages.sendFile(deliveryId, file) }
                    val said = messages.hear(deliveryId, file)
                    (stored.await() as? MutationResult.Done)?.value to (said as? MutationResult.Done)?.value
                }
            if (stored == null && said?.words.isNullOrEmpty()) {
                problem = AnswerProblem.NotSent
            } else {
                words.setTextAndPlaceCursorAtEnd(said?.words.orEmpty())
                heard = HeardAnswer(said?.choice, stored)
            }
        }

    private fun send(
        name: String,
        answer: AnswerMessageInput,
        onSaved: () -> Unit = {},
    ) = ask(name) { if (save(answer)) onSaved() }

    private suspend fun save(answer: AnswerMessageInput): Boolean {
        val started = visit.number
        val key = sent?.takeIf { it.first == answer }?.second ?: newKey()
        sent = answer to key
        return when (val result = messages.answer(answer, key)) {
            is MutationResult.Done -> {
                sent = null
                if (result.value == AnswerMessageOutput.Next.LOOKING) looking.send(started, Unit)
                true
            }

            is MutationResult.Failed -> {
                problem = AnswerProblem.NotSent
                false
            }

            MutationResult.Obsolete -> {
                false
            }
        }
    }

    private fun ask(
        name: String,
        request: suspend () -> Unit,
    ) {
        if (busy != null) return
        busy = name
        problem = null
        viewModelScope.launch {
            try {
                request()
            } finally {
                busy = null
            }
        }
    }

    override fun onCleared() {
        recorder?.cancel()
    }

    companion object {
        const val WORDS = "words"
        const val VOICE = "voice"
        const val FILE = "file"
        const val GIVE_BACK = "giveBack"

        /** A family tells more than a language learner's one sentence. */
        const val LONGEST_VOICE_MS = 90_000L

        fun recorderFor(context: Context): (ViewModel) -> VoiceRecorder =
            { model ->
                VoiceRecorder(context.applicationContext, model.viewModelScope, maxDurationMs = LONGEST_VOICE_MS)
            }
    }
}
