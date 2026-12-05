package com.zoonk.android.feature.pronunciation

import android.content.Context
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceIssue
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationReviews
import com.zoonk.api.models.PronunciationReviewsNextDay
import com.zoonk.api.models.PronunciationRoundResult
import kotlinx.coroutines.launch
import java.util.UUID

sealed interface RoundStep {
    data class Word(
        val index: Int,
        val grade: PronunciationAnswerGrade? = null,
    ) : RoundStep

    data class Result(
        val result: PronunciationRoundResult?,
    ) : RoundStep
}

/**
 * Main's `usePronunciationRound`. The round is counted once, at the end, and only when a word was
 * said. It keeps the words it started with, even if grading changes what's due.
 */
@Stable
class PronunciationRound(
    val language: String,
    val words: List<ReviewWord>,
    /** With no word due: the learner's next day words come back, and how many. */
    val nextDay: PronunciationReviewsNextDay? = null,
    private val answer: suspend (reviewId: String, roundId: String, VoiceRecording) -> GradeOutcome<PronunciationAnswerGrade>,
    private val complete: suspend (roundId: String) -> MutationResult<PronunciationRoundResult>,
) {
    val roundId = UUID.randomUUID().toString()

    var step: RoundStep by mutableStateOf(if (words.isEmpty()) RoundStep.Result(null) else RoundStep.Word(0))
        private set

    /** Each word's [TaskSegment.Right], [TaskSegment.Wrong] or, when skipped, [TaskSegment.Read]. */
    var outcomes by mutableStateOf(emptyMap<Int, TaskSegment>())
        private set

    var pending by mutableStateOf(false)
        private set

    var finishFailures by mutableStateOf(0)
        private set

    private var hasAnswers = false

    /**
     * The round's screen, the take's asker, as `VoiceAnswerModel`'s line is: a take that couldn't be graded says why
     * ([issue]) only on the visit that recorded it, through a recreation but not after Login or another screen opened
     * over the round.
     */
    val visit = Visit()

    private val takeIssue = visit.outcome<VoiceIssue>()

    /** Why the take in view couldn't be graded. */
    val issue: VoiceIssue? get() = takeIssue.value

    val index: Int get() = (step as? RoundStep.Word)?.index ?: words.size

    val segments: List<TaskSegment>
        get() = words.indices.map { outcomes[it] ?: if (it == index) TaskSegment.Current else TaskSegment.Ahead }

    /** Bumped by Try again and the next word, so only a take recorded for the attempt in view answers it. */
    var attempt = 0
        private set

    /**
     * A take answers the attempt it was recorded for. One from an earlier attempt, one that arrives
     * while another is graded or once the word has its grade is dropped.
     */
    suspend fun record(
        attempt: Int,
        recording: VoiceRecording,
    ) {
        val word = step as? RoundStep.Word ?: return
        if (attempt != this.attempt || word.grade != null || pending) return
        val index = word.index
        val started = visit.number
        pending = true
        try {
            val issue =
                when (val outcome = answer(words[index].id.toString(), roundId, recording)) {
                    is GradeOutcome.Graded -> {
                        hasAnswers = true
                        outcomes = outcomes + (index to if (outcome.value.isCorrect) TaskSegment.Right else TaskSegment.Wrong)
                        step = RoundStep.Word(index, grade = outcome.value)
                        takeIssue.clear()
                        null
                    }

                    GradeOutcome.NoSpeech -> {
                        VoiceIssue.NoSpeech
                    }

                    GradeOutcome.MissedStart -> {
                        VoiceIssue.MissedStart
                    }

                    is GradeOutcome.Limited -> {
                        VoiceIssue.Limited(outcome.limit)
                    }

                    GradeOutcome.Failed -> {
                        VoiceIssue.Failed
                    }

                    GradeOutcome.Obsolete -> {
                        return
                    }
                }
            issue?.let { takeIssue.send(started, it) }
        } finally {
            pending = false
        }
    }

    /** The learner said no to the microphone this time; Record asks again. */
    fun refused() = takeIssue.send(visit.number, VoiceIssue.Refused)

    fun tryAgain() {
        val index = (step as? RoundStep.Word)?.index ?: return
        attempt++
        outcomes = outcomes - index
        takeIssue.clear()
        step = RoundStep.Word(index)
    }

    suspend fun next() {
        val index = (step as? RoundStep.Word)?.index ?: return
        if (index !in outcomes) outcomes = outcomes + (index to TaskSegment.Read)
        attempt++
        takeIssue.clear()
        if (index + 1 < words.size) {
            step = RoundStep.Word(index + 1)
            return
        }
        finish()
    }

    suspend fun finish() {
        if (!hasAnswers) {
            step = RoundStep.Result(null)
            return
        }
        pending = true
        try {
            when (val result = complete(roundId)) {
                is MutationResult.Done -> {
                    finishFailures = 0
                    step = RoundStep.Result(result.value)
                }

                is MutationResult.Failed -> {
                    finishFailures++
                }

                MutationResult.Obsolete -> {}
            }
        } finally {
            pending = false
        }
    }
}

/** Holds the round and its take through rotation; leaving the screen throws an unfinished take away. */
class PronunciationViewModel(
    context: Context,
) : ViewModel() {
    val recorder = VoiceRecorder(context.applicationContext, viewModelScope)

    var round by mutableStateOf<PronunciationRound?>(null)
        private set

    var microphoneOff by mutableStateOf(false)

    fun start(
        goalId: String,
        reviews: PronunciationReviews?,
        store: PronunciationStore,
    ) {
        if (round != null) return
        round =
            PronunciationRound(
                language = reviews?.language.orEmpty(),
                words = reviews?.words.orEmpty(),
                nextDay = reviews?.nextDay,
                answer = { reviewId, roundId, recording -> store.answer(reviewId, goalId, roundId, recording) },
                complete = { roundId -> store.finish(roundId, goalId) },
            )
    }

    fun record() {
        val round = round ?: return
        val attempt = round.attempt
        recorder.start { recording ->
            viewModelScope.launch {
                round.record(attempt, recording)
                // A take started before this one was graded would answer a word that has its grade.
                if ((round.step as? RoundStep.Word)?.grade != null) recorder.cancel()
            }
        }
    }

    /** For now ([lasting] false, Android asks again on Record) or until Settings. */
    fun refused(lasting: Boolean) {
        if (lasting) microphoneOff = true else round?.refused()
    }

    fun next() {
        viewModelScope.launch {
            val round = round ?: return@launch
            val previous = round.step
            round.next()
            if (round.step != previous) recorder.clearStartFailure()
        }
    }

    fun finish() {
        viewModelScope.launch { round?.finish() }
    }

    override fun onCleared() {
        recorder.cancel()
    }
}
