package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityBadge
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ActivitySelectGrid
import com.zoonk.android.feature.activities.ActivityTile
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.ui.code.CodeLineTone
import com.zoonk.android.ui.code.CodeListing
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFields
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCodeTracerValue as CodeTracerContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsPausesInner as Pause

val codeTracerRenderer =
    ActivityRenderer(
        badge = { ActivityBadge(R.string.activities_code_badge_step_through, R.drawable.ic_footprint) },
        canvas = { CodeTracerActivity(it) },
        explain = ActivityExplain({ !it.isCorrect }) { CodeTracerExplain(it) },
    )

private const val SHORT_OPTION_LENGTH = 8

private fun optionColumns(pause: Pause): Int =
    when {
        pause.options.any { it.text.length > SHORT_OPTION_LENGTH } -> 1
        pause.options.size == 3 -> 3
        else -> 2
    }

private fun PlayableLibraryStepActivityContentCodeTracerFields.tracedText(pause: Pause): String =
    trace
        .getOrNull(pause.step.toInt())
        ?.propertyValues
        ?.firstOrNull { it.name == pause.variable }
        ?.value
        ?.text
        .orEmpty()

private data class PauseResult(
    val step: Int,
    val question: String,
    val guess: String,
    val traced: String,
    val isRight: Boolean,
)

@Composable
private fun CodeTracerActivity(props: ActivityProps) {
    val fields = (props.content as CodeTracerContent).value.fields
    val language = fields.language
    val onAnswerChange by rememberUpdatedState(props.onAnswerChange)
    val input = fields.input.orEmpty()
    val readByStep =
        remember(fields.code, language, fields.trace, input) {
            inputReadByStep(fields.code, language, fields.trace.map { it.line }, input.size)
        }
    val start = firstStep(fields.pauses, input, readByStep)
    // A screen opened again already checked shows the trace as it ended.
    val opening = if (props.isChecked) fields.trace.size - 1 else start
    var step by rememberSaveable { mutableIntStateOf(opening) }
    var furthest by rememberSaveable { mutableIntStateOf(opening) }
    var predictions by rememberSaveable(stateSaver = draftsSaver { it }) { mutableStateOf(props.answer.assignmentPairs.orEmpty()) }
    val expectedPairs = props.expected.assignmentPairs
    val lastStep = fields.trace.size - 1
    val asksNothing = props.isChecked || props.isExploring
    val blocking = if (asksNothing) null else blockingPause(fields.pauses, predictions, step)
    // At a check the prediction still open stays where it was and marks the right value.
    val upcoming = if (props.isExploring) null else upcomingPause(fields.pauses, predictions, step)
    val isRevealed = { pause: Pause -> furthest >= pause.step }
    val asking = upcoming?.takeUnless { isRevealed(it.value) }

    fun goTo(next: Int) {
        step = next
        furthest = maxOf(furthest, next)
    }

    fun predict(
        index: Int,
        optionId: String,
    ) {
        if (props.isLocked) return
        predictions = predictions + (index.toString() to optionId)
        onAnswerChange(tracerAnswer(fields.pauses, predictions))
    }

    val revealed = predictionResults(fields, predictions, expectedPairs).filter { furthest >= it.step }
    val inputStates = inputLineStates(input.size, readByStep, step)
    val position =
        if (step < 0) {
            stringResource(R.string.activities_code_before_first_line)
        } else {
            stringResource(R.string.activities_code_step_of, step + 1, lastStep + 1)
        }

    ActivityCanvas {
        TracerVariables(watchedValues(step, fields.trace, fields.watch))
        TracerPanel(
            code = fields.code,
            language = language,
            currentLine =
                fields.trace
                    .getOrNull(step)
                    ?.line
                    ?.toInt(),
            position = position,
            spokenPosition =
                if (input.isEmpty()) {
                    position
                } else {
                    val read = inputStates.count { it != InputLineState.Unread }
                    pluralStringResource(R.plurals.activities_code_step_input_read, input.size, position, read, input.size)
                },
            canGoBack = step > start,
            canGoForward = step < lastStep && blocking == null,
            onBack = { goTo(step - 1) },
            onForward = { goTo(step + 1) },
        )
        if (input.isNotEmpty()) TracerInput(input, inputStates)
        if (asking != null) {
            val picked = predictions[asking.index.toString()]
            Prediction(
                asking,
                picked,
                isLocked = props.isLocked || props.isChecked,
                isChecked = props.isChecked,
                result = { optionId ->
                    when {
                        !props.isChecked -> null
                        fields.isRightOption(asking, optionId, expectedPairs) -> AnswerResult.Right
                        optionId == picked -> AnswerResult.Wrong
                        else -> null
                    }
                },
            ) { predict(asking.index, it) }
        } else {
            // Main's `RunHint`: before the end, only a reminder that predictions are still ahead.
            val hint =
                when {
                    step >= lastStep && props.isExploring -> R.string.activities_code_whole_run_explored
                    step >= lastStep -> R.string.activities_code_whole_run
                    !asksNothing && tracerAnswer(fields.pauses, predictions) == null -> R.string.activities_code_predict_ahead
                    else -> null
                }
            hint?.let {
                Text(
                    stringResource(it),
                    Modifier.then(if (props.isChecked) Modifier.reservesRoom() else Modifier),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        PredictionLog(revealed)
    }
}

/** Main's `TracerVariables`: each watched value, with what it was when this step changed it. */
@Composable
private fun TracerVariables(values: List<WatchedValue>) {
    val colors = MaterialTheme.colorScheme
    val highlight = MaterialTheme.zoonk.vizHighlight
    val highlightText = MaterialTheme.zoonk.vizHighlightText
    val mono = GeistMono
    val label = stringResource(R.string.activities_code_variables)
    FlowRow(
        Modifier
            .fillMaxWidth()
            .semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        values.forEach { item ->
            Column(
                Modifier
                    .clip(RoundedCornerShape(ZoonkRadius.option))
                    .then(if (item.changed) Modifier.background(highlight.copy(alpha = SOFT_ALPHA)) else Modifier)
                    .semantics(mergeDescendants = true) {}
                    .padding(horizontal = 8.dp, vertical = 6.dp),
            ) {
                Text(
                    item.name,
                    color = if (item.changed) highlightText else colors.onSurfaceVariant,
                    style = MaterialTheme.typography.labelSmall.copy(fontFamily = mono, hyphens = Hyphens.None),
                )
                val value = item.value
                val body = MaterialTheme.typography.bodyLarge.copy(hyphens = Hyphens.None)
                if (value == null) {
                    Text(stringResource(R.string.activities_code_not_set), color = colors.onSurfaceVariant, style = body)
                } else {
                    val was = item.previous?.takeIf { item.changed }?.let { stringResource(R.string.activities_code_value_was, it) }
                    val wasStyle =
                        MaterialTheme.typography.labelSmall
                            .toSpanStyle()
                            .copy(color = highlightText, fontFamily = mono)
                    Text(
                        buildAnnotatedString {
                            was?.let { withStyle(wasStyle) { append("$it ") } }
                            append(value)
                        },
                        color = colors.onSurface,
                        style = body.copy(fontFamily = mono, fontWeight = FontWeight.SemiBold),
                    )
                }
            }
        }
    }
}

@Composable
private fun TracerPanel(
    code: String,
    language: String,
    currentLine: Int?,
    position: String,
    spokenPosition: String,
    canGoBack: Boolean,
    canGoForward: Boolean,
    onBack: () -> Unit,
    onForward: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, colors.outlineVariant, shape)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            Modifier,
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(
                position,
                Modifier
                    .weight(1f)
                    .semantics {
                        contentDescription = spokenPosition
                        liveRegion = LiveRegionMode.Polite
                    },
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.labelMedium,
            )
            StepButton(stringResource(R.string.activities_code_step_back), R.drawable.ic_skip_previous, canGoBack, onBack)
            StepButton(stringResource(R.string.activities_code_step_forward), R.drawable.ic_skip_next, canGoForward, onForward)
        }
        val current = stringResource(R.string.activities_code_current_line)
        CodeListing(
            code,
            language,
            stringResource(R.string.activities_code_code),
            toneOf = { if (it == currentLine) CodeLineTone.Current else CodeLineTone.Plain },
            stateOf = { line -> current.takeIf { line == currentLine } },
            stopPerLine = true,
        )
    }
}

/**
 * The lines the program reads, as they stand at the step on screen: one read earlier is muted with a check, the ones this
 * step's line read take the highlight a changed variable gets, and the rest wait plain. An empty line shows as ↵.
 */
@Composable
private fun TracerInput(
    lines: List<String>,
    states: List<InputLineState>,
) {
    val colors = MaterialTheme.colorScheme
    val highlight = MaterialTheme.zoonk.vizHighlight
    val highlightText = MaterialTheme.zoonk.vizHighlightText
    val style = MaterialTheme.zoonkType.code
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val label = stringResource(R.string.activities_code_input)
    val emptyLine = stringResource(R.string.activities_code_empty_line)
    val read = stringResource(R.string.activities_code_input_read)
    val readNow = stringResource(R.string.activities_code_input_read_now)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, colors.outlineVariant, shape)
            .padding(12.dp)
            .semantics { contentDescription = label },
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(label, Modifier.clearAndSetSemantics {}, color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
        Column {
            lines.zip(states).forEach { (line, state) ->
                val ink =
                    when (state) {
                        InputLineState.Read -> colors.onSurfaceVariant
                        InputLineState.ReadNow -> highlightText
                        InputLineState.Unread -> colors.onSurface
                    }
                // The highlight reaches a little past the column, so every line's words keep the label's edge.
                Row(
                    Modifier
                        .bleed(ROW_BLEED)
                        .clip(RoundedCornerShape(ZoonkRadius.sm))
                        .then(if (state == InputLineState.ReadNow) Modifier.background(highlight.copy(alpha = SOFT_ALPHA)) else Modifier)
                        .semantics(mergeDescendants = true) {
                            when (state) {
                                InputLineState.Read -> stateDescription = read
                                InputLineState.ReadNow -> stateDescription = readNow
                                InputLineState.Unread -> Unit
                            }
                        }.padding(horizontal = ROW_BLEED),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (line.isEmpty()) {
                        Text(
                            "↵",
                            Modifier.weight(1f).semantics { contentDescription = emptyLine },
                            color = colors.onSurfaceVariant,
                            style = style,
                        )
                    } else {
                        Text(line, Modifier.weight(1f), color = ink, style = style)
                    }
                    // Every row holds the check's room at its end, so a line keeps its width as the steps read it.
                    LineMarker(style) {
                        Icon(
                            painterResource(R.drawable.ic_check),
                            contentDescription = null,
                            Modifier.size(14.dp).alpha(if (state == InputLineState.Read) 1f else 0f),
                            tint = ink,
                        )
                    }
                }
            }
        }
    }
}

private val ROW_BLEED = 8.dp

/** Widens a full-width row by [amount] on each side, past the column that holds it. */
private fun Modifier.bleed(amount: Dp): Modifier =
    layout { measurable, constraints ->
        val extra = amount.roundToPx()
        val placeable =
            measurable.measure(
                constraints.copy(
                    minWidth = constraints.maxWidth + 2 * extra,
                    maxWidth =
                        constraints.maxWidth + 2 * extra,
                ),
            )
        layout(constraints.maxWidth, placeable.height) { placeable.place(-extra, 0) }
    }

@Composable
private fun StepButton(
    label: String,
    icon: Int,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    OutlinedIconButton(onClick = onClick, modifier = Modifier.size(48.dp).semantics { contentDescription = label }, enabled = enabled) {
        Icon(painterResource(icon), contentDescription = null)
    }
}

@Composable
private fun Prediction(
    pause: IndexedValue<Pause>,
    pickedId: String?,
    isLocked: Boolean,
    isChecked: Boolean,
    result: (String) -> AnswerResult?,
    onPick: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        RichText(pause.value.question, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium))
        ActivitySelectGrid(pause.value.options, label = pause.value.question, columns = optionColumns(pause.value)) { option ->
            ActivityTile(
                picked = pickedId == option.id,
                result = result(option.id),
                onClick = { onPick(option.id) },
                enabled = !isLocked,
                role = Role.RadioButton,
            ) {
                Text(option.text, fontFamily = GeistMono)
            }
        }
        Text(
            stringResource(if (pickedId == null) R.string.activities_code_predict_first else R.string.activities_code_step_to_see),
            Modifier.then(if (isChecked) Modifier.reservesRoom() else Modifier),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

/** Every prediction with what the run gave, for one the learner checked before stepping past it. */
@Composable
private fun CodeTracerExplain(checked: ActivityChecked) {
    val fields = (checked.content as CodeTracerContent).value.fields
    PredictionLog(predictionResults(fields, checked.answer.assignmentPairs.orEmpty(), checked.expected.assignmentPairs))
}

private fun PlayableLibraryStepActivityContentCodeTracerFields.isRightOption(
    asked: IndexedValue<Pause>,
    optionId: String,
    expectedPairs: Map<String, String>?,
): Boolean {
    val rightId = expectedPairs?.get(asked.index.toString())
    val text =
        asked.value.options
            .firstOrNull { it.id == optionId }
            ?.text
            .orEmpty()
    return if (rightId == null) text.jsTrim() == tracedText(asked.value) else optionId == rightId
}

/** Each prediction made, with what the learner said and what the run gave. */
private fun predictionResults(
    fields: PlayableLibraryStepActivityContentCodeTracerFields,
    predictions: Map<String, String>,
    expectedPairs: Map<String, String>?,
): List<PauseResult> =
    fields.pauses.withIndex().mapNotNull { indexed ->
        val guess = predictions[indexed.index.toString()] ?: return@mapNotNull null
        val pause = indexed.value
        PauseResult(
            step = pause.step.toInt(),
            question = pause.question,
            guess =
                pause.options
                    .firstOrNull { it.id == guess }
                    ?.text
                    .orEmpty(),
            traced = fields.tracedText(pause),
            isRight = fields.isRightOption(indexed, guess, expectedPairs),
        )
    }

/** Main's `TracerPredictionLog`: each revealed prediction against what the run did. */
@Composable
private fun PredictionLog(results: List<PauseResult>) {
    if (results.isEmpty()) return
    val colors = MaterialTheme.colorScheme
    val label = stringResource(R.string.activities_code_your_predictions)
    val style = MaterialTheme.typography.bodyMedium
    Column(
        Modifier.semantics {
            contentDescription = label
            liveRegion = LiveRegionMode.Polite
        },
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        results.forEach { result ->
            Row(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LineMarker(style) {
                    Icon(
                        painterResource(if (result.isRight) R.drawable.ic_check else R.drawable.ic_close),
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        tint = if (result.isRight) colors.tertiary else colors.error,
                    )
                }
                Column(Modifier.weight(1f)) {
                    RichText(result.question, style = style.copy(color = colors.onSurfaceVariant))
                    Text(
                        if (result.isRight) {
                            stringResource(R.string.activities_code_you_said_right, result.guess)
                        } else {
                            stringResource(R.string.activities_code_you_said_wrong, result.guess, result.traced)
                        },
                        style = style.copy(fontWeight = FontWeight.Medium),
                    )
                }
            }
        }
    }
}
