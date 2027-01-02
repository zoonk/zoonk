package com.zoonk.android.feature.player.language

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.WordBankScene
import com.zoonk.android.ui.components.missDip
import com.zoonk.android.ui.richtext.inLanguage

private const val BLANK = "[BLANK]"

/** A word with the space after it, so a space is never a stop of its own, and any mark French writes apart from it. */
private val WORD = Regex("""\S+(?: +[:;?!»]+(?=\s|$))*\s*""")

/** The closing punctuation right after a blank, which never starts a line without it. */
private val MARK_AFTER_BLANK = Regex("""^ *[\p{Pe}\p{Pf}.,:;?!…،؛؟۔]+(?=\s|$)""")

private val WORD_SPACE = 6.dp

/** Main's `FillBlankStep`: words from the bank fill the sentence's blanks in order; a tap empties one. */
@Composable
internal fun FillBlankView(
    content: FillBlankContent,
    options: List<WordBankOption>,
    answer: LessonAnswer?,
    result: StepResult?,
    locked: Boolean,
    language: String,
    onAnswer: (LessonAnswer?) -> Unit,
    question: @Composable () -> Unit,
) {
    val blankCount = content.answers.size
    var blanks by rememberSaveable(stateSaver = remember(options) { placedWordsSaver(options) }) {
        mutableStateOf<List<PlacedWord?>>(
            (answer as? LessonAnswer.FillBlank)?.let {
                restoreWords(options, it.userAnswers)
            } ?: List(blankCount) { null },
        )
    }
    val checked = result != null
    val editable = !locked
    val focus = rememberWordBankFocus(answer)
    val romanization =
        remember(content) {
            val first = content.answers.firstOrNull().orEmpty()
            val sentence = content.template.replaceFirst(BLANK, first)
            templateRomanization(content.romanizations?.get(first), content.romanizations?.get(sentence))
        }
    val segments = remember(content.template) { content.template.split(BLANK) }
    val style = inLanguage(MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.SemiBold), language)

    // After the app was closed in the background, the saved blanks come back but the player's answer doesn't.
    LaunchedEffect(Unit) {
        if (answer == null && !checked && blanks.isNotEmpty() && blanks.none { it == null }) {
            onAnswer(LessonAnswer.FillBlank(blanks.mapNotNull { it?.word }))
        }
    }

    WordBankScene(
        checked = checked && locked,
        question = {
            question()

            TargetDirection(language) {
                // Words read as one stop with the empty blanks in it; a filled blank is its own stop.
                FlowRow(
                    Modifier.revealAnswer(checked).semantics(mergeDescendants = true) {},
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    itemVerticalAlignment = Alignment.Bottom,
                ) {
                    val marks = segments.map { MARK_AFTER_BLANK.find(it)?.value.orEmpty() }

                    segments.forEachIndexed { index, whole ->
                        val segment = if (index > 0) whole.removePrefix(marks[index]) else whole
                        if (segment.startsWith(' ') && index > 0) Spacer(Modifier.width(WORD_SPACE))
                        WORD.findAll(segment).forEach { word ->
                            // The blank's word sits 4dp up on its line, so plain words sit there too.
                            Text(word.value, style = style, modifier = Modifier.padding(bottom = 4.dp))
                        }
                        if (index < segments.lastIndex) {
                            val placed = blanks.getOrNull(index)
                            val mark = marks[index + 1]
                            Row(verticalAlignment = Alignment.Bottom) {
                                BlankSlot(
                                    index = index,
                                    word = placed?.option(options)?.tileWord ?: placed?.word,
                                    correct =
                                        if (checked) {
                                            placed?.word?.equals(content.answers.getOrNull(index), ignoreCase = true)
                                        } else {
                                            null
                                        },
                                    enabled = editable,
                                    style = style,
                                    modifier = with(focus) { Modifier.word(index) },
                                    onRemove = {
                                        val next = blanks.toMutableList().also { it[index] = null }
                                        focus.removed(
                                            nearest(next.map { it != null }, index),
                                            usedTiles(options, blanks),
                                            usedTiles(options, next),
                                        )
                                        blanks = next
                                        if (answer != null) onAnswer(null)
                                    },
                                )
                                if (mark.startsWith(' ')) Spacer(Modifier.width(WORD_SPACE))
                                if (mark.isNotEmpty()) Text(mark.trimStart(), style = style, modifier = Modifier.padding(bottom = 4.dp))
                            }
                        }
                    }
                }
            }

            Romanization(romanization)
        },
        bank = {
            WordBank(
                words = options,
                used = usedTiles(options, blanks),
                enabled = editable,
                language = language,
                focus = focus,
                onPlace = { tile ->
                    val empty = blanks.indexOf(null)
                    if (empty == -1) return@WordBank
                    val option = options[tile]
                    val next = blanks.toMutableList().also { it[empty] = PlacedWord(option.word, tile) }
                    focus.placed(tile, usedTiles(options, next), complete = next.none { it == null })
                    blanks = next
                    if (next.none { it == null }) onAnswer(LessonAnswer.FillBlank(next.mapNotNull { it?.word }))
                },
            )
        },
    )
}

@Composable
private fun BlankSlot(
    index: Int,
    word: String?,
    correct: Boolean?,
    enabled: Boolean,
    style: androidx.compose.ui.text.TextStyle,
    onRemove: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val line =
        when (correct) {
            true -> colors.tertiary
            false -> colors.error
            null -> if (word == null) colors.outlineVariant else colors.onSurfaceVariant
        }
    val position = index + 1
    val description =
        when {
            word == null -> {
                stringResource(R.string.player_language_blank, position)
            }

            correct == null -> {
                stringResource(R.string.player_language_blank_filled, position, word)
            }

            else -> {
                stringResource(
                    R.string.player_language_blank_checked,
                    position,
                    word,
                    stringResource(if (correct) R.string.player_language_correct else R.string.player_language_incorrect),
                )
            }
        }

    val dip = missDip(correct == false)

    Box(
        modifier
            .graphicsLayer {
                scaleX = dip()
                scaleY = dip()
            }.widthIn(min = 64.dp)
            .heightIn(min = 48.dp)
            .then(
                if (word != null && enabled) {
                    Modifier.clickable(
                        role = Role.Button,
                        onClickLabel = stringResource(R.string.player_language_remove),
                        onClick = onRemove,
                    )
                } else {
                    Modifier
                },
            ).semantics { contentDescription = description }
            .drawBehind {
                val stroke = 2.dp.toPx()
                drawLine(line, Offset(0f, size.height - stroke / 2), Offset(size.width, size.height - stroke / 2), stroke)
            }.padding(horizontal = 4.dp),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Text(word.orEmpty(), style = style, modifier = Modifier.padding(bottom = 4.dp))
    }
}
