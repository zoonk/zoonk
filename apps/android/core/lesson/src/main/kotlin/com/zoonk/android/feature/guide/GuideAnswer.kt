package com.zoonk.android.feature.guide

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.spokenItemLine
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.writtenFractionDigits
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.displayDigits
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.parseLocalizedNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GuideMove
import com.zoonk.api.models.GuideTurn
import com.zoonk.api.models.GuideType
import java.util.Locale

/** What the learner does on a turn. Each change is made to the practice's latest work, never to the one last drawn. */
interface GuideActions {
    fun change(
        waits: Boolean = false,
        change: (GuidedTurn) -> GuideWork?,
    )

    /** The learner's own work with the whole tool. */
    fun edit(
        name: String,
        value: String,
    )

    fun back()

    /** On to the next turn, or, on the last one, to sending the practice. */
    fun next()
}

/** Answered in the bar on a phone, under the drawing where the screen is wide or short, and on a book's second page. */
internal val GuideTurn.asksInBar: Boolean
    get() =
        when (move) {
            is GuideMove.GuideBuildValue, is GuideMove.GuidePickValue, is GuideMove.GuideTypeValue -> true
            else -> false
        }

/** The question over what answers it: what's pressed is the answer. */
@Composable
internal fun GuideAnswer(
    shown: GuidedTurn,
    isNudged: Boolean,
    actions: GuideActions,
) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        shown.turn.ask?.let { QuestionTitle(it) }
        val press = { id: String -> actions.change { it.press(id) } }
        when (val move = shown.turn.move) {
            is GuideMove.GuidePickValue -> {
                Options(move.value.options.map { Choice(it.id, it.text) }, move.value.isCode, shown, isNudged, press)
            }

            is GuideMove.GuideBuildValue -> {
                Pieces {
                    move.value.pieces.forEach { piece ->
                        ChoiceButton(Choice(piece.id, piece.text), isCode = true, shown, isNudged, press, Modifier)
                    }
                }
            }

            is GuideMove.GuideTypeValue -> {
                key(shown.turn.id, shown.isLive) { TypeAnswer(move.value, shown, actions) }
            }

            else -> {}
        }
    }
}

internal data class Choice(
    val id: String,
    val text: String,
)

/** Past these, answers side by side break into columns of single words. */
private const val SHORT_IN_A_ROW = 6
private const val SHORT_IN_A_PAIR = 16
private val CHOICE_GAP = 8.dp

@Composable
private fun Options(
    options: List<Choice>,
    isCode: Boolean,
    shown: GuidedTurn,
    isNudged: Boolean,
    press: (String) -> Unit,
) {
    val longest = options.maxOf { it.text.length } * LocalDensity.current.fontScale.coerceAtLeast(1f)
    val isBeside = longest <= SHORT_IN_A_ROW || (options.size == 2 && longest <= SHORT_IN_A_PAIR)
    val option: @Composable (Choice, Modifier) -> Unit = { choice, modifier ->
        ChoiceButton(choice, isCode, shown, isNudged, press, modifier)
    }

    if (isBeside) {
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(CHOICE_GAP)) {
            options.forEach { option(it, Modifier.weight(1f).fillMaxHeight()) }
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(CHOICE_GAP)) { options.forEach { option(it, Modifier.fillMaxWidth()) } }
    }
}

/** Pieces of different lengths, each as wide as its words, sharing what's left of their line. */
@Composable
private fun Pieces(content: @Composable () -> Unit) {
    Layout(content, Modifier.fillMaxWidth()) { measurables, constraints ->
        val gap = CHOICE_GAP.roundToPx()
        val width = constraints.maxWidth
        val lines = mutableListOf<MutableList<Pair<Measurable, Int>>>()
        measurables.forEach { piece ->
            val own = piece.maxIntrinsicWidth(Constraints.Infinity).coerceAtMost(width)
            val line = lines.lastOrNull()
            if (line != null &&
                line.sumOf { it.second + gap } + own <= width
            ) {
                line += piece to own
            } else {
                lines += mutableListOf(piece to own)
            }
        }
        val rows =
            lines.map { line ->
                val spare = (width - line.sumOf { it.second } - gap * (line.size - 1)) / line.size
                val height = line.maxOf { (piece, own) -> piece.minIntrinsicHeight(own + spare) }
                line.map { (piece, own) -> piece.measure(Constraints.fixed(own + spare, height)) }
            }
        layout(width, rows.sumOf { it.first().height } + gap * (rows.size - 1)) {
            var y = 0
            rows.forEach { row ->
                var x = 0
                row.forEach { piece ->
                    piece.placeRelative(x, y)
                    x += piece.width + gap
                }
                y += row.first().height + gap
            }
        }
    }
}

private enum class ChoiceLook { Open, Right, Struck, Idle }

/** An answer stays solid while it can be pressed. Pressed, it takes its verdict and the rest step back. */
@Composable
private fun ChoiceButton(
    choice: Choice,
    isCode: Boolean,
    shown: GuidedTurn,
    isNudged: Boolean,
    press: (String) -> Unit,
    modifier: Modifier,
) {
    val progress = shown.progress
    val look =
        when {
            choice.id in progress.struck -> ChoiceLook.Struck
            shown.isLive && choice.id !in progress.placed -> ChoiceLook.Open
            shown.done.presses.lastOrNull() == choice.id -> ChoiceLook.Right
            else -> ChoiceLook.Idle
        }
    val style =
        MaterialTheme.typography.bodyLarge.copy(
            fontWeight = FontWeight.SemiBold,
            fontFamily = if (isCode) MaterialTheme.zoonkType.code.fontFamily else MaterialTheme.typography.bodyLarge.fontFamily,
            textAlign = TextAlign.Center,
        )
    val shape = RoundedCornerShape(ZoonkRadius.lg)
    // A piece already in its place keeps its room, so the others stay under the thumb.
    val isPlaced = shown.turn.move is GuideMove.GuideBuildValue && choice.id in progress.placed

    if (isPlaced) {
        Box(modifier.heightIn(min = CHOICE_HEIGHT).padding(CHOICE_PADDING).reservesRoom(), contentAlignment = Alignment.Center) {
            ChoiceWords(choice.text, isCode, style)
        }
        return
    }

    if (look == ChoiceLook.Open) {
        Button(
            onClick = { press(choice.id) },
            modifier = modifier.nudged(isNudged).heightIn(min = CHOICE_HEIGHT),
            shape = shape,
            contentPadding = CHOICE_PADDING,
        ) { ChoiceWords(choice.text, isCode, style.copy(color = MaterialTheme.colorScheme.onPrimary)) }
        return
    }

    val said =
        when (look) {
            ChoiceLook.Struck -> stringResource(R.string.questions_wrong)
            ChoiceLook.Right -> stringResource(R.string.questions_right)
            else -> null
        }
    val line =
        when (look) {
            ChoiceLook.Struck -> BorderStroke(1.dp, MaterialTheme.zoonk.destructive.copy(alpha = STRUCK_LINE))
            ChoiceLook.Right -> BorderStroke(PART_LINE, MaterialTheme.colorScheme.tertiary)
            else -> BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        }
    val ink = if (look == ChoiceLook.Struck) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface
    Row(
        modifier
            .heightIn(min = CHOICE_HEIGHT)
            .alpha(if (look == ChoiceLook.Idle) DIM_ALPHA else 1f)
            .clip(shape)
            .background(if (look == ChoiceLook.Right) MaterialTheme.colorScheme.tertiary.copy(alpha = RIGHT_ALPHA) else Color.Transparent)
            .border(line, shape)
            .padding(CHOICE_PADDING)
            .semantics(mergeDescendants = true) { said?.let { stateDescription = it } },
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (look == ChoiceLook.Right) {
            Icon(painterResource(R.drawable.ic_check), null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.tertiary)
        }
        // A line through a sign or a letter hides it, so a cross says it's wrong instead.
        val isCrossed = look == ChoiceLook.Struck && choice.text.length <= CROSSED_LENGTH
        if (isCrossed) Icon(painterResource(R.drawable.ic_close), null, Modifier.size(16.dp), tint = ink)
        ChoiceWords(
            choice.text,
            isCode,
            style.copy(color = ink, textDecoration = TextDecoration.LineThrough.takeIf { look == ChoiceLook.Struck && !isCrossed }),
        )
    }
}

@Composable
private fun ChoiceWords(
    text: String,
    isCode: Boolean,
    style: TextStyle,
) = if (isCode) Text(text, style = style) else RichInlineText(text, style = style)

private const val CROSSED_LENGTH = 3
private val CHOICE_HEIGHT = 52.dp
private val CHOICE_PADDING = PaddingValues(horizontal = 14.dp, vertical = 10.dp)
private const val STRUCK_LINE = 0.5f
private const val RIGHT_ALPHA = 0.09f

/**
 * The field's text: what the learner typed, or the right number where they typed something else or nothing, as after "Show me" or
 * in a finished practice opened again.
 */
private fun GuidedTurn.fieldText(
    unit: String?,
    locale: Locale,
): String {
    val sent = if (progress.isDone) done.presses.lastOrNull()?.toDoubleOrNull() else null
    if (sent == null || sent == parseLocalizedNumber(typing, locale)) return typing
    return formatNumber(sent, locale, maximumFractionDigits = exactDigits(sent, unit))
}

/** Every decimal of a right number, so it reads the same as in the reason under it. */
internal fun exactDigits(
    value: Double,
    unit: String?,
): Int = maxOf(displayDigits(value, unit), writtenFractionDigits(value))

@Composable
private fun TypeAnswer(
    move: GuideType,
    shown: GuidedTurn,
    actions: GuideActions,
) {
    val locale = currentLocale()
    val field = rememberTextFieldState(shown.fieldText(move.unit, locale))
    val send = {
        parseLocalizedNumber(field.text.toString(), locale)?.let { number -> actions.change { it.press(number.asPress()) } }
        Unit
    }
    field.ObserveEdits { typed -> actions.change(waits = true) { it.type(typed) } }

    val line = if (shown.isLive) MaterialTheme.zoonk.vizAccent else MaterialTheme.colorScheme.tertiary

    Row(horizontalArrangement = Arrangement.spacedBy(CHOICE_GAP), verticalAlignment = Alignment.CenterVertically) {
        val label = spokenItemLine(move.label)
        OutlinedTextField(
            field,
            Modifier.weight(1f).semantics { contentDescription = label },
            readOnly = !shown.isLive,
            textStyle = MaterialTheme.typography.bodyLarge,
            suffix = move.unit?.let { { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant) } },
            keyboardOptions =
                KeyboardOptions(
                    autoCorrectEnabled = false,
                    keyboardType = KeyboardType.DecimalSigned,
                    imeAction = ImeAction.Send,
                ),
            onKeyboardAction = { send() },
            lineLimits = TextFieldLineLimits.SingleLine,
            colors =
                OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                    focusedBorderColor = line,
                    unfocusedBorderColor = line,
                ),
            focusedBorderThickness = 2.dp,
            minHeight = CHOICE_HEIGHT,
        )
        Button(onClick = send, Modifier.heightIn(min = CHOICE_HEIGHT), enabled = shown.isLive) {
            Text(stringResource(R.string.player_action_send), fontWeight = FontWeight.SemiBold)
        }
    }
}
