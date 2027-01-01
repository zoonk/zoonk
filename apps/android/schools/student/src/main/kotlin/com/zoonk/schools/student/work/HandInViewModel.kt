package com.zoonk.schools.student.work

import android.content.Context
import androidx.annotation.StringRes
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.text.TextRange
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeHandInOutput
import com.zoonk.schools.api.models.SeeHandInOutput.State
import com.zoonk.schools.api.models.WorkFile
import com.zoonk.schools.data.OwnWorkStore
import com.zoonk.schools.data.PageRead
import com.zoonk.schools.data.handedIn
import com.zoonk.schools.files.FileToSend
import com.zoonk.schools.files.PickedToSend
import com.zoonk.schools.files.ReadToSend
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.net.HttpURLConnection.HTTP_BAD_REQUEST
import java.net.HttpURLConnection.HTTP_ENTITY_TOO_LARGE
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import com.zoonk.android.R as ZoonkR

/** A file that didn't get through and can go again. */
internal data class UnsentFile(
    val id: Int,
    val file: FileToSend,
)

/** What's written and not at the school yet. */
@Serializable
internal data class UnsavedText(
    val text: String,
    /**
     * What the school had when it last answered, then what it was sent since with no answer. Once it has something else, they wrote
     * on another device since, and it keeps both.
     */
    val over: List<String>,
)

/** What a press led to that the page says in passing. */
internal enum class HandInTrouble(
    @param:StringRes val words: Int,
) {
    NotSaved(ZoonkR.string.suggestion_save_failed),
    AlreadyRead(R.string.school_work_already_read),
    TooBig(R.string.school_work_too_big),
    TooMany(R.string.school_work_too_many),
    OtherKind(R.string.school_work_other_kind),
    NotSent(R.string.school_work_file_not_sent),
}

/**
 * Something being handed in. What's written is kept on the phone at once, sealed, and at the school a moment after they stop, so a
 * tablet that dies loses a word at most.
 */
internal class HandInViewModel(
    recorder: (ViewModel) -> VoiceRecorder?,
    private val assignmentId: String,
    private val store: OwnWorkStore,
    drafts: DraftStore,
    private val sessions: SessionSource,
) : ViewModel() {
    val visit = Visit()
    val trouble = visit.outcome<HandInTrouble>()

    /** Null on a device with no microphone. */
    val recorder: VoiceRecorder? = recorder(this)

    var task by mutableStateOf<SeeHandInOutput?>(null)
        private set
    val text = TextFieldState()

    /** Handing in, taking it back or taking a file out. */
    var isSending by mutableStateOf(false)
        private set
    var uploading by mutableIntStateOf(0)
        private set
    var unsent by mutableStateOf(emptyList<UnsentFile>())
        private set
    var reading by mutableIntStateOf(0)
        private set

    /** Some of what's in the box came from a photo, so it wants a look. */
    var wasRead by mutableStateOf(false)
        private set
    var isEnough by mutableStateOf(false)
        private set
    var isMicrophoneOff by mutableStateOf(false)

    /** Whoever opened the page. */
    private val owner = sessions.current?.accountId
    private val draft = sessions.current?.let { drafts.open(it, "handIn.$assignmentId", UnsavedText.serializer()) }
    private val paste = PasteWatch()

    /** As [UnsavedText.over]. */
    private var known = emptyList<String>()
    private val saving = Mutex()
    private val uploads = Mutex()
    private var nextId = 0

    private val written get() = text.text.toString()
    private val isSaved get() = known.all { it == written }

    /** They just pressed "Try again", or took it back. */
    var isAgain by mutableStateOf(false)
        private set

    private val mayChange get() = task?.let { it.state == State.OPEN && it.isYearOpen } == true
    val readingReply get() = mayChange && !isAgain && task?.reply?.again == true
    val isOpen get() = mayChange && !readingReply

    fun tryAgain() {
        isAgain = true
    }

    val isEmpty get() = text.text.isBlank() && task?.files.isNullOrEmpty()
    private var isRecording by mutableStateOf(false)
    val mayHandIn get() = isOpen && !isEmpty && uploading == 0 && unsent.isEmpty() && reading == 0 && !isRecording

    init {
        viewModelScope.launch { this@HandInViewModel.recorder?.state?.collect { isRecording = it is VoiceRecorder.Status.Recording } }
        viewModelScope.launch {
            snapshotFlow { text.text.toString() }.drop(1).collectLatest { now ->
                paste.note(now)
                if (isSaved || !isOpen) return@collectLatest
                draft?.saveDebounced(UnsavedText(now, over = known))
                delay(SAVED_AFTER)
                save()
            }
        }
    }

    /** Each read of it. What they're in the middle of stays theirs, and the school joins it with what's newer there once it's saved. */
    suspend fun take(read: SeeHandInOutput) {
        val before = task
        val left = if (before == null) draft?.value?.first() else null
        if (task !== before || isSending || uploading > 0) return
        if (read.reply != before?.reply) isAgain = false
        task = read
        if (before != null && !isSaved) return
        known = left?.over ?: listOf(read.text)
        val shown = left?.text ?: read.text
        if (written != shown) text.setTextAndPlaceCursorAtEnd(shown)
        paste.note(shown)
        if (left != null) viewModelScope.launch { save() }
    }

    fun pasted(
        words: String,
        before: String,
    ) = paste.paste(words, before)

    /** One at a time, so an older text never arrives after a newer one. */
    private suspend fun save() = store.save { saving.withLock { if (isOpen && !isSaved) keep() } }

    private suspend fun <T> send(write: suspend (UnsavedText, Boolean) -> MutationResult<T>): Pair<String, MutationResult<T>> {
        val sent = UnsavedText(written, known)
        // One that waited its turn never goes out as the next student on this phone.
        if (sessions.current?.accountId != owner) return sent.text to MutationResult.Obsolete
        val pastes = paste.pastes
        known = known.take(MOST_KNOWN - 1) + sent.text
        val answer = write(sent, paste.hasPasted)
        if (answer is MutationResult.Done) paste.tell(pastes)
        if (answer is MutationResult.Failed && answer.code == REFUSED) known = sent.over
        return sent.text to answer
    }

    /** Leaves what the school has on the screen. */
    private suspend fun keep(): MutationResult<String> {
        val (sent, kept) = send { draft, pasted -> store.keepDraft(assignmentId, draft.text, draft.over, pasted) }
        val elsewhere = (kept as? MutationResult.Failed)?.handedIn
        if (elsewhere != null) {
            val hadAll = isSaved
            task = elsewhere
            if (hadAll) hear(elsewhere.text, isShown = true)
            return MutationResult.Done(elsewhere.text)
        }
        // While they go on writing, the next save brings both.
        if (kept is MutationResult.Done && (kept.value == sent || written == sent)) hear(kept.value, isShown = written == sent)
        return kept
    }

    private suspend fun hear(
        kept: String,
        isShown: Boolean,
    ) {
        known = listOf(kept)
        task = task?.copy(text = kept)
        if (!isShown) return
        show(kept)
        draft?.remove()
    }

    /** The cursor stays before the same words, with more put in above where they're writing. */
    private fun show(kept: String) {
        if (written == kept) return
        text.edit {
            val caret = selection.max
            val after = asCharSequence().substring(caret)
            replace(0, length, kept)
            selection = TextRange(if (kept.endsWith(after)) kept.length - after.length else minOf(caret, kept.length))
        }
    }

    /** The app is leaving the screen, and what's written goes to the school now. */
    fun pause() {
        viewModelScope.launch { save() }
    }

    fun add(picked: List<PickedToSend>) {
        val asked = visit.number
        uploading += picked.size
        picked.forEach { one ->
            viewModelScope.launch {
                uploads.withLock {
                    one.use { read ->
                        when (read) {
                            is ReadToSend.Ready -> send(asked, read.file)
                            ReadToSend.TooBig -> trouble.send(asked, HandInTrouble.TooBig)
                            ReadToSend.Unreadable -> trouble.send(asked, HandInTrouble.OtherKind)
                        }
                    }
                    uploading--
                }
            }
        }
    }

    fun record() {
        val asked = visit.number
        recorder?.start { voice ->
            uploading++
            viewModelScope.launch {
                uploads.withLock {
                    send(asked, FileToSend("voice.m4a", "audio/mp4", voice.audio))
                    uploading--
                }
            }
        }
    }

    fun retry(one: UnsentFile) {
        val asked = visit.number
        discard(one)
        uploading++
        viewModelScope.launch {
            uploads.withLock {
                send(asked, one.file)
                uploading--
            }
        }
    }

    fun discard(one: UnsentFile) {
        unsent -= one
    }

    /** One at a time, so the list one brings back never takes the place of a later one's. */
    private suspend fun send(
        asked: Int,
        file: FileToSend,
    ) {
        when (val sent = store.send(assignmentId, file)) {
            is MutationResult.Done -> {
                task = task?.copy(files = sent.value.files, workId = sent.value.workId)
                val page = sent.value.files.lastOrNull()
                if (task?.readFor != null && page?.kind == WorkFile.Kind.PHOTO) readPage(sent.value.workId.toString(), page.name)
            }

            is MutationResult.Failed -> {
                val said = sent.trouble()
                if (said == HandInTrouble.NotSent) unsent += UnsentFile(nextId++, file)
                trouble.send(asked, said)
            }

            MutationResult.Obsolete -> {}
        }
    }

    private fun readPage(
        workId: String,
        name: String,
    ) {
        reading++
        viewModelScope.launch {
            val read = store.readPhoto(workId, name)
            reading--
            isEnough = read == PageRead.EnoughForToday
            if (read is PageRead.Words) {
                wasRead = true
                val before = text.text.toString().trim()
                text.setTextAndPlaceCursorAtEnd(listOf(before, read.text).filter(String::isNotEmpty).joinToString("\n\n"))
            }
        }
    }

    fun remove(name: String) =
        change {
            val left = store.remove(assignmentId, name)
            if (left is MutationResult.Done) task = task?.copy(files = left.value)
            left
        }

    fun handIn() =
        change {
            store.save {
                saving.withLock {
                    val asksText = SeeHandInOutput.Accepts.TEXT in task?.accepts.orEmpty()
                    val (sent, handed) =
                        send { draft, pasted -> store.handIn(assignmentId, draft.text.takeIf { asksText }, draft.over, pasted) }
                    if (handed is MutationResult.Done) {
                        task = task?.copy(state = State.HANDED_IN)
                        hear(sent, isShown = written == sent)
                    }
                    // The school has something newer: that's on the screen now, for them to see first.
                    if (handed is MutationResult.Failed && handed.code == REFUSED) keep() else handed
                }
            }
        }

    fun takeBack() {
        val workId = task?.workId?.toString() ?: return
        change {
            val back = store.takeBack(workId)
            if (back is MutationResult.Done) {
                isAgain = true
                task = task?.copy(state = State.OPEN)
                // Written here before another device handed it in.
                save()
            }
            back
        }
    }

    private fun change(write: suspend () -> MutationResult<*>) {
        if (isSending) return
        val asked = visit.number
        isSending = true
        viewModelScope.launch {
            val done = write()
            if (done is MutationResult.Failed) {
                trouble.send(
                    asked,
                    if (done.code == REFUSED &&
                        task?.state == State.HANDED_IN
                    ) {
                        HandInTrouble.AlreadyRead
                    } else {
                        HandInTrouble.NotSaved
                    },
                )
            }
            isSending = false
        }
    }

    override fun onCleared() {
        recorder?.cancel()
    }

    companion object {
        val LONGEST_VOICE = 5.minutes

        fun recorderFor(context: Context): (ViewModel) -> VoiceRecorder =
            { model -> VoiceRecorder(context.applicationContext, model.viewModelScope, maxDurationMs = LONGEST_VOICE.inWholeMilliseconds) }

        private val SAVED_AFTER = 1.2.seconds

        /** As many as a save may name. */
        private const val MOST_KNOWN = 4
        private const val REFUSED = "REFUSED"
    }
}

private fun MutationResult.Failed.trouble(): HandInTrouble {
    val reason = ((details as? JsonObject)?.get("reason") as? JsonPrimitive)?.contentOrNull
    return when {
        status == HTTP_ENTITY_TOO_LARGE -> HandInTrouble.TooBig
        reason == "tooManyFiles" -> HandInTrouble.TooMany
        reason == "otherKind" || status == HTTP_BAD_REQUEST -> HandInTrouble.OtherKind
        else -> HandInTrouble.NotSent
    }
}
