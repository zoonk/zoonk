package com.zoonk.android.feature.practice

import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.Drill
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.StudyBlockCompletion

/** A blank answer can come from either: Leave blank with Check, or the not-sure button. */
enum class AnswerSender { Check, NotSure }

sealed interface RunPhase {
    data object Answering : RunPhase

    data class Checking(
        val sender: AnswerSender,
    ) : RunPhase

    data class Checked(
        val answer: Answer,
        val feedback: AnswerFeedback,
    ) : RunPhase

    data object AnswerFailed : RunPhase

    /** A session's block only: the question was answered elsewhere. */
    data object AlreadyAnswered : RunPhase

    /** A session's block only: finishing can prepare the rest of the day, so it waits for a tap. */
    data object FinishReady : RunPhase

    data object Finishing : RunPhase

    data object FinishFailed : RunPhase

    /** A session's block only; a mistakes practice ends with its own summary. */
    data class Finished(
        val completion: StudyBlockCompletion,
    ) : RunPhase
}

enum class DrillStage { Ideas, Open }

data class Graded(
    val isCorrect: Boolean,
    val blank: Boolean,
)

/** [answers] are this visit's, by step. */
data class QuestionRun(
    val index: Int,
    val phase: RunPhase,
    val stage: DrillStage,
    val saveFailures: Int = 0,
    val answers: Map<Int, Graded> = emptyMap(),
) {
    val canAnswer: Boolean get() = phase == RunPhase.Answering || phase == RunPhase.AnswerFailed

    fun checking(sender: AnswerSender) = copy(phase = RunPhase.Checking(sender))

    /** [blank] answers are neither right nor wrong: a block's blank statement, a practice's honest "I don't know". */
    fun answered(
        answer: Answer,
        feedback: AnswerFeedback,
        blank: Boolean = feedback.blank,
    ) = copy(
        phase = RunPhase.Checked(answer, feedback),
        saveFailures = 0,
        answers = answers + (index to Graded(feedback.isCorrect, blank)),
    )

    fun failed(phase: RunPhase) =
        copy(
            phase = phase,
            saveFailures = saveFailures + if (phase == RunPhase.AnswerFailed || phase == RunPhase.FinishFailed) 1 else 0,
        )

    fun start() = copy(stage = DrillStage.Open)

    fun next(questions: List<Question>): QuestionRun {
        val next = index + 1
        return if (next >= questions.size) {
            copy(index = next, phase = RunPhase.Finishing)
        } else {
            copy(index = next, phase = RunPhase.Answering, stage = openingStage(questions, next))
        }
    }

    fun finishing() = copy(phase = RunPhase.Finishing)

    fun finished(completion: StudyBlockCompletion) = copy(phase = RunPhase.Finished(completion), saveFailures = 0)

    companion object {
        /** Resumes at the first unanswered question; a fully answered block waits for Finish. */
        fun begin(questions: List<Question>): QuestionRun {
            val index = questions.indexOfFirst { it.answered == null }.takeIf { it >= 0 } ?: questions.size
            val phase = if (index >= questions.size) RunPhase.FinishReady else RunPhase.Answering
            return QuestionRun(index, phase, openingStage(questions, index))
        }

        private fun openingStage(
            questions: List<Question>,
            index: Int,
        ): DrillStage {
            val drill = questions.getOrNull(index)?.drill ?: return DrillStage.Open
            val first = questions.getOrNull(index - 1)?.mistakeId != questions[index].mistakeId
            return when {
                first && drill.isIdeaFirst -> DrillStage.Ideas
                else -> DrillStage.Open
            }
        }
    }
}

/** A blank statement is read, neither right nor wrong. */
fun segments(
    questions: List<Question>,
    run: QuestionRun,
): List<TaskSegment> =
    questions.mapIndexed { index, question ->
        val graded = run.answers[index] ?: question.answered?.let { Graded(it.isCorrect, it.blank) }
        when {
            graded == null -> if (index == run.index) TaskSegment.Current else TaskSegment.Ahead
            graded.blank -> TaskSegment.Read
            graded.isCorrect -> TaskSegment.Right
            else -> TaskSegment.Wrong
        }
    }

data class NetTally(
    val right: Int,
    val wrong: Int,
    val first: Boolean,
    val mixed: Boolean,
)

/** This visit's answers, else an earlier visit's, so a blank still counts as neither after a reload. */
fun netTally(
    questions: List<Question>,
    run: QuestionRun,
    isNetScored: (Question) -> Boolean,
): NetTally? {
    val scored = questions.indices.filter { isNetScored(questions[it]) }
    if (run.index !in scored) return null

    val graded =
        scored.mapNotNull { index ->
            run.answers[index] ?: questions[index].answered?.let { Graded(it.isCorrect, it.blank) }
        }
    val right = graded.count { it.isCorrect }
    val blank = graded.count { !it.isCorrect && it.blank }
    return NetTally(
        right = right,
        wrong = graded.size - right - blank,
        first = run.index == scored.first(),
        mixed = scored.size < questions.size,
    )
}

enum class NotSure { Drill, DontKnowYet }

/** A mistakes practice offers "I don't know yet" on [every] question, and a block on a learning match too. */
fun notSureOffer(
    question: Question,
    every: Boolean = false,
): NotSure? =
    when {
        question.drill?.kind == Drill.Kind.NoGuessing -> NotSure.Drill
        every || question.format == QuestionFormat.Typed || question.key != null -> NotSure.DontKnowYet
        else -> null
    }
