package com.zoonk.android.feature.activities.sorting

import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.activities.links
import com.zoonk.android.feature.activities.linksAnswer
import com.zoonk.android.feature.activities.seededShuffle
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.questions.MAX_MATCH_MISSES
import com.zoonk.android.feature.questions.MatchSide
import com.zoonk.android.feature.questions.MatchTry
import com.zoonk.android.feature.questions.MatchWork
import com.zoonk.api.models.PlayableLibraryStepActivityContentMatchPairsFields

internal data class MatchCard(
    val id: String,
    val text: String,
    val why: String?,
)

private fun sideCards(
    fields: PlayableLibraryStepActivityContentMatchPairsFields,
    side: MatchSide,
): List<MatchCard> = fields.pairs.map { MatchCard(it.id, if (side == MatchSide.Left) it.left else it.right, it.why) }

/** Main's `arrangeMatchColumns`: both columns shuffled the same way on every load, no pair side by side. */
internal fun arrangeMatchColumns(fields: PlayableLibraryStepActivityContentMatchPairsFields): Pair<List<MatchCard>, List<MatchCard>> {
    val seed = fields.pairs.joinToString(" ") { it.id }
    val left = seededShuffle(sideCards(fields, MatchSide.Left), "left $seed")
    val rightCards = sideCards(fields, MatchSide.Right)
    val right =
        (0 until MAX_ATTEMPTS)
            .asSequence()
            .map { seededShuffle(rightCards, "right $it $seed") }
            .firstOrNull { candidate -> left.indices.none { candidate[it].id == left[it].id } }
            ?: left.drop(1).plus(left.take(1)).map { card -> rightCards.first { it.id == card.id } }
    return left to right
}

/** Each left card's place with its partner's place on the right, in the left order. */
internal fun solvedRows(
    left: List<MatchCard>,
    right: List<MatchCard>,
): List<Pair<Int, Int>> = left.mapIndexed { index, card -> index to right.indexOfFirst { it.id == card.id } }

/** An older assignment remembers only the first try on each card. */
internal fun workFromAnswer(
    left: List<MatchCard>,
    right: List<MatchCard>,
    answer: ActivityAnswer?,
): MatchWork {
    val attempts =
        answer.links
            ?: answer.assignmentPairs?.let { pairs -> left.mapNotNull { card -> pairs[card.id]?.let { card.id to it } } }
            ?: return MatchWork()
    return MatchWork(
        pairs = solvedRows(left, right).toMap(),
        misses =
            attempts.mapNotNull { (from, to) ->
                if (from == to) return@mapNotNull null
                val l = left.indexOfFirst { it.id == from }
                val r = right.indexOfFirst { it.id == to }
                if (l < 0 || r < 0) null else MatchTry(l, r)
            },
    )
}

internal fun matchAnswer(
    left: List<MatchCard>,
    right: List<MatchCard>,
    work: MatchWork,
): ActivityAnswer? {
    if (!work.isComplete(left.size)) return null
    val solution = left.map { it.id to it.id }
    if (work.misses.isEmpty()) return assignmentAnswer(solution.toMap())
    val misses = work.misses.take(MAX_MATCH_MISSES).map { left[it.left].id to right[it.right].id }
    return linksAnswer(misses + solution)
}

private const val MAX_ATTEMPTS = 32
