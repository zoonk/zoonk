package com.zoonk.android.feature.checkpoint

import android.os.SystemClock
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.recode
import com.zoonk.android.feature.practice.block.isStaleBlock
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.android.feature.questions.TranscriptLine
import com.zoonk.api.models.Checkpoint
import com.zoonk.api.models.ItemSetListeningTranscriptInner
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.math.min

data class Duel(
    val read: CheckpointRead,
    val state: DuelState,
)

/** Plays a checkpoint (main's `useCheckpointDuel`); the duel keeps the questions it started with. */
class CheckpointViewModel(
    private val blockId: UUID,
    private val store: CheckpointStore,
    now: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel() {
    private val mutableDuel = MutableStateFlow<Duel?>(null)
    val duel: StateFlow<Duel?> = mutableDuel.asStateFlow()

    private val closing = MutableStateFlow(false)
    val closed: StateFlow<Boolean> = closing.asStateFlow()
    private var closeWhenFinished = false

    val checkpoint get() = store.checkpoints[blockId]

    internal val questionClock = QuestionClock(now)
    private var sent: Answer? = null
    private var finishing: Job? = null

    /** Only from a read made since the last answer: a kept one may ask again what was answered since. */
    fun begin(checkpoint: Checkpoint) {
        if (mutableDuel.value != null || this.checkpoint.freshState.value !is LoadState.Loaded) return
        mutableDuel.value = Duel(checkpoint.read(), DuelState.of(checkpoint))
        questionClock.restart()
    }

    fun select(answer: Answer?) = update { if (it.pending || it.feedback != null) it else it.copy(selected = answer) }

    fun confirm(answer: Answer) {
        val current = mutableDuel.value ?: return
        val question = current.state.current(current.read) ?: return
        if (current.state.pending || current.state.feedback != null) return
        update { it.copy(pending = true, error = null) }
        sent = answer

        viewModelScope.launch {
            val duration = min(MAX_ANSWER_MS, questionClock.durationMs())
            when (val result = store.answer(current.read.checkpoint, question.itemId, answer, duration)) {
                is MutationResult.Done -> {
                    sent = null
                    val feedback = result.value
                    val transcript = question.set?.id?.let { set -> feedback.transcript?.let { set to it.lines() } }
                    update { it.answered(question.itemId, answer, feedback.isCorrect, feedback.reinforcementLessons?.toInt(), transcript) }
                }

                is MutationResult.Failed -> {
                    update { it.copy(pending = false, error = DuelError.Answer, saveFailures = it.saveFailures + 1) }
                    if (result.isStaleBlock) reread()
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    fun next() {
        val current = mutableDuel.value ?: return
        if (current.state.feedback == null && current.state.current(current.read) != null) return
        update { it.copy(feedback = null) }
        questionClock.restart()
        if (current.state.score(current.read).done) finish()
    }

    fun retry() {
        val state = mutableDuel.value?.state ?: return
        if (state.error == DuelError.Finish) finish() else sent?.let(::confirm)
    }

    private fun finish() {
        if (finishing?.isActive == true) return
        val checkpoint = mutableDuel.value?.read?.checkpoint ?: return
        update { it.copy(pending = true, error = null) }
        finishing =
            viewModelScope.launch {
                when (val result = store.finish(checkpoint)) {
                    is MutationResult.Done -> {
                        update { it.finished(result.value) }
                    }

                    is MutationResult.Failed -> {
                        update { it.copy(pending = false, error = DuelError.Finish, saveFailures = it.saveFailures + 1) }
                    }

                    MutationResult.Obsolete -> {}
                }
                if (closeWhenFinished) closing.value = true
            }
    }

    /** Leaving while the duel finishes waits for it: leaving the screen would cancel the save. */
    fun close() {
        if (finishing?.isActive == true) closeWhenFinished = true else closing.value = true
    }

    /** The answer was saved elsewhere or the duel ended: start again from what the server has. */
    private fun reread() {
        viewModelScope.launch {
            checkpoint.refresh()
            val loaded = (checkpoint.state.value as? LoadState.Loaded)?.value ?: return@launch
            sent = null
            mutableDuel.value = Duel(loaded.read(), DuelState.of(loaded))
            questionClock.restart()
        }
    }

    private fun update(change: (DuelState) -> DuelState) = mutableDuel.update { it?.copy(state = change(it.state)) }

    private companion object {
        const val MAX_ANSWER_MS = 3_600_000L
    }
}

private fun List<ItemSetListeningTranscriptInner>.lines(): List<TranscriptLine> =
    map {
        it.recode<ItemSetListeningTranscriptInner, TranscriptLine>()
    }
