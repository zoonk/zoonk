package com.zoonk.android.feature.pronunciation

import android.content.Context
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.PendingTakeDisputes
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.TakeDispute
import com.zoonk.android.feature.audio.VoiceIssue
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationReviews
import com.zoonk.api.models.PronunciationReviewsNextDay
import com.zoonk.api.models.PronunciationRoundResult
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch
import java.util.UUID

sealed interface RoundStep {
    /** [disputed]: the learner said they said it right, so the take counts neither way. */
    data class Sentence(
        val index: Int,
        val grade: PronunciationAnswerGrade? = null,
        val disputed: Boolean = false,
    ) : RoundStep

    data class Result(
        val result: PronunciationRoundResult?,
    ) : RoundStep
}

/**
 * Main's `usePronunciationRound`. The round is counted once, at the end, and only when a take still counts: one the learner
 * said they said right doesn't. A round with none ends without a result, back where it was opened ([ended]). It keeps the
 * sentences it started with, even if grading changes what's due.
 */
@Stable
class PronunciationRound(
    val language: String,
    val sentences: List<ReviewSentence>,
    /** With no sentence due: the learner's next day words come back, and how many. */
    val nextDay: PronunciationReviewsNextDay? = null,
    private val answer: suspend (reviewId: String, roundId: String, VoiceRecording) -> GradeOutcome<PronunciationAnswerGrade>,
    private val complete: suspend (roundId: String) -> MutationResult<PronunciationRoundResult>,
    /** Where "I said it right" goes. */
    private val takes: SpokenTakes? = null,
) {
    val roundId = UUID.randomUUID().toString()

    var step: RoundStep by mutableStateOf(if (sentences.isEmpty()) RoundStep.Result(null) else RoundStep.Sentence(0))
        private set

    var outcomes by mutableStateOf(emptyMap<Int, TaskSegment>())
        private set

    var pending by mutableStateOf(false)
        private set

    var finishFailures by mutableIntStateOf(0)
        private set

    /** Takes that count, a wrong one the learner didn't dispute included. */
    private var counted by mutableIntStateOf(0)

    /** Nothing said so far counts, so the round's end has no result to show. */
    val countsNothing: Boolean get() = counted == 0

    /** The wrong take in view, while it can still be disputed, with its recording. */
    var dispute by mutableStateOf<TakeDispute?>(null)
        private set

    private val disputes = PendingTakeDisputes()

    /**
     * As in the lesson, a sentence's takes after a missed start go without the mic's startup, so a slow mic can't ask
     * for a retake forever.
     */
    private var missedStartAt: Int? = null

    /**
     * The round's screen, the take's asker, as `VoiceAnswerModel`'s line is: a take that couldn't be graded says why
     * ([issue]) only on the visit that recorded it, through a recreation but not after Login or another screen opened
     * over the round.
     */
    val visit = Visit()

    private val takeIssue = visit.outcome<VoiceIssue>()

    /** The round ended with nothing that counts: its screen closes, back where it was opened. */
    val ended = visit.outcome<Unit>()

    /** Why the take in view couldn't be graded. */
    val issue: VoiceIssue? get() = takeIssue.value

    val index: Int get() = (step as? RoundStep.Sentence)?.index ?: sentences.size

    val segments: List<TaskSegment>
        get() = sentences.indices.map { outcomes[it] ?: if (it == index) TaskSegment.Current else TaskSegment.Ahead }

    var attempt = 0
        private set

    /** The attempt whose take marked each sentence on the meter, as Apple's `markedTakes`: a late dispute un-marks only its own take. */
    private var markedAttempts = emptyMap<Int, Int>()

    /**
     * A take answers the attempt it was recorded for. One from an earlier attempt, one that arrives
     * while another is graded or once the sentence has its grade is dropped.
     */
    suspend fun record(
        attempt: Int,
        recording: VoiceRecording,
    ) {
        val sentence = step as? RoundStep.Sentence ?: return
        if (attempt != this.attempt || sentence.grade != null || pending) return
        val index = sentence.index
        val reviewId = sentences[index].id
        val started = visit.number
        val sent = if (missedStartAt == index) recording.withoutMicStartup() else recording
        pending = true
        try {
            // Only a retake of this review can count its held take.
            disputes.await(reviewId)
            val issue =
                when (val outcome = answer(reviewId.toString(), roundId, sent)) {
                    is GradeOutcome.Graded -> {
                        counted++
                        outcomes = outcomes + (index to if (outcome.value.isCorrect) TaskSegment.Right else TaskSegment.Wrong)
                        markedAttempts = markedAttempts + (index to attempt)
                        dispute =
                            outcome.value.disputeId
                                ?.takeIf { takes != null }
                                ?.let { TakeDispute(it, sent) }
                        step = RoundStep.Sentence(index, grade = outcome.value)
                        takeIssue.clear()
                        null
                    }

                    GradeOutcome.NoSpeech -> {
                        VoiceIssue.NoSpeech
                    }

                    GradeOutcome.MissedStart -> {
                        if (visit.number == started) missedStartAt = index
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

    /**
     * "I said it right" on the take in view. Once the server takes it back, the take counts neither way: its sentence is
     * neither right nor wrong on the meter, and nothing of the review changes. Continue and Try again don't wait for it.
     */
    suspend fun disputeTake() {
        val held = dispute ?: return
        val takes = takes ?: return
        val index = (step as? RoundStep.Sentence)?.index ?: return
        val takeAttempt = attempt
        disputes.dispute(held, takes, reviewId = sentences[index].id) {
            counted--
            // Try again on this sentence started another take, whose outcome stays.
            if (markedAttempts[index] == takeAttempt) outcomes = outcomes + (index to TaskSegment.Read)
            val shown = step as? RoundStep.Sentence
            if (shown?.index == index && attempt == takeAttempt) step = shown.copy(disputed = true)
        }
    }

    /** "Send recording" under "Not counted": the take's own bytes, which Continue never waits for. */
    suspend fun sendTakeRecording() {
        val held = dispute ?: return
        val takes = takes ?: return
        held.sendRecording(takes)
    }

    /** The learner said no to the microphone this time; Record asks again. */
    fun refused() = takeIssue.send(visit.number, VoiceIssue.Refused)

    fun tryAgain() {
        val index = (step as? RoundStep.Sentence)?.index ?: return
        attempt++
        outcomes = outcomes - index
        markedAttempts = markedAttempts - index
        dispute = null
        takeIssue.clear()
        step = RoundStep.Sentence(index)
    }

    suspend fun next() {
        val index = (step as? RoundStep.Sentence)?.index ?: return
        if (index !in outcomes) outcomes = outcomes + (index to TaskSegment.Read)
        attempt++
        dispute = null
        takeIssue.clear()
        if (index + 1 < sentences.size) {
            step = RoundStep.Sentence(index + 1)
            return
        }
        finish()
    }

    /** Busy from the tap, as the web's See result is while the last dispute decides: no new take starts under a round that's ending. */
    suspend fun finish() {
        val started = visit.number
        pending = true
        try {
            disputes.await()
            if (counted == 0) {
                ended.send(started, Unit)
                return
            }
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
        takes: SpokenTakes? = null,
    ) {
        if (round != null) return
        round =
            PronunciationRound(
                language = reviews?.language.orEmpty(),
                sentences = reviews?.sentences.orEmpty(),
                nextDay = reviews?.nextDay,
                answer = { reviewId, roundId, recording -> store.answer(reviewId, goalId, roundId, recording) },
                complete = { roundId -> store.finish(roundId, goalId) },
                takes = takes,
            )
    }

    fun disputeTake() {
        viewModelScope.launch(start = CoroutineStart.UNDISPATCHED) { round?.disputeTake() }
    }

    fun sendTakeRecording() {
        viewModelScope.launch { round?.sendTakeRecording() }
    }

    fun record() {
        val round = round ?: return
        val attempt = round.attempt
        recorder.start { recording ->
            viewModelScope.launch {
                round.record(attempt, recording)
                // A take started before this one was graded would answer a sentence that has its grade.
                if ((round.step as? RoundStep.Sentence)?.grade != null) recorder.cancel()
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
