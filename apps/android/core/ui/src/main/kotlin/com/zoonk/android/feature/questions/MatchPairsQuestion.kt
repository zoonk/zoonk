package com.zoonk.android.feature.questions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LocalOptionKeys
import com.zoonk.android.ui.components.LocalPickKeys
import com.zoonk.android.ui.components.LocalRevealPage
import com.zoonk.android.ui.components.revealWhenShown

/**
 * Main's `MatchPairsQuestion`: tap an entry on either side (or press its number key), then its partner on the other. A learning match comes
 * with its [key] and checks each pair as it's made: a right pair locks, a miss shows briefly and counts, and the last
 * pair sends the answer with its misses through [onSubmit], so there's nothing to press. Without a key (placement and
 * level tests) pairs are held until Check: [onAnswer] gets them once every entry has one, null before, and a paired
 * entry tapped again undoes its pair. A learning board that ended (every pair made, or [check]ed) shows each entry
 * beside its partner.
 */
@Composable
fun MatchPairsQuestion(
    left: List<String>,
    right: List<String>,
    key: List<Int>?,
    wordBoard: Boolean,
    check: AnswerCheck?,
    enabled: Boolean,
    onAnswer: (Answer?) -> Unit,
    onSubmit: (Answer) -> Unit,
    modifier: Modifier = Modifier,
) {
    val spoken = left.map { spokenItemLine(it) } to right.map { spokenItemLine(it) }

    fun correction(
        miss: MatchTry,
        side: MatchSide?,
        from: List<String>,
        to: List<String>,
    ): String? {
        val index = if (side == MatchSide.Right) key?.indexOf(miss.right) ?: return null else miss.left
        return key?.getOrNull(index)?.let(to::getOrNull)?.let { partner -> "${from[index]} → $partner" }
    }

    val board =
        rememberMatchBoardState(
            count = left.size,
            goesWith = key?.let { { l: Int, r: Int -> it.getOrNull(l) == r } },
            name = { spot -> spot.text(spoken.first, spoken.second) },
            left,
            right,
            key,
            why = { miss, side -> correction(miss, side, spoken.first, spoken.second) },
        )
    val work = board.work
    val ended = check != null || (key != null && board.isComplete)

    val page = LocalRevealPage.current
    val checkedPairs = key != null && check != null
    LaunchedEffect(checkedPairs) {
        if (checkedPairs) page?.scroll?.scrollTo(0)
    }

    fun tap(spot: MatchSpot) {
        val next = board.tap(spot)
        val answer = if (next.isComplete(left.size)) next.answer(left.size, checked = key != null) else null
        onAnswer(answer)
        if (key != null && answer != null) onSubmit(answer)
    }

    fun canTap(spot: MatchSpot) = enabled && !ended && (key == null || work.partnerOf(spot) == null)

    val keys = LocalPickKeys.current
    keys?.let { MatchNumberKeys(it::take, left.size) { spot -> canTap(spot).also { if (it) tap(spot) } } }
    board.LetGoOnBack(enabled = enabled && !ended)

    val card: @Composable (MatchSide, Int, Modifier) -> Unit = { side, index, cardModifier ->
        val spot = MatchSpot(side, index)
        val made = work.partnerOf(spot)
        val partner = made ?: key?.takeIf { ended }?.let { spot.partnerIn(it) }
        val state = work.stateOf(spot, held = key == null, ended = ended)
        val misses = (check?.answer as? Answer.Matches)?.misses ?: work.misses
        val miss =
            if (wordBoard && ended && side == MatchSide.Right) {
                misses.firstOrNull { key?.getOrNull(it.left) == index }
            } else {
                null
            }
        val matched = board.label(spot, partner)
        val label =
            if (miss != null && matched != null) {
                val lead = stringResource(R.string.questions_match_first_tries)
                "$matched. $lead ${spoken.first[miss.left]} → ${spoken.second[miss.right]}"
            } else {
                matched
            }
        MatchEntry(
            state = state,
            onClick = { tap(spot) }.takeIf { canTap(spot) },
            modifier = cardModifier,
            place = spot.place(left.size),
            pair = work.pairNumber(spot),
            label = label,
            cue = work.cue,
        ) {
            Column {
                ItemLine(spot.text(left, right))
                if (miss != null) {
                    Text(
                        right[miss.right],
                        color = MaterialTheme.colorScheme.error,
                        textDecoration = TextDecoration.LineThrough,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }
    }

    Box(modifier) {
        // Where the frame sends number keys, the cards show the ones that pick them.
        CompositionLocalProvider(LocalOptionKeys provides (keys != null)) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                MatchBoard(
                    left.indices.toList(),
                    right.indices.toList(),
                    solved = key?.takeIf { ended }?.let { left.indices.map { l -> l to it[l] } },
                    card = card,
                )
                board.lastMiss?.takeUnless { ended }?.let { correction(it, work.picked?.side, left, right) }?.let {
                    ItemLine(it, Modifier.revealWhenShown(work.cue), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
        board.Announcement()
    }
}

private fun MatchSpot.text(
    left: List<String>,
    right: List<String>,
): String = if (side == MatchSide.Left) left[index] else right[index]

/** This entry's partner by the [key]: the right place for a left entry, the left place for a right one. */
private fun MatchSpot.partnerIn(key: List<Int>): Int? =
    when (side) {
        MatchSide.Left -> key.getOrNull(index)
        MatchSide.Right -> key.indexOf(index).takeIf { it >= 0 }
    }
