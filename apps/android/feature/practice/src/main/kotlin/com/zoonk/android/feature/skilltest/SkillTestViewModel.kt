package com.zoonk.android.feature.skilltest

import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.people.OwnPageStore
import com.zoonk.android.feature.people.PageChange
import com.zoonk.android.feature.people.PageOutcome
import com.zoonk.android.feature.practice.AnswerSender
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PageVisibilityInput
import com.zoonk.api.models.SkillTest
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

internal class SentAnswer(
    val itemId: String,
    val answer: Answer,
    val durationMs: Long,
)

/** What reached the server too late to count. */
internal enum class LostPart { Answer, Text }

internal enum class SittingPart { Opening, Question, Writing, Talk, Pause, Result }

/**
 * One sitting (main's `useSkillTest`), from its first question to its result, whichever part it opens on. What's next is only
 * what the server says now: nothing of a sitting is kept here but the words no save has taken yet ([draft]). Its time is the
 * server's, counted on this device from each answer, whatever the device's own clock says.
 */
@OptIn(SavedStateHandleSaveableApi::class)
internal class SkillTestViewModel(
    private val id: UUID,
    private val store: SkillTestStore,
    private val page: OwnPageStore,
    private val draft: DraftHandle<String>?,
    handle: SavedStateHandle,
    private val now: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel() {
    var sitting by mutableStateOf<SkillTest?>(null)
        private set

    /** Why it can't open; [ApiError.NotFound] when there's no such test of theirs. */
    var openFailure by mutableStateOf<ApiError?>(null)
        private set

    /** When the time runs out, by [now]; null while the clock is stopped. */
    var deadline by mutableStateOf<Long?>(null)
        private set

    var isOver by mutableStateOf(false)
        private set

    /** The time ran out, with what was on screen already sent as it was. */
    var isTimeUp by mutableStateOf(false)
        private set

    var busy by mutableStateOf<SittingPart?>(SittingPart.Opening)
        private set

    var failures by mutableIntStateOf(0)
        private set

    /** Their call ended and its words are on their way to the grade. */
    var hasTalked by mutableStateOf(false)
        private set

    var isTalking by mutableStateOf(false)
        private set

    /** The last call ended with nothing said. */
    var isSilent by mutableStateOf(false)
        private set

    /** It ended on this visit, so its result is news. */
    var isNews by mutableStateOf(false)
        private set

    var sender by mutableStateOf<AnswerSender?>(null)
        private set

    private var pickedFor by handle.saveable(key = "pickedFor") { mutableStateOf<String?>(null) }
    private var pickedJson by handle.saveable(key = "picked") { mutableStateOf<String?>(null) }

    val picked: Answer?
        get() =
            pickedJson?.takeIf { pickedFor == sitting?.next?.itemId?.toString() }?.let {
                ApiJson.decodeFromString(
                    Answer.serializer(),
                    it,
                )
            }

    /** What's written so far; null until it's known whether this device has words no save took. */
    var text by mutableStateOf<String?>(null)
        private set

    private var unsent by mutableStateOf<SentAnswer?>(null)
    private var owesText by mutableStateOf(false)

    /** The answer or the text they last sent hasn't been taken yet, so nothing is graded without it. */
    val owesAnswer get() = unsent != null || owesText

    var lost by mutableStateOf<LostPart?>(null)
        private set

    /** Opened once the time was up, all it knows is what this device never sent. */
    var openedOver by mutableStateOf(false)
        private set

    private var unsaved = false

    /** Which edit the text is at, so only the save that has its last one lets go of what this device keeps. */
    private var edits = 0
    private var reading: Job? = null
    private var saving: Job? = null
    private var clock: Job? = null
    val questionClock = QuestionClock(now)

    /** The time is up, or everything is in, and nothing on screen goes on. A call is heard out, whatever the clock says. */
    val waitsForResult
        get() =
            sitting?.stage == SkillTest.Stage.FINISH || (isTimeUp && sitting?.stage != SkillTest.Stage.PAUSED) ||
                (isOver && sitting?.stage == SkillTest.Stage.SPEAKING && !isTalking)

    val visit = Visit()

    var isShowing by mutableStateOf(false)
        private set

    /** Their page has the skill now. */
    val shown = visit.outcome<Unit>()

    private val notShown = visit.outcome<Unit>()

    val hasNotShown get() = notShown.value != null

    init {
        open()
    }

    fun open() {
        busy = SittingPart.Opening
        openFailure = null
        viewModelScope.launch {
            when (val read = store.read(id)) {
                is SittingAnswer.Read -> show(read.sitting)
                is SittingAnswer.Failed -> openFailure = read.error
                SittingAnswer.NotFound -> openFailure = ApiError.NotFound
            }
            busy = null
        }
    }

    /** False when it didn't go through. */
    private suspend fun keep(answer: SittingAnswer): Boolean {
        val next = (answer as? SittingAnswer.Read)?.sitting ?: return false
        show(next)
        return true
    }

    /** A read still on its way is from before this, so it never takes the test back. */
    private fun begin(part: SittingPart) {
        reading?.cancel()
        busy = part
    }

    private suspend fun show(next: SkillTest) {
        val before = sitting
        if (before?.result == null && next.result != null) isNews = before != null
        // The call that stopped the clock is still on screen, to be made again.
        sitting = next.copy(conversation = next.conversation ?: before?.conversation)
        if (before == null && next.stage == SkillTest.Stage.FINISH) {
            openedOver = true
            if (!draft?.value?.first().isNullOrBlank()) lost = LostPart.Text
        }
        if (next.result != null) draft?.remove()
        if (before == null || before.dueAt != next.dueAt) setClock(next)
        if (next.next?.itemId != before?.next?.itemId) {
            questionClock.restart()
            sender = null
            unsent = null
        }
        if (next.stage == SkillTest.Stage.WRITING) {
            restoreText(next)
            // The words a stopped clock held back go now, changed or not.
            if (unsaved) saveSoon()
        }
    }

    private fun setClock(next: SkillTest) {
        clock?.cancel()
        isOver = false
        isTimeUp = false
        val left = next.dueAt?.let { (it - next.now).inWholeMilliseconds.coerceAtLeast(0) }
        deadline = left?.let { now() + it }
        if (left == null || next.result != null) return
        clock =
            viewModelScope.launch {
                // A sleeping device stops a delay, and never the time.
                while (true) delay((deadline ?: return@launch).minus(now()).takeIf { it > 0 }?.coerceAtMost(TICK_MS) ?: break)
                isOver = true
                sendLast()
            }
    }

    /** The clock ran out: what's picked or written goes as it is, and the server takes it for a few seconds more. */
    private suspend fun sendLast() {
        val shown = sitting ?: return
        when (shown.stage) {
            SkillTest.Stage.QUESTION -> {
                val pick = picked
                when {
                    unsent != null -> if (busy == null) sendUnsent()
                    pick != null -> send(pick, AnswerSender.Check)
                }
            }

            SkillTest.Stage.WRITING -> {
                if (!text.isNullOrBlank() && busy == null) sendWords()
            }

            // A call that's on ends by itself, and its last words are handed in then.
            else -> {
                return
            }
        }
        isTimeUp = true
    }

    fun pick(answer: Answer?) {
        pickedFor = sitting?.next?.itemId?.toString()
        pickedJson = answer?.let { ApiJson.encodeToString(Answer.serializer(), it) }
    }

    fun answer(
        answer: Answer,
        by: AnswerSender,
    ) {
        if (sender != null || busy != null) return
        viewModelScope.launch { send(answer, by) }
    }

    private suspend fun send(
        answer: Answer,
        by: AnswerSender,
    ) {
        val question = sitting?.next ?: return
        sender = by
        unsent = SentAnswer(question.itemId.toString(), answer, questionClock.durationMs())
        sendUnsent()
    }

    /** The last answer opens the result with it, on the button that sent it. */
    private suspend fun sendUnsent() {
        val sent = unsent ?: return
        begin(SittingPart.Question)
        val answered = store.answer(id, sent.itemId, sent.answer, sent.durationMs)
        if (answered.isTooLate) lost = LostPart.Answer
        val isLast = (answered as? SittingAnswer.Read)?.sitting?.stage == SkillTest.Stage.FINISH && !answered.isTooLate && !isOver
        val finished = if (isLast) finishSitting() as? SittingAnswer.Read else null
        done(keep(finished ?: answered))
    }

    private fun done(isSaved: Boolean) {
        busy = null
        failures = if (isSaved) 0 else failures + 1
    }

    fun write(words: String) {
        if (words == text) return
        text = words
        edits++
        unsaved = true
        saveSoon()
    }

    private suspend fun restoreText(next: SkillTest) {
        if (text != null) return
        val saved = next.writing?.text.orEmpty()
        val onDevice = draft?.value?.first()
        unsaved = onDevice != null && onDevice != saved
        text = if (unsaved) onDevice else saved
    }

    /** Kept on this device at once, and saved where any device finds it once they stop typing. */
    private fun saveSoon() {
        val words = text ?: return
        saving?.cancel()
        saving =
            viewModelScope.launch {
                draft?.save(words)
                delay(SAVE_AFTER)
                saveText()
            }
    }

    fun saveNow() {
        saving?.cancel()
        saveText()
    }

    /** Never while the clock is stopped, which a save would start again. */
    private fun saveText() {
        val words = text ?: return
        val edit = edits
        if (!unsaved || sitting?.stage != SkillTest.Stage.WRITING || busy != null) return
        viewModelScope.launch { if (store.keepText(id, words) && edit == edits) settleText() }
    }

    private suspend fun settleText() {
        unsaved = false
        draft?.remove()
    }

    fun sendText() {
        if (busy != null) return
        viewModelScope.launch { sendWords() }
    }

    private suspend fun sendWords() {
        val words = text ?: return
        saving?.cancel()
        owesText = true
        begin(SittingPart.Writing)
        val answer = store.handInText(id, words)
        val isTaken = keep(answer) && sitting?.stage != SkillTest.Stage.WRITING
        if (isTaken) owesText = false
        if (answer.isTooLate || (answer.isRefused && sitting?.stage == SkillTest.Stage.SPEAKING)) lost = LostPart.Text
        if ((answer as? SittingAnswer.Read)?.isSaved == true) settleText()
        done(isTaken)
    }

    fun onTalk() {
        reading?.cancel()
        isSilent = false
        isTalking = true
    }

    /** [wasLive] is false when no call of theirs ever went live, so there's nothing to hand in. */
    fun endTalk(wasLive: Boolean) {
        isTalking = false
        if (wasLive) sendTalk() else readAgain()
    }

    private fun sendTalk() {
        if (busy != null) return
        hasTalked = true
        begin(SittingPart.Talk)
        viewModelScope.launch {
            val answer = store.talk(id)
            val next = (answer as? SittingAnswer.Read)?.sitting
            if (next == null) return@launch done(isSaved = false)
            hasTalked = false
            if (next.stage == SkillTest.Stage.SPEAKING || next.stage == SkillTest.Stage.PAUSED) {
                isSilent = next.stage == SkillTest.Stage.SPEAKING
                done(keep(answer))
            } else {
                failures = 0
                grade()
            }
        }
    }

    /** The call failed or dropped, which stops the sitting's clock when it was our doing. */
    fun readAgain() {
        reading?.cancel()
        reading = viewModelScope.launch { keep(store.read(id)) }
    }

    /** What's owed goes first: a read would only say the time is up. */
    fun onReturn() {
        if (sitting == null || isTalking || busy != null || sitting?.result != null) return
        val isAsking = sitting?.stage == SkillTest.Stage.QUESTION || sitting?.stage == SkillTest.Stage.WRITING
        when {
            isTimeUp && owesAnswer -> retry()
            isTimeUp || !isAsking || deadline.let { it == null || now() < it } -> readAgain()
        }
    }

    fun resume() {
        if (busy != null) return
        begin(SittingPart.Pause)
        viewModelScope.launch { done(keep(store.resume(id))) }
    }

    fun finish() {
        if (busy != null) return
        viewModelScope.launch { grade() }
    }

    private suspend fun grade() {
        begin(SittingPart.Result)
        done(keep(finishSitting()))
    }

    /** While another device's request is grading the sitting, it's read again until its result is in. */
    private suspend fun finishSitting(): SittingAnswer {
        var answer = store.finish(id)
        repeat(GRADING_READS) {
            val next = (answer as? SittingAnswer.Read)?.sitting ?: return answer
            if (next.result != null) return answer
            delay(GRADING_READ_EVERY)
            answer = store.read(id)
        }
        return if ((answer as? SittingAnswer.Read)?.sitting?.result != null) answer else SittingAnswer.Failed(ApiError.Unavailable)
    }

    fun retry() {
        if (busy != null) return
        when {
            hasTalked -> sendTalk()
            unsent != null -> viewModelScope.launch { sendUnsent() }
            sitting?.stage == SkillTest.Stage.PAUSED -> resume()
            owesText -> sendText()
            else -> finish()
        }
    }

    /** Their page takes the check in place of the words they had typed for it. */
    fun showOnPage() {
        val skillId = sitting?.result?.skillId
        if (isShowing) return
        isShowing = true
        notShown.clear()
        val started = visit.number
        val change =
            skillId?.let {
                PageChange.Visibility(
                    PageVisibilityInput(
                        id = it,
                        isShown = true,
                        section = PageVisibilityInput.Section.SKILLS,
                        replacesId = sitting?.profileSkillId,
                    ),
                )
            }
        viewModelScope.launch {
            val isShown = change != null && page.change(change) == PageOutcome.Saved
            isShowing = false
            if (isShown) shown.send(started, Unit) else notShown.send(started, Unit)
        }
    }

    private val SittingAnswer.isRefused get() = this is SittingAnswer.Read && !isSaved

    private val SittingAnswer.isTooLate
        get() = this is SittingAnswer.Read && !isSaved && sitting.stage == SkillTest.Stage.FINISH

    private companion object {
        val SAVE_AFTER = 1.5.seconds
        val GRADING_READ_EVERY = 3.seconds
        const val GRADING_READS = 30
        const val TICK_MS = 1_000L
    }
}
