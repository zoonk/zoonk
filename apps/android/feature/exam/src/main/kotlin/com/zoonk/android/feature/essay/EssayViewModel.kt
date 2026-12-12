package com.zoonk.android.feature.essay

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.Essay
import com.zoonk.api.models.SaveWritingDraft
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.WritingDraft
import com.zoonk.api.models.WritingResultOutput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import java.util.UUID
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource

private val Essay.closed get() = status == Essay.Status.COMPLETED || status == Essay.Status.SKIPPED

/** Read the question, write, read the grade, or the day's extra grades are used for a rewrite. */
enum class WritingMode { Question, Write, Result, Refused }

enum class WritingSend { Idle, Pending, Failed, SignUpRequired }

/** A graded answer; [attemptId] is null until the essay is read again after its grade came in. */
@Immutable
data class GradedAnswer(
    val grade: WritingResultOutput,
    val text: String,
    val attemptId: UUID?,
)

@Immutable
data class EssayUi(
    /** The essay's graded answers, newest first; null until it and the text kept on the device are both in. */
    val results: List<GradedAnswer>? = null,
    val mode: WritingMode = WritingMode.Question,
    val field: TextFieldState = TextFieldState(),
    val send: WritingSend = WritingSend.Idle,
    /** Another device saved this answer since it was typed here: nothing saves until the learner picks one. */
    val conflict: WritingDraft? = null,
    /** The last save didn't reach the server; the text is kept on this device until one does. */
    val saveFailed: Boolean = false,
    /**
     * A grade the server had already recorded for this answer, before the learner changed it: the
     * changed text the grade isn't for, which a rewrite starts from.
     */
    val unsent: String? = null,
    /** A rewrite's start is out. */
    val rewriting: Boolean = false,
    val rewriteFailed: Boolean = false,
    val finishing: Boolean = false,
    val finishFailures: Int = 0,
    /** The block is done, so only going on is left. */
    val finished: Boolean = false,
    /** The essay's latest read says it was completed or skipped. */
    val readClosed: Boolean = false,
    /** The learner moved between screens, so TalkBack follows where they went. */
    val switched: Boolean = false,
) {
    val text get() = field.text.toString()
    val latest: GradedAnswer? get() = results?.firstOrNull()

    /** It shows what it is and takes no answer; a block finished in this visit goes on to the session instead. */
    val closed: Boolean get() = readClosed && !finishing && !finished
    val canSend: Boolean get() = text.isNotBlank() && send != WritingSend.Pending && conflict == null && !finished && !closed
}

/**
 * The text stays on this device as it's typed, under the admission it's written for, and goes to the
 * block's saved draft a moment later, so "Continue" works on another device. A save that finds a
 * newer draft from elsewhere stops and asks which to keep. Leaving, or the network coming back,
 * saves what isn't saved yet. Grading was admitted when writing started, so a send is never refused
 * for the day.
 */
class EssayViewModel(
    private val blockId: UUID,
    private val sessionId: UUID,
    private val store: EssayStore,
    private val kept: DraftHandle<KeptWriting>?,
    /** Where the saved block's result leads: its story, then what's next. */
    private val after: (StudyBlockCompletion) -> AppRoute,
    /** The app's: a save on leaving outlives this screen. */
    private val scope: CoroutineScope,
    networkAvailable: Flow<Unit> = emptyFlow(),
    private val clock: TimeSource = TimeSource.Monotonic,
) : ViewModel() {
    private val owner = store.learner
    private val mutableUi = MutableStateFlow(EssayUi())
    val ui: StateFlow<EssayUi> = mutableUi.asStateFlow()

    val essay get() = store.essays[blockId]

    internal val visit = Visit()

    /** The way on from the finished task, while its visit lasts. */
    internal val leaving = visit.outcome<AppRoute>()
    private var wayOn: AppRoute? = null

    private var keptText: KeptWriting? = null
    private var replacingKept: Job? = null
    private var keptRead = false
    private var essayRead: Essay? = null
    private var opening = false

    private var admission: UUID? = null

    /** The server's draft of [admission] as this device last knew it. */
    private var revision = 0L
    private var savedText = ""

    /** A save that's out, which the server may hold even if its answer never comes. */
    private var sendingText: String? = null
    private val saving = Mutex()
    private var saveSoon: Job? = null

    /** Active writing time: what's counted so far, and since when it's counting again. */
    private var writingMs = 0L
    private var writingSince: TimeMark? = null

    private val sending = mutableMapOf<Pair<UUID, String>, Deferred<MutationResult<WritingResultOutput>>>()

    init {
        viewModelScope.launch {
            ui.map { it.field }.distinctUntilChanged().collectLatest { field ->
                snapshotFlow { field.text.toString() }.drop(1).collect { edited() }
            }
        }
        viewModelScope.launch {
            keptText = kept?.value?.first()
            keptRead = true
            open()
        }
        viewModelScope.launch { networkAvailable.collect { if (mutableUi.value.saveFailed) scope.launch { saveLatest() } } }
    }

    /** Each read of the essay; the first one opens it. */
    fun arrive(essay: Essay) {
        essayRead = essay
        if (mutableUi.value.results == null) {
            open()
            return
        }
        mutableUi.update { ui ->
            val read = essay.drafts.map { GradedAnswer(it.grade, it.text, it.attemptId) }
            // A grade that came in before this read keeps its place until the read lists it.
            val pending = ui.latest?.takeIf { it.attemptId == null && read.none { answer -> answer.text == it.text } }
            ui.copy(results = listOfNotNull(pending) + read, readClosed = essay.closed)
        }
    }

    /** From the question: the field, with what was kept. */
    fun startWriting() = mutableUi.update { it.copy(mode = WritingMode.Write, switched = true) }

    fun seeQuestion() = mutableUi.update { it.copy(mode = WritingMode.Question, switched = true) }

    /** Puts [text] back in the field, which saves it as an edit; text it already holds is kept for the new attempt now. */
    private fun putBack(text: String) {
        if (mutableUi.value.text == text) edited() else mutableUi.value.field.setTextAndPlaceCursorAtEnd(text)
    }

    private fun edited() {
        if (writingSince == null) writingSince = clock.markNow()
        val draft = currentDraft()
        if (draft == null) {
            replaceKept(null)
        } else {
            keptText = draft
            kept?.saveDebounced(draft)
        }
        saveSoon?.cancel()
        saveSoon =
            viewModelScope.launch {
                delay(DRAFT_SAVE_DELAY)
                scope.launch { saveLatest() }
            }
    }

    /** "Keep this one": what's typed here goes over the other device's draft. */
    fun keepThis() {
        val other = mutableUi.value.conflict ?: return
        revision = other.revision
        savedText = other.text
        mutableUi.update { it.copy(conflict = null) }
        replaceKept(currentDraft())
        scope.launch { saveLatest() }
    }

    /** "Use the other": the other device's draft replaces what's typed here. */
    fun useOther() {
        val other = mutableUi.value.conflict ?: return
        revision = other.revision
        savedText = other.text
        mutableUi.update { it.copy(conflict = null, saveFailed = false, field = TextFieldState(other.text)) }
        replaceKept(null)
    }

    /** The same answer sent again while its earlier send is out joins that request. */
    fun send() {
        val ui = mutableUi.value
        if (!ui.canSend) return
        val text = ui.text
        mutableUi.update { it.copy(send = WritingSend.Pending) }

        viewModelScope.launch {
            val admissionId =
                when (val started = admit()) {
                    is Admitted.Ready -> started.admissionId
                    Admitted.SignUpRequired -> return@launch mutableUi.update { it.copy(send = WritingSend.SignUpRequired) }
                    Admitted.Failed -> return@launch mutableUi.update { it.copy(send = WritingSend.Failed) }
                }
            saveSoon?.cancel()
            saveLatest()
            if (store.learner != owner || mutableUi.value.conflict != null) {
                mutableUi.update { it.copy(send = WritingSend.Idle) }
                return@launch
            }
            val request = sending.getOrPut(admissionId to text) { submission(admissionId, text, writingDuration()) }
            when (val result = withTimeoutOrNull(GRADING_TIMEOUT) { request.await() }) {
                is MutationResult.Done -> {
                    val recorded = recordedText(admissionId, result.value)
                    when {
                        recorded == null -> mutableUi.update { it.copy(send = WritingSend.Failed) }
                        recorded != text -> replayed(admissionId, recorded, text, result.value)
                        else -> graded(text, result.value)
                    }
                }

                MutationResult.Obsolete -> {
                    mutableUi.update { it.copy(send = WritingSend.Idle) }
                }

                is MutationResult.Failed, null -> {
                    mutableUi.update { it.copy(send = WritingSend.Failed) }
                }
            }
        }
    }

    /** A tap on Rewrite is a start: the grading is admitted here, or refused before anything is written. */
    fun rewrite() {
        val ui = mutableUi.value
        val latest = ui.latest ?: return
        if (ui.rewriting || ui.finished || ui.closed) return
        mutableUi.update { it.copy(rewriting = true, rewriteFailed = false) }

        viewModelScope.launch {
            val attemptId = latest.attemptId ?: attemptOf(latest)
            val started = attemptId?.let { store.start(blockId, it) }
            when (val answer = (started as? MutationResult.Done)?.value) {
                is WritingStartAnswer.Ready -> {
                    admission = answer.admissionId
                    revision = 0
                    savedText = ""
                    writingMs = 0
                    writingSince = null
                    mutableUi.update { it.copy(rewriting = false, unsent = null, mode = WritingMode.Write, switched = true) }
                    putBack(ui.unsent ?: latest.text)
                }

                is WritingStartAnswer.LimitReached -> {
                    mutableUi.update { it.copy(rewriting = false, mode = WritingMode.Refused, switched = true) }
                }

                else -> {
                    mutableUi.update { it.copy(rewriting = false, rewriteFailed = started !is MutationResult.Obsolete) }
                }
            }
        }
    }

    /** Every answer still being graded is recorded first, so the block counts it. */
    fun finish() {
        if (mutableUi.value.finishing || leaving.value != null) return
        val started = visit.number
        mutableUi.update { it.copy(finishing = true) }
        viewModelScope.launch {
            sending.values.toList().awaitAll()
            if (wayOn == null) wayOn = (store.finish(sessionId, blockId) as? MutationResult.Done)?.let { after(it.value) }
            val next = wayOn
            val finished = next != null
            if (finished) replaceKept(null).join()
            mutableUi.update {
                it.copy(
                    finishing = false,
                    finishFailures = if (finished) 0 else it.finishFailures + 1,
                    finished = finished,
                    unsent = if (finished) null else it.unsent,
                )
            }
            if (next != null) leaving.send(started, next)
        }
    }

    /** Off screen, writing time stops until the next key, and what's typed reaches the disk and the saved draft now. */
    fun onStop() {
        pauseWriting()
        leave()
    }

    override fun onCleared() {
        pauseWriting()
        leave()
    }

    private fun leave() {
        saveSoon?.cancel()
        val kept = replaceKept(currentDraft())
        scope.launch {
            kept.join()
            saveLatest()
        }
    }

    private fun open() {
        val essay = essayRead ?: return
        if (!keptRead || opening || mutableUi.value.results != null) return
        opening = true
        viewModelScope.launch {
            val draft = essay.draft
            // The read names the admission being written under, a rewrite's once one starts, saved draft or not.
            admission = essay.admissionId ?: draft?.admissionId
            revision = draft?.revision ?: 0
            savedText = draft?.text.orEmpty()
            val recovery = keptText
            val results = essay.drafts.map { GradedAnswer(it.grade, it.text, it.attemptId) }
            val unsent =
                recovery
                    ?.takeIf {
                        it.replayed && !essay.closed && it.admissionId == admission?.toString() && draft == null && results.isNotEmpty()
                    }?.text
            val start = chooseDraft(recovery?.takeUnless { essay.closed || it.replayed }, draft, admission?.toString())
            if (start is DraftStart.Kept) revision = start.base
            if (start !is DraftStart.Saved) writingMs = recovery?.writingMs ?: 0
            // A kept copy that's the saved draft, or another admission's, is gone, so it's never offered again; one
            // whose admission couldn't be asked stays for the next visit.
            if (start is DraftStart.Saved && recovery != null && admission != null && unsent == null) replaceKept(null)
            if (unsent != null) closeAdmission()
            val graded = start is DraftStart.Saved && start.text.isBlank() && results.isNotEmpty()
            mutableUi.update {
                it.copy(
                    results = results,
                    field = TextFieldState(start.text),
                    unsent = unsent,
                    conflict = (start as? DraftStart.Conflict)?.saved,
                    mode = if (graded) WritingMode.Result else WritingMode.Question,
                    readClosed = essay.closed,
                )
            }
            if (start is DraftStart.Kept) scope.launch { saveLatest() }
        }
    }

    private sealed interface Admitted {
        data class Ready(
            val admissionId: UUID,
        ) : Admitted

        data object SignUpRequired : Admitted

        data object Failed : Admitted
    }

    /** The block's start, replayed: the essay is read only after one, so this admits what's already admitted. */
    private suspend fun admit(): Admitted {
        if (owner == null || store.learner != owner) return Admitted.Failed
        admission?.let { return Admitted.Ready(it) }
        return when (val answer = (store.start(blockId) as? MutationResult.Done)?.value) {
            is WritingStartAnswer.Ready -> Admitted.Ready(answer.admissionId).also { admission = answer.admissionId }
            WritingStartAnswer.SignUpRequired -> Admitted.SignUpRequired
            else -> Admitted.Failed
        }
    }

    /** The device's copy of what's on screen, with the draft it was typed over; none once the server has it. */
    private fun currentDraft(): KeptWriting? {
        val admissionId = admission ?: return keptText?.takeIf { it.replayed }
        val ui = mutableUi.value
        if (ui.results == null || (ui.text == savedText && sendingText == null && ui.conflict == null)) return null
        return KeptWriting(
            ui.text,
            revision,
            admissionId.toString(),
            sendingText,
            writingDuration(),
            version = UUID.randomUUID().toString(),
        )
    }

    private fun replaceKept(next: KeptWriting?): Job {
        val expected = keptText
        val previous = replacingKept
        keptText = next
        return scope
            .launch {
                previous?.join()
                kept?.replace(expected, next)
            }.also { replacingKept = it }
    }

    suspend fun flushDraftBeforeSkip(): Boolean {
        if (mutableUi.value.send == WritingSend.Pending) return false
        saveSoon?.cancel()
        saveLatest()
        return mutableUi.value.text == savedText && mutableUi.value.conflict == null
    }

    /**
     * Saves what's on screen until the server has it. Typing never cancels a save that's out, so
     * its answer always lands here; a draft from elsewhere stops saving until the learner picks.
     */
    private suspend fun saveLatest() {
        saving.withLock {
            while (true) {
                val ui = mutableUi.value
                val text = ui.text
                if (ui.results == null || ui.conflict != null || ui.closed || ui.finished || keptText?.replayed == true) return
                if (text == savedText) return mutableUi.update { it.copy(saveFailed = false) }
                val admissionId = (admit() as? Admitted.Ready)?.admissionId ?: return
                sendingText = text
                replaceKept(currentDraft()).join()
                if (store.learner != owner) return
                val result = store.saveDraft(blockId, SaveWritingDraft(admissionId, revision, text))
                if (admission != admissionId) return
                sendingText = null
                mutableUi.update { it.copy(saveFailed = result is MutationResult.Failed) }
                when (val saved = (result as? MutationResult.Done)?.value) {
                    is DraftSave.Saved -> {
                        revision = saved.draft.revision
                        savedText = text
                        replaceKept(currentDraft()).join()
                        return
                    }

                    // This device's own save that landed without its answer, or the same text: nothing to choose.
                    is DraftSave.Conflict if saved.draft.text == text || saved.draft.text == savedText -> {
                        revision = saved.draft.revision
                        savedText = saved.draft.text
                    }

                    is DraftSave.Conflict -> {
                        mutableUi.update { it.copy(conflict = saved.draft) }
                        replaceKept(currentDraft()).join()
                        return
                    }

                    DraftSave.Closed, null -> {
                        replaceKept(currentDraft()).join()
                        return
                    }
                }
            }
        }
    }

    private fun pauseWriting() {
        writingSince?.let { writingMs += it.elapsedNow().inWholeMilliseconds }
        writingSince = null
    }

    /** Time on screen with the field, never what a device clock change or a day away adds. */
    private fun writingDuration(): Long = (writingMs + (writingSince?.elapsedNow()?.inWholeMilliseconds ?: 0)).coerceIn(0, MAX_DURATION_MS)

    private suspend fun attemptOf(answer: GradedAnswer): UUID? {
        essay.refresh()
        val read = (essay.state.value as? LoadState.Loaded)?.value ?: return null
        return read.drafts.firstOrNull { it.text == answer.text }?.attemptId
    }

    /** The text the server recorded with [grade], from the essay read by the store after submission. */
    private fun recordedText(
        admissionId: UUID,
        grade: WritingResultOutput,
    ): String? {
        if (essay.freshState.value !is LoadState.Loaded) return null
        val read = (essay.state.value as? LoadState.Loaded)?.value ?: return null
        if (read.admissionId != admissionId || read.draft != null) return null
        return read.drafts
            .firstOrNull()
            ?.takeIf { it.grade == grade }
            ?.text
    }

    private fun submission(
        admissionId: UUID,
        text: String,
        durationMs: Long,
    ): Deferred<MutationResult<WritingResultOutput>> =
        viewModelScope.async { store.submit(blockId, admissionId, text, durationMs).also { sending.remove(admissionId to text) } }

    /** The field is read-only while it's graded, so the grade shows and nothing is left unsent. */
    private fun graded(
        text: String,
        grade: WritingResultOutput,
    ) {
        closeAdmission()
        mutableUi.update { ui ->
            val results = ui.results.orEmpty()
            val known = results.firstOrNull()?.let { it.text == text && it.grade == grade } == true
            ui.copy(
                results = if (known) results else listOf(GradedAnswer(grade, text, null)) + results,
                send = WritingSend.Idle,
                saveFailed = false,
                field = TextFieldState(),
                mode = WritingMode.Result,
                switched = true,
            )
        }
        replaceKept(null)
    }

    /**
     * The first send was graded though its answer never came, so the server replayed that grade for
     * [recorded]: the result is that text's, and the changes the learner made since wait for a rewrite.
     */
    private suspend fun replayed(
        admissionId: UUID,
        recorded: String,
        changed: String,
        grade: WritingResultOutput,
    ) {
        val recovery = KeptWriting(changed, revision, admissionId.toString(), replayed = true, version = UUID.randomUUID().toString())
        closeAdmission()
        replaceKept(recovery).join()
        mutableUi.update { ui ->
            val results = ui.results.orEmpty().filter { it.text != recorded }
            ui.copy(
                results = listOf(GradedAnswer(grade, recorded, null)) + results,
                send = WritingSend.Idle,
                saveFailed = false,
                field = TextFieldState(),
                unsent = changed,
                mode = WritingMode.Result,
                switched = true,
            )
        }
    }

    private fun closeAdmission() {
        admission = null
        sendingText = null
        writingMs = 0
        writingSince = null
        revision = 0
        savedText = ""
    }

    private companion object {
        /** The API's longest written answer, a written test's 210 minutes and then some. */
        const val MAX_DURATION_MS = 86_400_000L

        val DRAFT_SAVE_DELAY = 1500.milliseconds

        /** Grading a long answer takes up to a minute. */
        val GRADING_TIMEOUT = 120.seconds
    }
}
