package com.zoonk.schools.data

import com.zoonk.schools.api.models.RoomQuestion
import com.zoonk.schools.api.models.RoomToAsk
import com.zoonk.schools.api.models.RoomToAskSet
import kotlinx.serialization.Serializable
import java.util.UUID
import kotlin.math.abs
import kotlin.time.Instant

/** The most a check asks: a few minutes of a class. A test asks every one of its questions. */
private const val CHECK_LENGTH = 5
private const val RACE_LENGTH = 8

const val FEWEST_TEAMS = 2
const val MOST_TEAMS = 4

/** What part of the room gets a question before a race's next one is a step harder, or easier. */
private const val GOES_HARDER = 0.7
private const val GOES_EASIER = 0.4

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
    /** Hands the teacher counted for each choice, or in a race for each table that got it. */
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
    /** Who sits at each table of a race, by enrollment. Empty when it isn't one. */
    val teams: List<List<String>> = emptyList(),
    val isOver: Boolean = false,
    /** To go on after a call or a locked screen, and not a day later. */
    val movedAtMillis: Long,
) {
    val set: RoomToAskSet get() = checkNotNull(room.set) { "A room with nothing to ask never starts" }
    val isTest: Boolean get() = set.testId != null
    val isRace: Boolean get() = teams.isNotEmpty()
    val length: Int get() = if (isTest) set.questions.size else minOf(if (isRace) RACE_LENGTH else CHECK_LENGTH, set.questions.size)
    val current: AskedQuestion get() = asked.last()
    val question: RoomQuestion get() = checkNotNull(find(current.questionId))
    val hasNext: Boolean get() = asked.size < length && pickNext() != null

    /** In a race by hands, each table says how many of it got the question. */
    val countsTables: Boolean get() = isRace && !usesCards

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

    fun next(): RoomRun {
        val next = pickNext().takeIf { hasNext } ?: return copy(isOver = true)
        return copy(asked = asked + AskedQuestion(next.id))
    }

    private fun pickNext(): RoomQuestion? {
        val left = set.questions.filter { question -> asked.none { it.questionId == question.id } }
        return if (isRace) pickNextInRace(left, asked.lastOrNull()?.let { find(it.questionId) }, share()) else left.firstOrNull()
    }

    /** What part of the room got the last question. Null when nobody answered. */
    private fun share(): Double? {
        val last = asked.lastOrNull() ?: return null
        if (countsTables) {
            return teams.sumOf { it.size }.takeIf { it > 0 }?.let {
                last.hands.values
                    .sum()
                    .toDouble() / it
            }
        }
        val question = find(last.questionId) ?: return null
        return last.answered.takeIf { it > 0 }?.let { last.bars(question)[question.right.toInt()].toDouble() / it }
    }

    /** How far each table is, from 0 to 1: a whole table that gets every question reaches the end. */
    fun places(): List<Double> =
        teams.mapIndexed { index, team ->
            asked.filter { it.isShown }.sumOf { one ->
                if (countsTables) {
                    if (team.isEmpty()) 0.0 else minOf((one.hands[index] ?: 0).toDouble() / team.size, 1.0)
                } else {
                    val answers = team.mapNotNull { one.answers[it] }
                    val right = find(one.questionId)?.right?.toInt()
                    if (answers.isEmpty()) 0.0 else answers.count { it.choice == right }.toDouble() / answers.size
                }
            } / length
        }

    private fun change(change: (AskedQuestion) -> AskedQuestion) = copy(asked = asked.dropLast(1) + change(current))

    companion object {
        fun start(
            room: RoomToAsk,
            usesCards: Boolean,
            nowMillis: Long,
            teams: List<List<String>> = emptyList(),
        ) = RoomRun(UUID.randomUUID().toString(), room, usesCards, emptyList(), teams, movedAtMillis = nowMillis).next()
    }
}

/**
 * The next question of a race, by a rule anyone can read. When most of the room got the last one the next is a step harder, when few did
 * it's a step easier, and otherwise it stays. The closest one left is asked, and the first is an easy one.
 */
internal fun pickNextInRace(
    left: List<RoomQuestion>,
    last: RoomQuestion?,
    share: Double?,
): RoomQuestion? {
    if (last == null || share == null) return left.minByOrNull { it.level }
    val step =
        if (share >= GOES_HARDER) {
            1
        } else if (share < GOES_EASIER) {
            -1
        } else {
            0
        }
    val wanted = last.level + step
    return left.sortedWith(compareBy({ abs(it.level - wanted) }, { -it.level * step })).firstOrNull()
}

/** Tables in the class's own order, as even as they go, for a teacher who hasn't picked any. */
fun splitTeams(
    count: Int,
    enrollmentIds: List<String>,
): List<List<String>> = List(count) { team -> enrollmentIds.filterIndexed { index, _ -> index * count / enrollmentIds.size == team } }

/** The tables a class sat at last time, with whoever is new at the first, or as even as they go. */
fun RoomToAsk.lastTeams(): List<List<String>> {
    val here = students.filter { !it.isAway }.map { it.enrollmentId }
    val last = teams.map { team -> team.filter { it in here } }
    if (last.size < FEWEST_TEAMS) return splitTeams(MOST_TEAMS, here)
    val placed = last.flatten().toSet()
    return last.mapIndexed { index, team -> if (index == 0) team + here.filter { it !in placed } else team }
}
