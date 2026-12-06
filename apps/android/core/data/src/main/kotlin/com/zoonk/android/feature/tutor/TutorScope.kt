package com.zoonk.android.feature.tutor

import androidx.compose.runtime.Immutable
import com.zoonk.api.models.LessonStepAnswer

/** What the learner asks about: the next question is about it, in its conversation ([thread]). */
@Immutable
sealed interface TutorScope {
    /** One of the goal's buddy conversations, named by the app before its first question creates it. */
    data class Plan(
        val goalId: String,
        val conversationId: String,
    ) : TutorScope

    /** A [module] is a part of a plan that isn't an exam, which its pages and the buddy call a module, not a subject. */
    data class Subject(
        val goalId: String,
        val subjectKey: String,
        val module: Boolean,
    ) : TutorScope

    data class Chapter(
        val chapterId: String,
    ) : TutorScope

    data class Mock(
        val blockId: String,
    ) : TutorScope

    /** [stepIds] are the screens the learner was shown, so the answer stays within them. */
    data class Lesson(
        val lessonId: String,
        val stepIds: List<String> = emptyList(),
    ) : TutorScope

    /** [stepNumber] counts from 1, as the learner sees it. */
    data class Step(
        val lessonId: String,
        val stepId: String,
        val stepNumber: Int,
        val mistakeId: String? = null,
    ) : TutorScope

    /** The learner's checked answer on a step; it shares the step's conversation. */
    data class Answer(
        val lessonId: String,
        val stepId: String,
        val stepNumber: Int,
        val answer: LessonStepAnswer,
        val mistakeId: String? = null,
    ) : TutorScope

    /**
     * A session's or practice's question: whether it was checked, and the session block it's asked
     * in (none in mistakes practice). Checking it doesn't start another conversation.
     */
    data class Item(
        val itemId: String,
        val blockId: String?,
        val answered: Boolean,
        val mistakeId: String? = null,
    ) : TutorScope

    /**
     * A finished call, asked about from its result: [callId] is its conversation's id, [goalId] the call's own goal (none
     * once it's gone), never the learner's active goal, and [kind] the result it's asked from.
     */
    data class Call(
        val callId: String,
        val goalId: String?,
        val kind: Kind,
    ) : TutorScope {
        /** Which result it's asked from, with what that result shows that the buddy's one-tap questions start from. */
        @Immutable
        sealed interface Kind {
            /** A practice or checkpoint call; [feedback] is null when its review wrote nothing. */
            data class Practice(
                val feedback: Feedback?,
            ) : Kind

            /** [graded] once it has an estimate. */
            data class SpeakingMock(
                val graded: Boolean,
            ) : Kind

            /** An exam's speaking task, [graded] once it has an estimate. */
            data class ExamTask(
                val graded: Boolean,
            ) : Kind
        }

        /** What a practice call's review shows: a goal it didn't get across, a better way to say something, a word to practice. */
        data class Feedback(
            val missedGoal: Boolean,
            val fix: Boolean,
            val word: String?,
        )
    }
}

val TutorScope.goalId: String?
    get() =
        when (this) {
            is TutorScope.Plan -> goalId
            is TutorScope.Subject -> goalId
            is TutorScope.Call -> goalId
            else -> null
        }

/** What the server labels a question asked in this scope. */
val TutorScope.about: TutorTurn.About
    get() =
        when (this) {
            is TutorScope.Plan -> TutorTurn.About.Plan
            is TutorScope.Subject -> TutorTurn.About.Subject
            is TutorScope.Chapter -> TutorTurn.About.Chapter
            is TutorScope.Mock -> TutorTurn.About.Mock
            is TutorScope.Lesson -> TutorTurn.About.Lesson
            is TutorScope.Step -> TutorTurn.About.Step
            is TutorScope.Answer -> TutorTurn.About.Answer
            is TutorScope.Item -> if (answered) TutorTurn.About.Answer else TutorTurn.About.Item
            is TutorScope.Call -> TutorTurn.About.Call
        }

/** What a question asked in this scope is about, as [TutorTurn.topic] reads it from the server. */
val TutorScope.topic: String
    get() =
        when (this) {
            is TutorScope.Step -> stepTopic(TutorTurn.About.Step, stepId, stepNumber.toLong())
            is TutorScope.Answer -> stepTopic(TutorTurn.About.Answer, stepId, stepNumber.toLong())
            is TutorScope.Item -> itemTopic(answered)
            else -> about.name
        }

/** A saved question keeps its step's number once the step itself is removed from the lesson. */
internal fun stepTopic(
    about: TutorTurn.About,
    stepId: String?,
    stepNumber: Long,
) = "${about.name}:${stepId ?: "#$stepNumber"}"

internal fun itemTopic(answered: Boolean) = "Item:$answered"

/** One conversation per learner and thread: a lesson keeps one for itself and one per screen. */
sealed interface TutorThreadKey {
    data class Plan(
        val goalId: String,
        val conversationId: String,
    ) : TutorThreadKey

    data class Subject(
        val goalId: String,
        val subjectKey: String,
    ) : TutorThreadKey

    data class Chapter(
        val chapterId: String,
    ) : TutorThreadKey

    data class Mock(
        val blockId: String,
    ) : TutorThreadKey

    data class Lesson(
        val lessonId: String,
    ) : TutorThreadKey

    data class Step(
        val lessonId: String,
        val stepId: String,
        val mistakeId: String? = null,
    ) : TutorThreadKey

    data class Item(
        val itemId: String,
        val mistakeId: String? = null,
    ) : TutorThreadKey

    /** A call's conversation: each call has its own, a retry included. */
    data class Call(
        val callId: String,
    ) : TutorThreadKey
}

val TutorScope.thread: TutorThreadKey
    get() =
        when (this) {
            is TutorScope.Plan -> TutorThreadKey.Plan(goalId, conversationId)
            is TutorScope.Subject -> TutorThreadKey.Subject(goalId, subjectKey)
            is TutorScope.Chapter -> TutorThreadKey.Chapter(chapterId)
            is TutorScope.Mock -> TutorThreadKey.Mock(blockId)
            is TutorScope.Lesson -> TutorThreadKey.Lesson(lessonId)
            is TutorScope.Step -> TutorThreadKey.Step(lessonId, stepId, mistakeId)
            is TutorScope.Answer -> TutorThreadKey.Step(lessonId, stepId, mistakeId)
            is TutorScope.Item -> TutorThreadKey.Item(itemId, mistakeId)
            is TutorScope.Call -> TutorThreadKey.Call(callId)
        }
