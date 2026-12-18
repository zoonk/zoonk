package com.zoonk.android.feature.player.language

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.Constraints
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
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.FillsView
import com.zoonk.android.feature.player.steps.LocalScreenArrival
import com.zoonk.android.feature.player.steps.QUESTION_SPACING
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.player.steps.rememberLinesFit
import com.zoonk.android.ui.components.LearnerBubble
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.TakeTaskBarKey
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LessonExerciseReplyContentThreadInner.Speaker
import kotlin.math.ceil

@Composable
internal fun ReplyView(
    reply: ExerciseContent.Reply,
    thread: List<ReplyLine>,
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
    val newest = thread.lastOrNull() ?: return
    val earlier = thread.dropLast(1)
    val arrived = LocalScreenArrival.current
    // The next turn of the conversation moves the thread up into place and their new line fades in (main's `continues`).
    val rise = remember(reply.id) { Animatable(if (arrived && earlier.isNotEmpty()) 1f else 0f) }
    LaunchedEffect(reply.id) {
        if (rise.value > 0f) rise.animateTo(0f, tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut))
    }
    val rising = Modifier.graphicsLayer { translationY = rise.value * RISE.toPx() }
    val their = @Composable { TheirLine(newest, language, speech, arrived, reply.id, rising.graphicsLayer { alpha = 1f - rise.value }) }

    if (part == StepPart.Screen) {
        ThreadPage(!locked && result == null, content.partner, { earlier.forEach { EarlierLine(it, language, rising) } }, their)
        return
    }

    if (part.showsScreen) PartnerRow(content.partner)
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
        history =
            if (part.showsScreen && earlier.isNotEmpty()) {
                { earlier.forEach { EarlierLine(it, language, rising.padding(bottom = LINE_GAP)) } }
            } else {
                null
            },
        prompt = {
            if (part.showsScreen) their()
            Text(
                content.cue,
                modifier = Modifier.fillMaxWidth().padding(top = if (part.showsScreen) 8.dp else 0.dp),
                style = MaterialTheme.typography.titleSmall,
            )
        },
    )
}

/**
 * The thread on a spread's first page: the oldest lines leave, whole, until their newest line shows above the bar, as in
 * the one column. The page's height reaches it through [FillsView]; with none, every line shows.
 */
@Composable
private fun ThreadPage(
    atRest: Boolean,
    partner: String,
    earlier: @Composable () -> Unit,
    their: @Composable () -> Unit,
) {
    val fit = rememberLinesFit()
    val compact = !windowAdaptiveInfo().windowSizeClass.isHeightAtLeastBreakpoint(WindowSizeClass.HEIGHT_DP_MEDIUM_LOWER_BOUND)
    val heading = @Composable { PartnerRow(partner, compact) }
    Layout(contents = listOf(heading, earlier, their), modifier = Modifier.fillMaxWidth().layoutId(FillsView)) {
        (partnerParts, lineParts, theirParts),
        constraints,
        ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val gap = LINE_GAP.roundToPx()
        val head = partnerParts.map { it.measure(loose) }
        val lines = lineParts.map { it.measure(loose) }
        val newest = theirParts.map { it.measure(loose) }
        val top = head.sumOf { it.height } + (if (compact) 4.dp else QUESTION_SPACING).roundToPx()
        val heights = lines.map { it.height + gap }
        val occupied = top + newest.sumOf { it.height }
        val shown = lines.drop(if (constraints.minHeight == 0) 0 else fit.firstShown(atRest, constraints.minHeight, occupied, heights))
        val height = occupied + shown.sumOf { it.height + gap }
        val width = (head + lines + newest).maxOfOrNull { it.width } ?: 0
        layout(constraints.constrainWidth(width), constraints.constrainHeight(height)) {
            var y = 0
            head.forEach {
                it.placeRelative(0, y)
                y += it.height
            }
            y = top
            (shown + newest).forEach {
                it.placeRelative(0, y)
                y += it.height + gap
            }
        }
    }
}

@Composable
private fun PartnerRow(
    partner: String,
    compact: Boolean = false,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(if (compact) 24.dp else MARK_SIZE).background(MaterialTheme.zoonk.secondary, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                painterResource(R.drawable.ic_person),
                contentDescription = null,
                modifier = Modifier.size(16.dp * glyphScale()),
                tint = MaterialTheme.colorScheme.onSurface,
            )
        }
        Text(partner, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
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
        BubbleText(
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

    BoxWithConstraints(modifier) {
        val limit = if (spreadShows()) maxWidth else maxWidth * BUBBLE_SHARE
        SoundAfter(audio?.let { { LineSoundButton(it, line.text) } }) { weight ->
            Box(weight.widthIn(max = limit)) { MeaningBubble(line, language) }
        }
    }
}

@Composable
private fun MeaningBubble(
    line: ReplyLine,
    language: String,
) {
    val meaning = line.translation?.takeIf { it.isNotBlank() && it != line.text }
    val said = saidAs(line, language)
    val style = targetStyle(language, MaterialTheme.zoonkType.message.balanced())
    val dots = MaterialTheme.colorScheme.onSurfaceVariant
    MeaningHint(meaning) { tap ->
        TheirBubble(tap.semantics { text = said }) {
            Column {
                BubbleText(
                    targetText(line.text, language),
                    style = style,
                    modifier = Modifier.clearAndSetSemantics {},
                    drawMarks = if (meaning == null) null else { lines -> drawDottedUnderline(lines, dots) },
                )
                Romanization(line.romanization)
            }
        }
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

@Composable
private fun BubbleText(
    text: AnnotatedString,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    style: TextStyle,
    drawMarks: (DrawScope.(TextLayoutResult) -> Unit)? = null,
) {
    val measurer = rememberTextMeasurer()
    val phrases = style.copy(lineBreak = style.lineBreak.copy(wordBreak = LineBreak.WordBreak.Phrase))
    ReadingText(
        text,
        modifier.layout { measurable, constraints ->
            val limit = constraints.maxWidth
            val width =
                if (measurable.maxIntrinsicWidth(Constraints.Infinity) <= limit) {
                    limit
                } else {
                    val lines = measurer.measure(text, phrases, constraints = constraints)
                    val widest = (0 until lines.lineCount).maxOf { lines.getLineRight(it) - lines.getLineLeft(it) }
                    constraints.constrainWidth(ceil(widest).toInt())
                }
            val child = measurable.measure(constraints.copy(maxWidth = width))
            layout(child.width, child.height) { child.place(0, 0) }
        },
        color = color,
        style = phrases,
        drawMarks = drawMarks,
    )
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

/** "They say:" or "You say:" before the words, read in the language they're in. */
@Composable
private fun saidAs(
    line: ReplyLine,
    language: String,
) = buildAnnotatedString {
    append(
        stringResource(if (line.speaker == Speaker.YOU) R.string.player_language_you_say else R.string.player_language_they_say),
    )
    append(" ")
    append(targetText(line.text, language))
}

/** Explain's conversation: every line so far, the learner's reply last, each with its meaning. */
@Composable
internal fun ReplyConversation(
    lines: List<ReplyLine>,
    language: String,
) {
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
                    BubbleText(
                        targetText(line.text, language),
                        Modifier.clearAndSetSemantics {},
                        style = targetStyle(language, MaterialTheme.typography.bodyLarge),
                    )
                    Romanization(line.romanization)
                    line.translation?.takeIf { it.isNotBlank() && it != line.text }?.let {
                        BubbleText(
                            AnnotatedString(it),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyMedium,
                        )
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
private const val BUBBLE_SHARE = 0.8f
private val MARK_SIZE = 32.dp
private val LINE_GAP = 8.dp

/** How far the thread rises as the next turn arrives (main's `slide-in-from-bottom-4`). */
private val RISE = 16.dp
