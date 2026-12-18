package com.zoonk.android.feature.player.language

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInParent
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.zIndex
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.WordBankScene
import com.zoonk.android.ui.components.AnswerDiffKind
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.TooltipBox
import com.zoonk.android.ui.components.diffWords
import com.zoonk.android.ui.theme.balanced
import kotlinx.coroutines.launch

internal enum class ArrangeKind { Reading, Listening, Reply }

/**
 * Build the sentence from the word bank (main's `ArrangeWordsInteraction`): a tap places a word and
 * plays it, a tap on a placed word takes it back, and a long press drags it to another place. A reply
 * lays its placed words and the bank out in its own [scene], inside the learner's bubble.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ArrangeWordsView(
    correctWords: List<String>,
    kind: ArrangeKind,
    bank: List<WordBankOption>,
    answer: LessonAnswer?,
    result: StepResult?,
    locked: Boolean,
    language: String,
    speech: SpeechPlayer?,
    onAnswer: (LessonAnswer?) -> Unit,
    onRestore: (LessonAnswer) -> Unit,
    prompt: @Composable () -> Unit,
    scene: (@Composable (answer: @Composable () -> Unit, bank: @Composable () -> Unit) -> Unit)? = null,
) {
    var slots by rememberSaveable(
        stateSaver =
            remember(bank) {
                placedWordsSaver(bank)
            },
    ) { mutableStateOf<List<PlacedWord?>>(initialPlacement(bank, answer)) }
    val placed = if (locked && answer == null) emptyList() else slots.filterNotNull()
    val sounds = speech?.let { rememberSpokenAudio(it, language) }
    val checked = result != null
    val editable = !locked
    val focus = rememberWordBankFocus(answer)

    fun update(next: List<PlacedWord>) {
        slots = next
        val words = next.map(PlacedWord::word)
        when {
            words.isNotEmpty() -> onAnswer(kind.answer(words))
            answer != null -> onAnswer(null)
        }
    }

    // After the app was closed in the background, the saved words come back but the player's answer doesn't.
    LaunchedEffect(Unit) {
        if (answer == null && !checked && placed.isNotEmpty()) {
            onRestore(kind.answer(placed.map(PlacedWord::word)))
        }
    }

    val answerArea = @Composable {
        AnswerArea(
            bank = bank,
            placed = placed,
            marks =
                remember(result, placed, correctWords) {
                    result?.let { tileMarks(it, placed.map(PlacedWord::word), correctWords) }
                },
            editable = editable,
            language = language,
            focus = focus,
            onRemove = { index ->
                val next = placed.filterIndexed { i, _ -> i != index }
                focus.removed(index.coerceAtMost(next.lastIndex).takeIf { it >= 0 }, usedTiles(bank, placed), usedTiles(bank, next))
                update(next)
            },
            onMove = { from, to -> update(placed.toMutableList().apply { add(to, removeAt(from)) }) },
            inBubble = scene != null,
        )
    }
    val wordBank = @Composable {
        WordBank(
            words = bank,
            used = usedTiles(bank, placed),
            enabled = editable,
            language = language,
            focus = focus,
            onPlace = { index ->
                val option = bank[index]
                option.audioUrl?.let { sounds?.speak(listOf(SpokenText(null, recording = it))) }
                val next = placed + PlacedWord(option.word, index)
                focus.placed(index, usedTiles(bank, next), complete = next.size == correctWords.size)
                update(next)
            },
        )
    }

    if (scene != null) {
        scene(answerArea, wordBank)
    } else {
        WordBankScene(
            checked = checked && locked,
            question = {
                prompt()
                answerArea()
            },
            bank = wordBank,
        )
    }
}

private fun ArrangeKind.answer(words: List<String>): LessonAnswer =
    when (this) {
        ArrangeKind.Reading -> LessonAnswer.Reading(words)
        ArrangeKind.Listening -> LessonAnswer.Listening(words)
        ArrangeKind.Reply -> LessonAnswer.Reply(words)
    }

internal fun tileMarks(
    result: StepResult,
    placed: List<String>,
    correctWords: List<String>,
): List<AnswerResult> {
    if (result.isCorrect) return List(placed.size) { AnswerResult.Right }
    return diffWords(placed, correctWords, ::arrangeWordKey).mapNotNull { (kind, _) ->
        when (kind) {
            AnswerDiffKind.Same -> AnswerResult.Right
            AnswerDiffKind.Wrong -> AnswerResult.Wrong
            AnswerDiffKind.Right -> null
        }
    }
}

private fun initialPlacement(
    bank: List<WordBankOption>,
    answer: LessonAnswer?,
): List<PlacedWord> {
    val words =
        when (answer) {
            is LessonAnswer.Reading -> answer.arrangedWords
            is LessonAnswer.Listening -> answer.arrangedWords
            is LessonAnswer.Reply -> answer.arrangedWords
            else -> emptyList()
        }
    return restoreWords(bank, words)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AnswerArea(
    bank: List<WordBankOption>,
    placed: List<PlacedWord>,
    marks: List<AnswerResult>?,
    editable: Boolean,
    language: String,
    focus: WordBankFocus,
    onRemove: (Int) -> Unit,
    onMove: (Int, Int) -> Unit,
    inBubble: Boolean,
) {
    if (!editable && placed.isEmpty()) return
    val answerLabel = stringResource(R.string.player_language_your_answer)
    val bounds = remember { mutableStateMapOf<Int, Rect>() }
    var dragging by remember { mutableStateOf<Int?>(null) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    val haptics = LocalHapticFeedback.current
    val earlier = stringResource(R.string.player_language_move_earlier)
    val later = stringResource(R.string.player_language_move_later)
    val remove = stringResource(R.string.player_language_remove)
    val correct = stringResource(R.string.player_language_correct)
    val incorrect = stringResource(R.string.player_language_incorrect)

    fun drop(rtl: Boolean) {
        val from = dragging ?: return
        val point = bounds[from]?.center?.plus(offset)
        dragging = null
        offset = Offset.Zero
        val to = point?.let { dropIndex(it, bounds.filterKeys { key -> key <= placed.lastIndex }, rtl) } ?: return
        if (to != from) onMove(from, to)
    }

    // In a reply's bubble the cue names the answer and the bubble draws its edge.
    Column(Modifier.revealAnswer(marks != null)) {
        TargetDirection(language) {
            val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
            FlowRow(
                Modifier
                    .fillMaxWidth()
                    .then(if (inBubble) Modifier else Modifier.heightIn(min = 64.dp).padding(bottom = 12.dp))
                    .semantics { if (!inBubble) contentDescription = answerLabel },
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (placed.isEmpty() && !inBubble) {
                    Text(
                        stringResource(R.string.player_language_pick_words),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                placed.forEachIndexed { index, word ->
                    val option = word.option(bank)
                    val label = option?.tileWord ?: word.word
                    val result = marks?.getOrNull(index)
                    val verdict = if (result == AnswerResult.Right) correct else incorrect
                    val description =
                        if (result == null) {
                            stringResource(R.string.player_language_position, index + 1, label)
                        } else {
                            stringResource(R.string.player_language_checked_word, label, verdict)
                        }
                    val moves =
                        listOfNotNull(
                            CustomAccessibilityAction(earlier) { true.also { onMove(index, index - 1) } }.takeIf { index > 0 },
                            CustomAccessibilityAction(later) { true.also { onMove(index, index + 1) } }.takeIf { index < placed.lastIndex },
                        )
                    WordChip(
                        word = label,
                        romanization = option?.romanization,
                        language = language,
                        result = result,
                        enabled = editable,
                        clickLabel = remove,
                        onClick = { onRemove(index) },
                        modifier =
                            with(focus) { Modifier.word(index) }
                                .onGloballyPositioned { bounds[index] = it.boundsInParent() }
                                .zIndex(if (dragging == index) 1f else 0f)
                                .graphicsLayer {
                                    if (dragging == index) {
                                        translationX = offset.x
                                        translationY = offset.y
                                    }
                                }.semantics {
                                    contentDescription = description
                                    if (editable) customActions = moves
                                }.then(
                                    if (editable) {
                                        Modifier
                                            .longPressIsNotATap()
                                            .pointerInput(index, placed) {
                                                detectDragGesturesAfterLongPress(
                                                    onDragStart = {
                                                        dragging = index
                                                        offset = Offset.Zero
                                                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                                    },
                                                    onDrag = { change, amount ->
                                                        change.consume()
                                                        offset += amount
                                                    },
                                                    onDragEnd = { drop(rtl) },
                                                    // The release that ends a drag is consumed, so a drag ends as a cancel.
                                                    onDragCancel = { drop(rtl) },
                                                )
                                            }
                                    } else {
                                        Modifier
                                    },
                                ),
                    )
                }
            }
        }
        if (!inBubble) HorizontalDivider()
    }
}

/** The word nearest the drop; past the last word on its line, the last place. */
internal fun dropIndex(
    point: Offset,
    bounds: Map<Int, Rect>,
    rtl: Boolean,
): Int? {
    if (bounds.isEmpty()) return null
    val last = bounds.maxBy { it.key }
    val pastLast = if (rtl) point.x < last.value.left else point.x > last.value.right
    if (point.y >= last.value.top && pastLast) return last.key
    return bounds.minBy { (it.value.center - point).getDistanceSquared() }.key
}

/**
 * A press held long enough to start a drag doesn't also count as a tap when it lifts, so a long press
 * that never moves leaves the word where it is.
 */
private fun Modifier.longPressIsNotATap() =
    pointerInput(Unit) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
            val longPressAt = down.uptimeMillis + viewConfiguration.longPressTimeoutMillis
            while (true) {
                val change = awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.id == down.id } ?: break
                if (change.changedToUp()) {
                    if (change.uptimeMillis >= longPressAt) change.consume()
                    break
                }
            }
        }
    }

/**
 * Reading's prompt: the sentence in the learner's language, each word or phrase that stands for
 * words of the answer showing them on a tap.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ReadingPrompt(
    sentence: String,
    words: List<ReadingPromptWord>,
    language: String,
) {
    val prompt = remember(sentence) { stripWrappingQuotes(sentence) }
    val style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.SemiBold)

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Eyebrow(stringResource(R.string.player_language_translate))
        // The words run in their own language's direction, so a mirrored screen doesn't reverse the sentence.
        TargetDirection(language) {
            FlowRow(
                // One stop reads the whole sentence; each word or phrase with a translation is its own stop after it.
                Modifier.semantics(mergeDescendants = true) {
                    contentDescription = prompt
                    heading()
                },
                horizontalArrangement = Arrangement.spacedBy(if (' ' in prompt) 6.dp else 0.dp),
            ) {
                words.forEach { promptWord ->
                    val translation = promptWord.translation
                    if (translation == null) {
                        Text(promptWord.word, style = style, modifier = Modifier.clearAndSetSemantics {})
                    } else {
                        HintedWord(promptWord.word, translation, style)
                    }
                }
            }
        }
    }
}

/** Main's dotted underline: the word has more to show, without reading as a link. */
@Composable
private fun HintedWord(
    word: String,
    translation: String,
    style: androidx.compose.ui.text.TextStyle,
) {
    val dots = MaterialTheme.colorScheme.onSurfaceVariant
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    MeaningHint(translation) { tap ->
        Text(
            word,
            style = style,
            onTextLayout = { layout = it },
            modifier = Modifier.heightIn(min = 48.dp).then(tap).drawBehind { layout?.let { drawDottedUnderline(it, dots) } },
        )
    }
}

private class MeaningPosition(
    private val above: PopupPositionProvider,
    private val inset: Int,
) : PopupPositionProvider {
    override fun calculatePosition(
        anchorBounds: IntRect,
        windowSize: IntSize,
        layoutDirection: LayoutDirection,
        popupContentSize: IntSize,
    ): IntOffset {
        val position = above.calculatePosition(anchorBounds, windowSize, layoutDirection, popupContentSize)
        val rtlStart = anchorBounds.right + inset - popupContentSize.width
        val start = if (layoutDirection == LayoutDirection.Ltr) anchorBounds.left - inset else rtlStart
        return position.copy(x = start.coerceIn(0, (windowSize.width - popupContentSize.width).coerceAtLeast(0)))
    }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
internal fun MeaningHint(
    translation: String?,
    content: @Composable (Modifier) -> Unit,
) {
    if (translation == null) {
        content(Modifier)
        return
    }
    val tooltip = rememberTooltipState(isPersistent = true)
    val scope = rememberCoroutineScope()
    val safe = WindowInsets.safeDrawing
    val above = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Above)
    val inset = with(LocalDensity.current) { 8.dp.roundToPx() }
    TooltipBox(
        positionProvider = remember(above, inset) { MeaningPosition(above, inset) },
        tooltip = {
            val width = 360.dp * LocalDensity.current.fontScale
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surfaceContainer,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                shadowElevation = 4.dp,
                modifier =
                    Modifier.padding(horizontal = 8.dp).widthIn(max = width).layout { measurable, constraints ->
                        val anchor = obtainAnchorBounds()?.takeIf { it.isAttached }
                        val top = anchor?.positionInWindow()?.y?.toInt() ?: constraints.maxHeight
                        val room =
                            constraints.constrainHeight(
                                (top - safe.getTop(this) - 8.dp.roundToPx()).coerceAtLeast(48.dp.roundToPx()),
                            )
                        val tip = measurable.measure(constraints.copy(maxHeight = room))
                        layout(tip.width, tip.height) { tip.place(0, 0) }
                    },
            ) {
                Text(
                    translation,
                    modifier =
                        Modifier
                            .heightIn(min = 48.dp)
                            .wrapContentHeight()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 12.dp, vertical = 4.dp)
                            .semantics { liveRegion = LiveRegionMode.Polite },
                    style = MaterialTheme.typography.bodyLarge.balanced(),
                )
            }
        },
        state = tooltip,
    ) {
        content(
            Modifier.clickable(role = Role.Button, onClickLabel = stringResource(R.string.player_language_show_translation)) {
                scope.launch { tooltip.show() }
            },
        )
    }
}

/**
 * Under the letters on every line, so a phrase that wraps stays marked as one and the punctuation
 * around it ("por mês?"), which the hint doesn't translate, stays out.
 */
internal fun DrawScope.drawDottedUnderline(
    text: TextLayoutResult,
    color: Color,
) {
    val word = text.layoutInput.text.text
    val start = word.indexOfFirst { it.isWordCharacter() }
    if (start < 0) return
    val end = word.indexOfLast { it.isWordCharacter() } + 1
    val radius = 1.25.dp.toPx()
    val step = 4.dp.toPx()
    val belowDescenders =
        text.layoutInput.style.fontSize
            .toPx() * 0.3f

    for (line in text.getLineForOffset(start)..text.getLineForOffset(end - 1)) {
        val letters = maxOf(start, text.getLineStart(line)) until minOf(end, text.getLineEnd(line, visibleEnd = true))
        val boxes = letters.map(text::getBoundingBox)
        if (boxes.isEmpty()) continue
        val right = boxes.maxOf { it.right }
        val y = text.getLineBaseline(line) + belowDescenders
        var x = boxes.minOf { it.left } + radius
        while (x < right) {
            drawCircle(color, radius, Offset(x, y))
            x += step
        }
    }
}

/** A letter outside the Basic Multilingual Plane ("𠮷") is two surrogates, each a letter here. */
private fun Char.isWordCharacter() = isSurrogate() || category.code.first() in "LMN"
