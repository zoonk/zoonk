package com.zoonk.android.feature.guide

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.GuideBlock
import com.zoonk.api.models.GuideBuild
import com.zoonk.api.models.GuideLook
import com.zoonk.api.models.GuideMove
import com.zoonk.api.models.GuideNumber
import com.zoonk.api.models.GuideOption
import com.zoonk.api.models.GuideSet
import com.zoonk.api.models.GuideTurn
import com.zoonk.api.models.GuideType
import com.zoonk.api.models.LessonStepAnswerActivityAnswerTurns
import kotlin.math.abs
import kotlin.math.floor

/** What a learner did on one turn: every press in order, and whether the app did the turn for them. */
@Immutable
data class TurnWork(
    val presses: List<String> = emptyList(),
    val shown: Boolean = false,
)

/**
 * Where a turn's presses leave it. [line] is what the last press says, [placed] what fits (a build's pieces in order, a tap's
 * places) and [struck] what doesn't, out of play until the turn moves on.
 */
@Immutable
data class TurnProgress(
    val isDone: Boolean,
    val scene: List<GuideBlock>,
    val line: String? = null,
    val missed: Boolean = false,
    val placed: List<String> = emptyList(),
    val struck: List<String> = emptyList(),
)

/** Core's `turn-progress.ts`, which every app follows; `practice-guides.json` holds them together. */
fun GuideTurn.read(work: TurnWork): TurnProgress =
    when (val move = move) {
        is GuideMove.GuidePickValue -> {
            readPicked(move.value.options, need = 1, elsewhere = null, work)
        }

        is GuideMove.GuideTapValue -> {
            readPicked(move.value.places, move.value.need.toInt(), move.value.elsewhere, work)
        }

        is GuideMove.GuideBuildValue -> {
            readBuilt(move.value, work)
        }

        is GuideMove.GuideTypeValue -> {
            readTyped(move.value, work)
        }

        is GuideMove.GuideSetValue -> {
            val isDone =
                work.presses
                    .lastOrNull()
                    ?.toDoubleOrNull()
                    ?.let(move.value::reaches) == true
            TurnProgress(isDone, scene, line = move.value.line.takeIf { isDone })
        }

        is GuideMove.GuideLookValue -> {
            val isPressed = work.presses.isNotEmpty()
            TurnProgress(
                isDone = move.value.press == GuideLook.Press.CONTINUE || isPressed,
                scene = move.value.after?.takeIf { isPressed } ?: scene,
            )
        }

        is GuideMove.GuideWholeToolValue, is GuideMove.GuideMoveUnknownValue -> {
            TurnProgress(isDone = true, scene)
        }
    }

private fun GuideTurn.readPicked(
    options: List<GuideOption>,
    need: Int,
    elsewhere: String?,
    work: TurnWork,
): TurnProgress {
    val right = options.filter { it.isCorrect }.map { it.id }.toSet()
    val placed = work.presses.distinct().filter(right::contains)
    val last = work.presses.lastOrNull()
    val pressed = options.find { it.id == last }

    return TurnProgress(
        isDone = placed.size >= need,
        scene = pressed?.scene ?: scene,
        line = if (pressed == null && last != null) elsewhere else pressed?.line,
        missed = last != null && last !in right,
        placed = placed,
        struck = work.presses.filterNot(right::contains),
    )
}

private fun GuideTurn.readBuilt(
    move: GuideBuild,
    work: TurnWork,
): TurnProgress {
    val placed = mutableListOf<String>()
    val struck = mutableListOf<String>()
    work.presses.forEach { id ->
        if (move.order.getOrNull(placed.size)?.id == id) {
            placed += id
            struck.clear()
        } else {
            struck += id
        }
    }
    val isDone = placed.size == move.order.size
    val missed = struck.lastOrNull()

    return TurnProgress(
        isDone = isDone,
        scene = move.order.getOrNull(placed.size - 1)?.scene ?: scene,
        line = if (isDone) move.line else move.pieces.find { it.id == missed }?.line,
        missed = missed != null,
        placed = placed,
        struck = struck,
    )
}

/** A typed number is pressed as its value ("0.5"), whatever the learner's own notation. */
private fun GuideTurn.readTyped(
    move: GuideType,
    work: TurnWork,
): TurnProgress {
    val last = work.presses.lastOrNull()
    val isDone = last?.toDoubleOrNull()?.let(move.accepts::accept) == true

    return TurnProgress(
        isDone = isDone,
        scene = move.after?.takeIf { isDone } ?: scene,
        line = if (isDone) move.line else move.miss,
        missed = last != null && !isDone,
    )
}

private fun GuideNumber.accept(typed: Double): Boolean = abs(typed - value) <= within || typed in also

internal fun GuideSet.reaches(position: Double): Boolean = position in right.from..right.to

private const val MAX_PRESSES = 40

/**
 * The turn's presses with one more. A learner who keeps missing past the most a turn keeps replaces the last miss: the first
 * presses are what's graded, and the last is where the turn stands.
 */
internal fun GuideTurn.addPress(
    work: TurnWork,
    id: String,
): List<String> {
    val isFull = work.presses.size >= MAX_PRESSES && read(work).missed
    return (if (isFull) work.presses.dropLast(1) else work.presses) + id
}

/** The presses that finish a turn from where the learner left it, for "Show me". */
internal fun GuideTurn.finishingPresses(work: TurnWork): List<String> =
    when (val move = move) {
        is GuideMove.GuidePickValue -> {
            listOfNotNull(
                move.value.options
                    .find { it.isCorrect }
                    ?.id,
            )
        }

        is GuideMove.GuideTapValue -> {
            val placed = read(work).placed
            move.value.places
                .filter { it.isCorrect && it.id !in placed }
                .take(move.value.need.toInt() - placed.size)
                .map { it.id }
        }

        is GuideMove.GuideBuildValue -> {
            move.value.order
                .drop(read(work).placed.size)
                .map { it.id }
        }

        is GuideMove.GuideSetValue -> {
            listOf(move.value.answer.asPress())
        }

        is GuideMove.GuideTypeValue -> {
            listOf(
                move.value.accepts.value
                    .asPress(),
            )
        }

        is GuideMove.GuideLookValue, is GuideMove.GuideWholeToolValue, is GuideMove.GuideMoveUnknownValue -> {
            emptyList()
        }
    }

/** As every client writes a pressed number: "5", never "5.0". */
internal fun Double.asPress(): String = if (this == floor(this) && abs(this) < EXACT_WHOLE) toLong().toString() else toString()

private const val EXACT_WHOLE = 1e15

/** Looking and moving a control to a goal in sight have no wrong answer. */
private val GuideTurn.isGraded: Boolean
    get() =
        when (move) {
            is GuideMove.GuideBuildValue, is GuideMove.GuidePickValue, is GuideMove.GuideTapValue, is GuideMove.GuideTypeValue -> true
            else -> false
        }

/** The fewest presses that finish a turn. */
private val GuideMove.pressesNeeded: Int
    get() =
        when (this) {
            is GuideMove.GuideBuildValue -> value.order.size
            is GuideMove.GuideTapValue -> value.need.toInt()
            else -> 1
        }

private fun GuideTurn.isRightAtOnce(work: TurnWork): Boolean = !work.shown && read(TurnWork(work.presses.take(move.pressesNeeded))).isDone

/** This many turns of the learner's own leave room for one slip. */
private const val TURNS_FOR_A_SLIP = 4

/**
 * Core's `gradeTurns`: right at the first press, turn by turn. A turn the app did is help, never a miss, and turns that don't
 * finish today's guide were played on an earlier one, so they aren't judged. The server records its own grade.
 */
fun LessonStep.gradeTurns(answer: LessonStepAnswerActivityAnswerTurns): StepResult? {
    val content = content as? StepContent.Activity ?: return null
    val guide = content.guide?.takeUnless { it.endsInGoal } ?: return null
    // The first time a turn is named is the one that counts.
    val played = answer.turns.asReversed().associate { it.id to TurnWork(it.presses, it.shown) }
    val graded = guide.turns.filter { it.isGraded }.map { it to (played[it.id] ?: TurnWork()) }
    val own = graded.filterNot { (_, work) -> work.shown }
    val explanation = content.frame.check.explanation

    if (own.isEmpty() || graded.any { (turn, work) -> !turn.read(work).isDone }) {
        return StepResult(isCorrect = false, checked = false, feedback = explanation)
    }

    val misses = own.count { (turn, work) -> !turn.isRightAtOnce(work) }
    return StepResult(
        isCorrect = misses <= if (own.size >= TURNS_FOR_A_SLIP) 1 else 0,
        feedback = explanation,
        score = (own.size - misses).toDouble() / own.size,
    )
}

private val ActivityCheck.explanation: String?
    get() =
        when (this) {
            is ActivityCheck.ActivityCheckExploreValue -> value.explanation
            is ActivityCheck.ActivityCheckInteractionValue -> value.explanation
            is ActivityCheck.ActivityCheckNumericValue -> value.explanation
            else -> null
        }
