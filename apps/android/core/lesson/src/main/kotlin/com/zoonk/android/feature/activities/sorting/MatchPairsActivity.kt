package com.zoonk.android.feature.activities.sorting

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PracticeProgress
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ReportWork
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.restoredWork
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.steps.FocusPrimaryOnceChecked
import com.zoonk.android.feature.questions.Announcement
import com.zoonk.android.feature.questions.LetGoOnBack
import com.zoonk.android.feature.questions.MatchBoard
import com.zoonk.android.feature.questions.MatchEntry
import com.zoonk.android.feature.questions.MatchMisses
import com.zoonk.android.feature.questions.MatchNumberKeys
import com.zoonk.android.feature.questions.MatchSide
import com.zoonk.android.feature.questions.MatchSpot
import com.zoonk.android.feature.questions.MatchTry
import com.zoonk.android.feature.questions.MatchWork
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.feature.questions.rememberMatchBoardState
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentMatchPairsValue as MatchPairsContent

val matchPairsRenderer =
    ActivityRenderer(
        practice = PracticeTool(saysMiss = true),
        canvas = { MatchPairsActivity(it) },
        explain = ActivityExplain({ !it.isCorrect }) { MatchPairsMisses(it.content as MatchPairsContent, it.answer) },
    )

/**
 * Main's `MatchPairsActivity`: the shared match board, each pair checked as it's made. A miss says why in
 * the bar until the next tap (TalkBack hears every miss), and the last pair sends the answer by itself
 * ([ActivityProps.onComplete]). Number keys pick cards.
 */
@Composable
private fun MatchPairsActivity(props: ActivityProps) {
    val fields = (props.content as MatchPairsContent).value.fields
    val (left, right) = remember(fields) { arrangeMatchColumns(fields) }
    val saved = restoredWork<BoardDraft?>("board") { null }
    val board =
        rememberMatchBoardState(
            count = left.size,
            goesWith = { l, r -> left[l].id == right[r].id },
            name = { spot -> (if (spot.side == MatchSide.Left) left else right)[spot.index].text },
            fields,
            why = { miss, _ -> right[miss.right].why ?: left[miss.left].why },
            initial = {
                if (props.isChecked || saved == null || saved.pairs.size != left.size) {
                    workFromAnswer(left, right, props.answer)
                } else {
                    MatchWork(
                        pairs =
                            saved.pairs
                                .mapIndexedNotNull { l, r ->
                                    if (r in right.indices &&
                                        left[l].id == right[r].id
                                    ) {
                                        l to r
                                    } else {
                                        null
                                    }
                                }.toMap(),
                        misses = saved.misses.filter { it.left in left.indices && it.right in right.indices },
                    )
                }
            },
        )
    val work = board.work
    ReportWork("board", BoardDraft(left.indices.map { work.pairs[it] ?: -1 }, work.misses))
    PracticeProgress(work.pairs.size, work.missed != null)
    val ended = board.isComplete || props.isChecked
    val solved = if (ended) solvedRows(left, right) else null

    var sent by remember { mutableStateOf(false) }
    FocusPrimaryOnceChecked(sent, props.isChecked)

    fun tap(spot: MatchSpot) {
        if (props.isLocked) return
        val next = board.tap(spot)
        // A pair tried on the way to the right one is no mistake.
        val answer = matchAnswer(left, right, if (props.isHandsOn) next.copy(misses = emptyList()) else next)
        sent = answer != null
        if (answer == null) props.onAnswerChange(null) else props.onComplete(answer)
    }

    fun canTap(spot: MatchSpot) = !ended && !props.isLocked && work.partnerOf(spot) == null

    MatchNumberKeys(props.takeNumberKeys, left.size) { spot -> canTap(spot).also { if (it) tap(spot) } }
    board.LetGoOnBack(enabled = !ended && !props.isLocked)

    val card: @Composable (MatchSide, Int, Modifier) -> Unit = { side, index, modifier ->
        val spot = MatchSpot(side, index)
        val cards = if (side == MatchSide.Left) left else right
        val partner = work.partnerOf(spot) ?: spot.partnerInRows(solved)
        val state = work.stateOf(spot, held = false, ended = ended)
        MatchEntry(
            state = state,
            onClick = { tap(spot) }.takeIf { canTap(spot) },
            modifier = modifier,
            place = spot.place(left.size),
            pair = work.pairNumber(spot),
            label = board.label(spot, partner),
            cue = work.cue,
        ) { RichText(cards[index].text) }
    }

    Box {
        ActivityCanvas(gap = 16.dp) {
            val label = stringResource(R.string.activities_sorting_cards_to_match)
            val group = Modifier.semantics { contentDescription = label }
            MatchBoard(left.indices.toList(), right.indices.toList(), group, solved, card)
        }
        board.Announcement()
        if (LocalShowsHand.current && work.picked == null) {
            ToolHand(Modifier.align(HAND_PLACE).offset(y = HAND_TOP), HAND_WAY, isChoice = true)
        }
    }
    board.lastMiss?.takeUnless { ended }?.let { miss ->
        val why = right[miss.right].why ?: left[miss.left].why ?: props.lastHint
        BarResult(ToolResult(line = why?.let(::AnnotatedString)))
    }
}

private val HAND_PLACE = BiasAlignment(horizontalBias = -0.5f, verticalBias = -1f)
private val HAND_TOP = 48.dp

/** One card on the left, then one on the right. */
private val HAND_WAY = DpOffset(0.dp, 0.dp) to DpOffset(170.dp, 60.dp)

/** The pairs a match activity's answer first got wrong, said under its verdict. */
@Composable
private fun MatchPairsMisses(
    content: MatchPairsContent,
    answer: ActivityAnswer?,
) {
    val (left, right) = remember(content) { arrangeMatchColumns(content.value.fields) }
    MatchMisses(workFromAnswer(left, right, answer).misses) { side, index ->
        itemLine((if (side == MatchSide.Left) left else right)[index].text)
    }
}

@kotlinx.serialization.Serializable
private data class BoardDraft(
    val pairs: List<Int>,
    val misses: List<MatchTry> = emptyList(),
)
