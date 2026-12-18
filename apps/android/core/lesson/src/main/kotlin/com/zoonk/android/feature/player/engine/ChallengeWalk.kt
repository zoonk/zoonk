package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.Verdict
import com.zoonk.android.feature.player.model.ChallengeChoice
import com.zoonk.android.feature.player.model.ChallengeEnding
import com.zoonk.android.feature.player.model.ChallengeNode
import com.zoonk.android.feature.player.model.ChallengePanel
import com.zoonk.android.feature.player.model.ChallengeSlot
import com.zoonk.android.feature.player.model.ChallengeStepContent
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.PlayableLibraryStepChallengeContentNodesInnerChoicesInner.Quality

data class ChallengeMove(
    val node: ChallengeNode,
    val choice: ChallengeChoice,
)

/** Core's `walkChallenge`: the decisions a path of picks went through, and where it stands. */
sealed interface ChallengeWalk {
    data class Deciding(
        val node: ChallengeNode,
        val moves: List<ChallengeMove>,
    ) : ChallengeWalk

    data class Ended(
        val ending: ChallengeEnding,
        val moves: List<ChallengeMove>,
    ) : ChallengeWalk

    data object Invalid : ChallengeWalk
}

fun walkChallenge(
    content: ChallengeStepContent,
    choiceIds: List<String>,
): ChallengeWalk {
    var at = content.startNodeId
    val moves = mutableListOf<ChallengeMove>()

    for (choiceId in choiceIds) {
        val node = content.nodes.find { it.id == at } ?: return ChallengeWalk.Invalid
        val choice = node.choices.find { it.id == choiceId } ?: return ChallengeWalk.Invalid
        moves += ChallengeMove(node, choice)
        at = choice.next
    }

    content.nodes.find { it.id == at }?.let { return ChallengeWalk.Deciding(it, moves) }
    return content.endings.find { it.id == at }?.let { ChallengeWalk.Ended(it, moves) } ?: ChallengeWalk.Invalid
}

val ChallengeChoice.verdict: Verdict
    get() =
        when (quality) {
            Quality.STRONG -> Verdict.Correct
            Quality.FAIR -> Verdict.Almost
            Quality.WEAK -> Verdict.Incorrect
            Quality.UNKNOWN_DEFAULT_OPEN_API -> error("Unsupported choice quality")
        }

data class ChallengeProgress(
    val content: ChallengeStepContent,
    val reached: Int,
    val screen: Int,
    val moves: List<ChallengeMove>,
    val node: ChallengeNode?,
    val pick: ChallengeChoice?,
    val ending: ChallengeEnding?,
    val lastResult: Boolean,
) {
    val confirmed get() = moves.map { it.choice.id }
    val result get() = pick?.takeIf { screen > 0 && screen % 2 == 0 && ending == null }

    /** Decision 1 shows the starting figures, a later one what the pick before it revealed; the ending the last ones revealed. */
    val panels: List<ChallengePanel>
        get() =
            when {
                ending != null -> {
                    moves.mapNotNull { it.choice.timeJump?.panel }.takeLast(1).ifEmpty { content.panels }
                }

                node == null -> {
                    emptyList()
                }

                screen == 1 -> {
                    content.panels
                }

                else -> {
                    listOfNotNull(moves[screen / 2 - 1].choice.timeJump?.panel)
                }
            }

    fun segments(): List<TaskSegment> {
        fun remaining(id: String): Int {
            val next = content.nodes.find { it.id == id } ?: return 0
            return 1 + next.choices.maxOf { remaining(it.next) }
        }
        val done =
            moves.map {
                when (it.choice.verdict) {
                    Verdict.Correct -> TaskSegment.Right
                    Verdict.Almost -> TaskSegment.Almost
                    else -> TaskSegment.Wrong
                }
            }
        val left = remaining(moves.lastOrNull()?.choice?.next ?: content.startNodeId)
        return done + List(left) { if (it == 0 && reached % 2 == 1) TaskSegment.Current else TaskSegment.Ahead }
    }
}

val LessonPlayerState.challengeProgress: ChallengeProgress?
    get() {
        val step = currentStep ?: return null
        val content = (step.content as? StepContent.Challenge)?.content ?: return null
        val picks = (answers[step.id] as? LessonAnswer.Challenge)?.choiceIds.orEmpty()
        val reached = revealed[step.id] ?: 0
        val walk = walkChallenge(content, picks.take(reached / 2))
        val moves =
            when (walk) {
                is ChallengeWalk.Deciding -> walk.moves
                is ChallengeWalk.Ended -> walk.moves
                ChallengeWalk.Invalid -> emptyList()
            }
        val screen = if (walk == ChallengeWalk.Invalid) 0 else reached - challengeBack
        val ending = (walk as? ChallengeWalk.Ended)?.ending?.takeIf { screen % 2 == 1 && screen / 2 == moves.size }
        val index = (screen - 1) / 2
        val node = if (screen % 2 == 1) moves.getOrNull(index)?.node ?: (walk as? ChallengeWalk.Deciding)?.node else null
        val pick = moves.getOrNull(index)?.choice ?: node?.choices?.find { it.id == picks.getOrNull(index) }
        return ChallengeProgress(
            content,
            reached,
            screen,
            moves,
            node,
            pick,
            ending,
            walk is ChallengeWalk.Ended && screen == reached && ending == null,
        )
    }

/** The answer after picking [choiceId] (or clearing the pick) at the decision in view. */
fun pickChallengeChoice(
    choiceId: String?,
    confirmed: List<String>,
): LessonAnswer? {
    val choiceIds = if (choiceId == null) confirmed else confirmed + choiceId
    return if (choiceIds.isEmpty()) null else LessonAnswer.Challenge(choiceIds)
}

private val CHALLENGE_NAME = Regex("\\{\\{([\\w-]+)\\}\\}")

/** Core's `getChallengeNames`: each colleague takes the team's next name in order; an AI or a missing team keeps its role. */
fun challengeNames(
    slots: List<ChallengeSlot>,
    team: List<String>?,
): Map<String, String> {
    val people = slots.filterNot { it.ai }
    return slots.associate { slot ->
        val name = if (slot.ai) null else team?.getOrNull(people.indexOf(slot))
        slot.id to (name ?: slot.role)
    }
}

/** Core's `fillChallengeNames`: `{{slot}}` becomes that colleague's name. */
fun fillChallengeNames(
    text: String,
    names: Map<String, String>,
): String = CHALLENGE_NAME.replace(text) { match -> names[match.groupValues[1]] ?: match.value }
