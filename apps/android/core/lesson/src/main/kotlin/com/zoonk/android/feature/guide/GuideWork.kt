package com.zoonk.android.feature.guide

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.laterScenes
import com.zoonk.api.models.GuideBlock
import com.zoonk.api.models.GuideMove
import com.zoonk.api.models.GuideTurn
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.LessonStepAnswerActivityAnswerTurns
import com.zoonk.api.models.PlayedTurn
import com.zoonk.api.models.PracticeGuide
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/** An unfinished practice's turns, kept as every client keeps them, so a lesson started on the web goes on here. */
@Immutable
@Serializable
data class GuideWork(
    /** The furthest turn reached. */
    val at: Int = 0,
    val presses: Map<String, List<String>> = emptyMap(),
    val shown: List<String> = emptyList(),
    /** What a field holds before it's sent, and where a control stands before it rests. */
    val typing: Map<String, String> = emptyMap(),
) {
    fun of(turn: GuideTurn) = TurnWork(presses[turn.id].orEmpty(), turn.id in shown)

    fun encode(): String = format.encodeToString(serializer(), this)

    fun toAnswer(guide: PracticeGuide): ActivityAnswer =
        LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerTurnsValue(
            LessonStepAnswerActivityAnswerTurns(
                LessonStepAnswerActivityAnswerTurns.Kind.TURNS,
                guide.turns.filter { it.id in presses }.map { PlayedTurn(it.id, presses.getValue(it.id), it.id in shown) },
            ),
        )

    companion object {
        /** Where a practice's draft keeps the turns. */
        const val KEY = "guide"

        /** The web and the iPhone refuse work without every field. */
        private val format =
            Json {
                encodeDefaults = true
                ignoreUnknownKeys = true
            }

        /**
         * A draft's turns, open on the first one it doesn't finish: the lesson can be rewritten while the learner is away, and a
         * turn left behind can't be answered.
         */
        fun decode(
            saved: String?,
            guide: PracticeGuide,
        ): GuideWork {
            val work =
                try {
                    saved?.let { format.decodeFromString(serializer(), it) }?.takeIf { it.at >= 0 }
                } catch (_: SerializationException) {
                    null
                } ?: return GuideWork()
            val open = guide.turns.take(work.at).indexOfFirst { !it.read(work.of(it)).isDone }
            return work.copy(at = if (open == -1) minOf(work.at, guide.turns.lastIndex) else open)
        }

        /** A finished practice opened again, from the answer it sent. */
        fun played(
            answer: LessonStepAnswerActivityAnswerTurns,
            guide: PracticeGuide,
        ) = GuideWork(
            at = guide.turns.lastIndex,
            presses = answer.turns.associate { it.id to it.presses },
            shown = answer.turns.filter { it.shown }.map { it.id },
        )
    }
}

/** What the learner did on a practice played through its guide; null for any other answer. */
val ActivityAnswer?.playedTurns: LessonStepAnswerActivityAnswerTurns?
    get() = (this as? LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerTurnsValue)?.value

/** The whole tool, with a goal its own check grades: the lesson's exercise screen plays it. */
internal val GuideTurn.isGoal: Boolean get() = (move as? GuideMove.GuideWholeToolValue)?.value?.hasGoal == true

/** The tool's own answer closes the practice then, instead of its turns. */
internal val PracticeGuide.endsInGoal: Boolean get() = turns.any { it.isGoal }

/** The turn in view, with what the learner did on it. Every press gives the practice's new work. */
@Immutable
data class GuidedTurn(
    val guide: PracticeGuide,
    val work: GuideWork,
    val index: Int,
    /** The practice is finished: its turns only show what was done. */
    val isReviewing: Boolean,
) {
    val turn: GuideTurn = guide.turns[index]
    val done: TurnWork = work.of(turn)
    val progress: TurnProgress = turn.read(done)

    /** Every scene a press can lead to, whose room the drawing holds. */
    val later: List<List<GuideBlock>> = turn.laterScenes
    val isPast: Boolean = isReviewing || index < work.at
    val isLast: Boolean = index == guide.turns.lastIndex
    val typing: String = work.typing[turn.id].orEmpty()

    /** The turn still waits for the learner. */
    val isLive: Boolean = !isPast && !progress.isDone

    fun press(id: String): GuideWork? = if (isLive) work.copy(presses = work.presses + (turn.id to turn.addPress(done, id))) else null

    fun showMe(): GuideWork? =
        if (isLive) {
            work.copy(
                presses = work.presses + (turn.id to done.presses + turn.finishingPresses(done)),
                shown = work.shown + turn.id,
            )
        } else {
            null
        }

    fun type(text: String): GuideWork? = if (isLive) work.copy(typing = work.typing + (turn.id to text)) else null
}
