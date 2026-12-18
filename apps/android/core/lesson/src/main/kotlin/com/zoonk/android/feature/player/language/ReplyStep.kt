package com.zoonk.android.feature.player.language

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.adaptive.allVerticalHingeBounds
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpeechStatusIcon
import com.zoonk.android.feature.audio.SpokenAudio
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.buttonIconSize
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.audio.speechActionLabel
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.FillsView
import com.zoonk.android.feature.player.steps.LocalScreenArrival
import com.zoonk.android.feature.player.steps.QuestionScene
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.LearnerBubble
import com.zoonk.android.ui.components.TakeTaskBarKey
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TooltipBox
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LessonExerciseReplyContentThreadInner.Speaker
import kotlinx.coroutines.launch

/**
 * A turn of a lesson's conversation (main's `ReplyStep`): their line arrives as the one full-ink bubble, and the learner
 * builds their reply from tiles inside their own bubble, which the cue labels. Earlier lines stay above, muted. On a spread
 * the conversation faces the reply being built.
 */
@Composable
internal fun ReplyView(
    reply: ExerciseContent.Reply,
    exercise: Exercise,
    sentence: ExerciseSentence,
    answer: LessonAnswer?,
    result: StepResult?,
    locked: Boolean,
    language: String,
    speech: SpeechPlayer?,
    onAnswer: (LessonAnswer?) -> Unit,
    onRestore: (LessonAnswer) -> Unit,
    part: StepPart,
) {
    val content = reply.content
    val newest = content.thread.lastOrNull() ?: return
    val earlier = content.thread.dropLast(1)
    val arrived = LocalScreenArrival.current
    val scene = @Composable { SceneRow(content.scene) }
    // The next turn of the conversation moves the thread up into place and their new line fades in (main's `continues`).
    val rise = remember(reply.id) { Animatable(if (arrived && earlier.isNotEmpty()) 1f else 0f) }
    LaunchedEffect(reply.id) {
        if (rise.value > 0f) rise.animateTo(0f, tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut))
    }
    val rising = Modifier.graphicsLayer { translationY = rise.value * RISE.toPx() }
    val their = @Composable { TheirLine(newest, language, speech, arrived, reply.id, rising.graphicsLayer { alpha = 1f - rise.value }) }

    if (part == StepPart.Screen) {
        QuestionScene {
            scene()
            Column(verticalArrangement = Arrangement.spacedBy(LINE_GAP)) {
                earlier.forEach { EarlierLine(it, language, rising) }
                their()
            }
        }
        return
    }

    val shows = part.showsScreen
    ArrangeWordsView(
        correctWords =
            remember(exercise, result) {
                val expected = result?.correctAnswer ?: sentence.sentence
                if (expected == sentence.sentence && exercise.sentenceWordOptions.isNotEmpty()) {
                    exercise.sentenceWordOptions.map(WordBankOption::word)
                } else {
                    segmentWords(expected)
                }
            },
        kind = ArrangeKind.Reply,
        bank = exercise.wordBankOptions,
        answer = answer,
        result = result,
        locked = locked,
        language = language,
        speech = speech,
        onAnswer = onAnswer,
        onRestore = onRestore,
        prompt = {},
        scene = { tiles, bank ->
            ReplyScene(
                atRest = !locked && result == null,
                top = { if (shows) scene() },
                lines = if (shows) earlier.map { line -> { EarlierLine(line, language, rising) } } else emptyList(),
                their = { if (shows) their() },
                answer = {
                    ReplyBubble(
                        cue = content.cue,
                        empty = (answer as? LessonAnswer.Reply)?.arrangedWords.isNullOrEmpty(),
                        right = result?.isCorrect == true,
                        tall = exercise.wordBankOptions.any { !it.romanization.isNullOrBlank() },
                        tiles = tiles,
                    )
                },
                bank = bank,
            )
        },
    )
}

/**
 * The conversation's parts, top to bottom, with the bank at the bottom of the view in one narrow column. Earlier lines leave
 * through the top, whole, until the tallest verdict fits under the bank: the bank rises with the bar into that room and nothing
 * above it moves. They're counted at rest only, since a verdict's bar is what the room is for.
 */
@Composable
private fun ReplyScene(
    atRest: Boolean,
    top: @Composable () -> Unit,
    lines: List<@Composable () -> Unit>,
    their: @Composable () -> Unit,
    answer: @Composable () -> Unit,
    bank: @Composable () -> Unit,
) {
    val window = windowAdaptiveInfo()
    val wide =
        window.windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND) &&
            window.windowPosture.allVerticalHingeBounds.isEmpty()
    val verdictRoom = VERDICT_ROOM * LocalDensity.current.fontScale
    // How many of the oldest lines leave, kept for the turn's verdicts once counted at rest.
    val hidden = remember { intArrayOf(-1) }

    Layout(
        contents = listOf(top, { lines.forEach { it() } }, their, answer, bank),
        modifier = Modifier.fillMaxWidth().then(if (wide) Modifier else Modifier.layoutId(FillsView)),
    ) { (topPart, lineParts, theirPart, answerPart, bankPart), constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val head = topPart.map { it.measure(loose) }
        val strip = lineParts.map { it.measure(loose) }
        val line = theirPart.map { it.measure(loose) }
        val reply = answerPart.map { it.measure(loose) }
        val tiles = bankPart.map { it.measure(loose) }
        val headHeight = head.sumOf { it.height }
        val lineHeight = line.sumOf { it.height }
        val lineGap = LINE_GAP.roundToPx()
        val headGap = if (headHeight > 0) PART_GAP.roundToPx() else 0
        val answerGap = if (lineHeight > 0) ANSWER_GAP.roundToPx() else 0
        val bankGap = PART_GAP.roundToPx()
        val above = headHeight + headGap + strip.sumOf { it.height + lineGap } + lineHeight + answerGap + reply.sumOf { it.height }
        val fills = !wide && constraints.minHeight > 0

        if (fills && (atRest || hidden[0] < 0)) {
            var room = constraints.minHeight - above - bankGap - tiles.sumOf { it.height }
            var leaving = 0
            // A turn first seen with its verdict already shows the bar the room is for.
            val needed = if (atRest) verdictRoom.roundToPx() else 0
            while (room < needed && leaving < strip.size) {
                room += strip[leaving].height + lineGap
                leaving++
            }
            hidden[0] = leaving
        }

        val shown = strip.drop(hidden[0].coerceIn(0, strip.size))
        val answerBottom = above - (strip.size - shown.size).let { gone -> strip.take(gone).sumOf { it.height + lineGap } }
        val bankHeight = tiles.sumOf { it.height }
        val bankTop = if (fills) maxOf(answerBottom + bankGap, constraints.minHeight - bankHeight) else answerBottom + bankGap
        val height = constraints.constrainHeight(bankTop + bankHeight)
        val width = constraints.constrainWidth(constraints.maxWidth)

        layout(width, height) {
            var y = 0
            head.forEach { it.placeRelative(0, y) }
            y += headHeight + headGap
            shown.forEach {
                it.placeRelative(0, y)
                y += it.height + lineGap
            }
            line.forEach { it.placeRelative(0, y) }
            y += lineHeight + answerGap
            reply.forEach { it.placeRelative(0, y) }
            tiles.forEach { it.placeRelative(0, bankTop) }
        }
    }
}

/** Who and where, in one muted line beside the other person's mark. */
@Composable
private fun SceneRow(scene: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(MARK_SIZE).background(MaterialTheme.zoonk.secondary, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                painterResource(R.drawable.ic_person),
                contentDescription = null,
                modifier = Modifier.size(16.dp * glyphScale()),
                tint = MaterialTheme.colorScheme.onSurface,
            )
        }
        Text(scene, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

/** A line before the newest, muted: theirs on the start side in an outlined bubble, the learner's on the end side. */
@Composable
private fun EarlierLine(
    line: ReplyLine,
    language: String,
    modifier: Modifier,
) {
    val them = line.speaker != Speaker.YOU
    val said = saidAs(line, language)
    val words = @Composable {
        Text(
            targetText(line.text, language),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = targetStyle(language, MaterialTheme.typography.bodyMedium),
        )
    }

    Box(modifier.fillMaxWidth(), contentAlignment = if (them) Alignment.CenterStart else Alignment.CenterEnd) {
        if (them) {
            TheirBubble(Modifier.fillMaxWidth(BUBBLE_SHARE).wrapContentWidth(Alignment.Start).clearAndSetSemantics { text = said }) {
                words()
            }
        } else {
            LearnerBubble(Modifier.fillMaxWidth(BUBBLE_SHARE).wrapContentWidth(Alignment.End).clearAndSetSemantics { text = said }) {
                words()
            }
        }
    }
}

/**
 * Their newest line, the one full-ink bubble, with its sound beside it. It plays once as it arrives, on the learner's
 * Continue: a reopened lesson, Back or a screen already answered is still. A tap on it shows what it means.
 */
@Composable
private fun TheirLine(
    line: ReplyLine,
    language: String,
    speech: SpeechPlayer?,
    arrived: Boolean,
    turnId: String,
    modifier: Modifier,
) {
    val audio = speech?.let { rememberSpokenAudio(it, language) }
    var played by rememberSaveable(turnId) { mutableStateOf(false) }
    val speak = audio?.let { { it.speak(listOf(SpokenText(line.text))) } }

    LaunchedEffect(turnId, arrived) {
        if (arrived && !played && speak != null) {
            played = true
            speak()
        }
    }

    Row(modifier.fillMaxWidth(BUBBLE_SHARE), verticalAlignment = Alignment.CenterVertically) {
        // The tooltip's box takes no weight of its own, so the bubble's room is held around it.
        Box(Modifier.weight(1f, fill = false)) { MeaningBubble(line, language, Modifier) }
        audio?.let { LineSoundButton(it, line.text) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MeaningBubble(
    line: ReplyLine,
    language: String,
    modifier: Modifier,
) {
    val meaning = line.translation?.takeIf { it.isNotBlank() && it != line.text }
    val said = saidAs(line, language)
    val style = targetStyle(language, MaterialTheme.typography.bodyLarge.balanced())
    val tooltip = rememberTooltipState(isPersistent = true)
    val scope = rememberCoroutineScope()
    val dots = MaterialTheme.colorScheme.onSurfaceVariant
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val bubble = @Composable { tap: Modifier ->
        TheirBubble(modifier.then(tap).semantics { text = said }) {
            Column {
                Text(
                    targetText(line.text, language),
                    style = style,
                    onTextLayout = { layout = it },
                    // The bubble reads it once, after "They say:".
                    modifier =
                        Modifier
                            .clearAndSetSemantics {}
                            .then(if (meaning == null) Modifier else Modifier.drawBehind { layout?.let { drawDottedUnderline(it, dots) } }),
                )
                Romanization(line.romanization)
            }
        }
    }

    if (meaning == null) {
        bubble(Modifier)
        return
    }

    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Above),
        tooltip = {
            PlainTooltip {
                Text(meaning, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyLarge)
            }
        },
        state = tooltip,
    ) {
        bubble(
            Modifier.clickable(role = Role.Button, onClickLabel = stringResource(R.string.player_language_show_translation)) {
                scope.launch { tooltip.show() }
            },
        )
    }
}

/** Main's inline pronunciation button, which the bar's sound key presses too. */
@Composable
private fun LineSoundButton(
    audio: SpokenAudio,
    text: String,
) {
    val label = speechActionLabel(audio.state, stringResource(R.string.player_language_play_pronunciation))
    val toggle = { if (audio.isBusy) audio.cancel() else audio.speak(listOf(SpokenText(text))) }
    TakeTaskBarKey(TaskBarKey.Sound, toggle)
    IconButton(
        onClick = toggle,
        modifier = Modifier.semantics { contentDescription = label },
        colors =
            IconButtonDefaults.iconButtonColors(
                contentColor =
                    if (audio.state == SpeechState.Playing) {
                        MaterialTheme.colorScheme.onSurface
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
            ),
    ) {
        SpeechStatusIcon(audio.state) {
            Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
        }
    }
}

/** Main's outlined bubble for the other person's lines. */
@Composable
private fun TheirBubble(
    modifier: Modifier,
    content: @Composable () -> Unit,
) {
    Surface(
        modifier = modifier,
        shape = THEIR_SHAPE,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Box(Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) { content() }
    }
}

/**
 * The learner's bubble, which the cue labels and their reply is built in. It holds two rows of words from the start ([tall]
 * for words with a reading under them), so it never grows while the learner builds; dashed while empty, and in the right
 * answer's tint with its check once sent right.
 */
@Composable
private fun ReplyBubble(
    cue: String,
    empty: Boolean,
    right: Boolean,
    tall: Boolean,
    tiles: @Composable () -> Unit,
) {
    val tone = answerTone(picked = false, result = AnswerResult.Right.takeIf { right })
    val edge =
        if (right) {
            tone.border.brush
        } else {
            androidx.compose.ui.graphics
                .SolidColor(MaterialTheme.colorScheme.outlineVariant)
        }
    val strokeWidth = if (right) tone.border.width else 1.dp

    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            cue,
            modifier = Modifier.fillMaxWidth(BUBBLE_SHARE).clearAndSetSemantics {},
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.End,
        )
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
            Box(Modifier.weight(1f - BUBBLE_SHARE).padding(end = 8.dp, bottom = 12.dp), contentAlignment = Alignment.BottomEnd) {
                if (right) {
                    Icon(
                        painterResource(R.drawable.ic_check),
                        contentDescription = null,
                        modifier = Modifier.size(20.dp * glyphScale()),
                        tint = MaterialTheme.colorScheme.tertiary,
                    )
                }
            }
            Box(
                Modifier
                    .weight(BUBBLE_SHARE)
                    .heightIn(min = twoRows(tall))
                    .background(tone.container, LEARNER_SHAPE)
                    .then(
                        if (empty) {
                            Modifier.dashedEdge(edge, strokeWidth)
                        } else {
                            Modifier.border(BorderStroke(strokeWidth, edge), LEARNER_SHAPE)
                        },
                    ).padding(8.dp)
                    .semantics { contentDescription = cue },
            ) { tiles() }
        }
    }
}

/** Two rows of word tiles and the gap between them, inside the bubble's padding, at the current font size. */
@Composable
private fun twoRows(tall: Boolean): Dp {
    val density = LocalDensity.current
    val type = MaterialTheme.typography
    val word = with(density) { type.bodyLarge.lineHeight.toDp() } + TILE_PADDING
    val reading = if (tall) with(density) { type.bodySmall.lineHeight.toDp() } else 0.dp
    val tile = maxOf(MIN_TILE, word + reading)
    return tile * 2 + 8.dp + 16.dp
}

private fun Modifier.dashedEdge(
    brush: Brush,
    width: Dp,
) = drawBehind {
    val stroke = width.toPx()
    val inset = stroke / 2
    val dash = 6.dp.toPx()
    drawRoundRect(
        brush = brush,
        topLeft =
            androidx.compose.ui.geometry
                .Offset(inset, inset),
        size = Size(size.width - stroke, size.height - stroke),
        cornerRadius = CornerRadius(12.dp.toPx()),
        style = Stroke(width = stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash / 1.5f))),
    )
}

/** "They say:" or "You said:" before the words, read in the language they're in. */
@Composable
private fun saidAs(
    line: ReplyLine,
    language: String,
) = buildAnnotatedString {
    append(
        stringResource(if (line.speaker == Speaker.YOU) R.string.player_language_you_said else R.string.player_language_they_say),
    )
    append(" ")
    append(targetText(line.text, language))
}

/** Explain's conversation: every line so far, the learner's reply last, each with its meaning. */
@Composable
internal fun ReplyConversation(
    content: StepContent.Language,
    language: String,
) {
    if (content.kind != StepKind.Reply) return
    val exercise = remember(content.exercise) { content.exercise.toExercise() } ?: return
    val reply = exercise.content as? ExerciseContent.Reply ?: return
    val sentence = exercise.sentence
    val lines =
        reply.content.thread +
            listOfNotNull(
                sentence?.let { ReplyLine(Speaker.YOU, it.sentence, it.romanization, it.translation) },
            )

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(R.string.player_language_conversation_so_far),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.titleSmall,
        )
        lines.forEach { line ->
            val them = line.speaker != Speaker.YOU
            val said = saidAs(line, language)
            val words = @Composable {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        targetText(line.text, language),
                        Modifier.clearAndSetSemantics {},
                        style = targetStyle(language, MaterialTheme.typography.bodyLarge),
                    )
                    Romanization(line.romanization)
                    line.translation?.takeIf { it.isNotBlank() && it != line.text }?.let {
                        Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
            Box(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) {
                },
                contentAlignment = if (them) Alignment.CenterStart else Alignment.CenterEnd,
            ) {
                if (them) {
                    TheirBubble(Modifier.fillMaxWidth(BUBBLE_SHARE).wrapContentWidth(Alignment.Start).semantics { text = said }, words)
                } else {
                    LearnerBubble(Modifier.fillMaxWidth(BUBBLE_SHARE).wrapContentWidth(Alignment.End).semantics { text = said }, words)
                }
            }
        }
    }
}

private val THEIR_SHAPE: Shape = RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp, bottomEnd = 16.dp, bottomStart = 4.dp)
private val LEARNER_SHAPE: Shape = RoundedCornerShape(topStart = 12.dp, topEnd = 12.dp, bottomEnd = 4.dp, bottomStart = 12.dp)
private const val BUBBLE_SHARE = 0.8f
private val MARK_SIZE = 32.dp
private val LINE_GAP = 8.dp
private val PART_GAP = 16.dp
private val ANSWER_GAP = 24.dp
private val MIN_TILE = 44.dp
private val TILE_PADDING = 16.dp

/** The tallest verdict a reply gets, a second miss's right sentence and its reason, over the bar at rest (main's 10rem). */
private val VERDICT_ROOM = 160.dp

/** How far the thread rises as the next turn arrives (main's `slide-in-from-bottom-4`). */
private val RISE = 16.dp
