package com.zoonk.schools.student.practice

import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.value
import com.zoonk.android.feature.practice.AnswerSender
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunControls
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.Submission
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.schools.api.models.FinishLessonOutputFinished
import com.zoonk.schools.data.Practice
import com.zoonk.schools.data.PracticeAnswer
import com.zoonk.schools.data.PracticeStore
import kotlinx.coroutines.launch
import java.util.UUID

/** A teacher's practice, one question at a time, on the school's own record. */
internal class PracticeViewModel(
    private val assignmentId: String,
    private val store: PracticeStore,
    now: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel(),
    RunControls {
    val practice = store.practice(assignmentId)
    val clock = QuestionClock(now)

    /** As this visit plays it, whatever is read again meanwhile. */
    var played by mutableStateOf<Practice?>(null)
        private set
    var run by mutableStateOf<QuestionRun?>(null)
        private set

    /** Once it's done. */
    var finished by mutableStateOf<FinishLessonOutputFinished?>(null)
        private set

    private var workId: String? = null
    private var unsaved: Pair<Submission, UUID>? = null
    private var isFinishing = false

    override val canRetry get() = unsaved != null

    fun begin(read: Practice) {
        if (played != null) return
        play(read)
    }

    private fun play(read: Practice) {
        played = read
        workId = read.workId ?: workId
        run = QuestionRun.begin(read.questions)
        clock.restart()
    }

    /** Once more from the start, in a try of its own that the first answer opens. The one that ended stays as it was. */
    fun again() {
        val ended = played?.takeIf { finished != null } ?: return
        finished = null
        workId = null
        play(ended.copy(workId = null, questions = ended.questions.map { it.copy(answered = null) }))
    }

    /** No question of a class's practice brings back an old mistake. */
    override fun startDrill() = Unit

    override fun submit(
        question: Question,
        answer: Answer,
        sender: AnswerSender,
    ) {
        val before = unsaved
        val submission = Submission.of(question, answer, sender, clock.durationMs(), unsaved = before?.first)
        val isAgain = before?.first?.let { it.question == question && it.answer == answer } == true
        send(submission, if (isAgain) before.second else UUID.randomUUID())
    }

    override fun retry() {
        unsaved?.let { (submission, id) -> send(submission, id) }
    }

    private fun send(
        submission: Submission,
        id: UUID,
    ) {
        val current = run?.takeIf { it.canAnswer } ?: return
        run = current.checking(submission.sender)
        unsaved = submission to id
        viewModelScope.launch {
            val open = start()
            if (open == null) {
                run = run?.failed(RunPhase.AnswerFailed)
                return@launch
            }
            val given = PracticeAnswer(open, submission.question.itemId, submission.answer, submission.durationMs, id)
            when (val saved = store.answer(assignmentId, given)) {
                is MutationResult.Done -> {
                    unsaved = null
                    val feedback = saved.value.feedback
                    run = if (feedback == null) run?.failed(RunPhase.AlreadyAnswered) else run?.answered(submission.answer, feedback)
                }

                is MutationResult.Failed -> {
                    run = run?.failed(RunPhase.AnswerFailed)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    private suspend fun start(): String? {
        workId?.let { return it }
        val started = store.start(assignmentId) as? MutationResult.Done ?: return null
        return started.value.also { workId = it }
    }

    override fun next(questions: List<Question>) {
        when (run?.phase) {
            RunPhase.AlreadyAnswered -> {
                reread()
            }

            is RunPhase.Checked -> {
                clock.restart()
                run = run?.next(questions)
                if (run?.phase == RunPhase.Finishing) finish()
            }

            else -> {}
        }
    }

    /** One of them was answered on another device, so what's left is asked for again. */
    private fun reread() {
        viewModelScope.launch {
            practice.refresh()
            (practice.state.value as? LoadState.Loaded)?.value?.let(::play)
        }
    }

    fun finish() {
        if (isFinishing) return
        isFinishing = true
        run = run?.finishing()
        viewModelScope.launch {
            val ended = start()?.let { store.finish(it) }
            val done = (ended as? MutationResult.Done)?.value?.finished
            if (done != null) {
                finished = done
            } else if (ended != MutationResult.Obsolete) {
                run = run?.failed(RunPhase.FinishFailed)
            }
            isFinishing = false
        }
    }
}
