package com.zoonk.android.feature.questions

import androidx.compose.animation.core.animate
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.PickKeyOptions
import com.zoonk.android.ui.components.isShortForText
import com.zoonk.android.ui.richtext.RichBlock
import com.zoonk.android.ui.richtext.parseRichBlocks
import com.zoonk.android.ui.theme.balanced
import kotlinx.coroutines.launch
import kotlin.math.abs

/** A checked statement: what the learner said and, when the server says it, whether it was true. */
data class TrueFalseCheck(
    val answer: Answer,
    val correct: Boolean?,
)

val statementOptions = listOf(Answer.TrueFalse(false), Answer.TrueFalse(true))
private val withBlank = listOf(statementOptions.first(), Answer.DontKnow, statementOptions.last())

/**
 * A statement to judge (main's `TrueFalseQuestion`): a card swiped toward the end for true or the
 * start for false, and its options in the exam's words in reading order, false first. Where a
 * wrong answer cancels a right one, [allowBlank] adds "Leave blank", which is never red. [picked]
 * is the screen's answer before it's checked, so across a spread the card on the screen's page
 * ([StepPart.Screen]) and the options on the turn's ([StepPart.Turn]) show the same pick.
 */
@Composable
fun TrueFalseQuestion(
    statement: String,
    words: TrueFalseWords,
    allowBlank: Boolean,
    check: TrueFalseCheck?,
    picked: Answer?,
    enabled: Boolean,
    onAnswer: (Answer?) -> Unit,
    modifier: Modifier = Modifier,
    part: StepPart = StepPart.Whole,
    blankDetail: String? = null,
) {
    val locked = !enabled || check != null
    // A table or code can scroll sideways, which a swipe would fight.
    val scrollsSideways = remember(statement) { parseRichBlocks(statement).any { it is RichBlock.Table || it is RichBlock.Code } }
    val sides = if (allowBlank) withBlank else statementOptions
    val shown = check?.answer ?: picked
    val compact = allowBlank && blankDetail != null && isShortForText()

    Column(modifier, verticalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 16.dp)) {
        if (part.showsScreen) {
            StatementCard(
                statement = statement,
                graded = check != null,
                compact = compact,
                canSwipe = !locked && !scrollsSideways,
                onSwipe = { isTrue -> onAnswer(Answer.TrueFalse(isTrue)) },
            )
        }

        if (part.showsTurn) {
            val choose = { side: Answer -> onAnswer(if (shown == side) null else side) }
            PickKeyOptions(count = sides.size, enabled = !locked, onPick = { choose(sides[it]) }) {
                AnswerOptionGroup {
                    sides.forEachIndexed { index, side ->
                        val result = sideResult(side, check)
                        AnswerOption(
                            marker = index + 1,
                            picked = shown == side,
                            result = result,
                            onClick = { choose(side) },
                            enabled = !locked,
                        ) {
                            Column {
                                Text(text = sideLabel(side, words))
                                if (side == Answer.DontKnow && blankDetail != null) {
                                    Text(
                                        blankDetail,
                                        style = MaterialTheme.typography.bodySmall.balanced(),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatementCard(
    statement: String,
    graded: Boolean,
    compact: Boolean,
    canSwipe: Boolean,
    onSwipe: (isTrue: Boolean) -> Unit,
) {
    var offset by remember { mutableFloatStateOf(0f) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val density = LocalDensity.current
    val threshold = with(density) { SWIPE_THRESHOLD.toPx() }
    val towardEnd = if (LocalLayoutDirection.current == LayoutDirection.Rtl) -1f else 1f
    val swipe by rememberUpdatedState(onSwipe)

    fun settle() {
        scope.launch { animate(offset, 0f) { value, _ -> offset = value } }
    }

    OutlinedCard(
        Modifier
            .fillMaxWidth()
            // Outside the layer, so the drag is measured where the finger is, not on the moving card.
            .pointerInput(canSwipe, threshold, towardEnd) {
                if (!canSwipe) return@pointerInput
                detectHorizontalDragGestures(
                    onDragEnd = {
                        if (abs(offset) >= threshold) swipe(offset * towardEnd > 0)
                        settle()
                    },
                    onDragCancel = ::settle,
                ) { change, delta ->
                    change.consume()
                    val crossed = abs(offset) >= threshold
                    offset += delta
                    if (!crossed && abs(offset) >= threshold) haptics.performHapticFeedback(HapticFeedbackType.GestureThresholdActivate)
                }
            }.graphicsLayer {
                translationX = offset
                rotationZ = offset / density.density * TILT_DEGREES_PER_DP
            },
    ) {
        val padding = Modifier.padding(horizontal = 20.dp, vertical = if (compact) 8.dp else 20.dp)
        QuestionTitle(text = statement, modifier = padding, graded = graded)
    }
}

@Composable
private fun sideLabel(
    side: Answer,
    words: TrueFalseWords,
): String = if (side is Answer.TrueFalse) trueFalseLabel(side.isTrue, words) else stringResource(R.string.questions_leave_blank)

/** "True" or "False", or "Right" or "Wrong" where the exam says it that way. */
@Composable
fun trueFalseLabel(
    isTrue: Boolean,
    words: TrueFalseWords,
): String =
    when (words) {
        TrueFalseWords.RightWrong -> stringResource(if (isTrue) R.string.questions_right else R.string.questions_wrong)
        TrueFalseWords.TrueFalse -> stringResource(if (isTrue) R.string.questions_true else R.string.questions_false)
    }

/** A saved answer in words: a statement's answer is saved as `true` or `false`; any other format keeps its words as saved. */
@Composable
fun savedAnswerText(
    answer: String,
    words: TrueFalseWords,
    format: String?,
): String =
    when {
        format != "trueFalse" -> answer
        answer == "true" -> trueFalseLabel(true, words)
        answer == "false" -> trueFalseLabel(false, words)
        else -> answer
    }

/** A blank is neither right nor wrong: it stays picked, never red. */
private fun sideResult(
    side: Answer,
    check: TrueFalseCheck?,
): AnswerResult? {
    val answer = side as? Answer.TrueFalse ?: return null
    return when {
        check == null -> null
        check.correct == answer.isTrue -> AnswerResult.Right
        check.answer == answer -> AnswerResult.Wrong
        else -> null
    }
}

private val SWIPE_THRESHOLD = 90.dp
private const val TILT_DEGREES_PER_DP = 0.06f
