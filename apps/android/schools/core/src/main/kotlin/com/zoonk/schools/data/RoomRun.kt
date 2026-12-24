package com.zoonk.schools.data

import com.zoonk.schools.api.models.RoomQuestion
import com.zoonk.schools.api.models.RoomToAsk
import com.zoonk.schools.api.models.RoomToAskSet
import kotlinx.serialization.Serializable
import java.util.UUID
import kotlin.time.Instant

/** The most a check asks: a few minutes of a class. A test asks every one of its questions. */
private const val CHECK_LENGTH = 5

@Serializable
data class RoomAnswer(
    val id: String,
    val enrollmentId: String,
    val choice: Int,
    val at: Instant,
    /** What the teacher tapped is what the student said, whatever a card nearby shows. */
    val isTapped: Boolean,
)

@Serializable
data class AskedQuestion(
    val questionId: String,
    /** By enrollment. */
    val answers: Map<String, RoomAnswer> = emptyMap(),
    /** Hands the teacher counted for each choice. */
    val hands: Map<Int, Int> = emptyMap(),
    val isShown: Boolean = false,
) {
    val answered: Int get() = answers.size + hands.values.sum()

    /** How many chose each. */
    fun bars(question: RoomQuestion): List<Int> =
        List(question.choices) { choice -> (hands[choice] ?: 0) + answers.values.count { it.choice == choice } }
}

val RoomQuestion.choices: Int get() = options?.size ?: 2

/**
 * One time a teacher asks a class, as their phone holds it, as the web's `room-run`. A question goes to the school once its answer is
 * shown, since until then it can still change.
 */
@Serializable
data class RoomRun(
    val id: String,
    val room: RoomToAsk,
    val usesCards: Boolean,
    val asked: List<AskedQuestion>,
    val isOver: Boolean = false,
    /** To go on after a call or a locked screen, and not a day later. */
    val movedAtMillis: Long,
) {
    val set: RoomToAskSet get() = checkNotNull(room.set) { "A room with nothing to ask never starts" }
    val isTest: Boolean get() = set.testId != null
    val length: Int get() = if (isTest) set.questions.size else minOf(CHECK_LENGTH, set.questions.size)
    val current: AskedQuestion get() = asked.last()
    val question: RoomQuestion get() = checkNotNull(find(current.questionId))
    val hasNext: Boolean get() = asked.size < length

    fun find(questionId: String): RoomQuestion? = set.questions.firstOrNull { it.id == questionId }

    fun answer(answer: RoomAnswer): RoomRun {
        val before = current.answers[answer.enrollmentId]
        val isSettled = !answer.isTapped && (before?.isTapped == true || before?.choice == answer.choice)
        return if (current.isShown || isSettled) this else change { it.copy(answers = it.answers + (answer.enrollmentId to answer)) }
    }

    fun countHands(
        choice: Int,
        count: Int,
    ): RoomRun = change { it.copy(hands = it.hands + (choice to count)) }

    /** In a test nobody sees an answer: what the room said is saved, and the next question is up. */
    fun show(): RoomRun = change { it.copy(isShown = true) }.let { if (isTest) it.next() else it }

    fun next(): RoomRun = if (hasNext) copy(asked = asked + AskedQuestion(set.questions[asked.size].id)) else copy(isOver = true)

    private fun change(change: (AskedQuestion) -> AskedQuestion) = copy(asked = asked.dropLast(1) + change(current))

    companion object {
        fun start(
            room: RoomToAsk,
            usesCards: Boolean,
            nowMillis: Long,
        ) = RoomRun(
            UUID.randomUUID().toString(),
            room,
            usesCards,
            asked = listOf(AskedQuestion(checkNotNull(room.set).questions.first().id)),
            movedAtMillis = nowMillis,
        )
    }
}
