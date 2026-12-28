package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityBox
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ActivitySelectGrid
import com.zoonk.android.feature.activities.ActivityTile
import com.zoonk.android.feature.activities.BarAction
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.feature.activities.PracticeProgress
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.activities.rememberMissSound
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.ui.code.CodeLineTone
import com.zoonk.android.ui.code.CodeListing
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.joinSentences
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
        practice = PracticeTool(saysMiss = true),
        canvas = { CodeTracerActivity(it) },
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

/**
 * Main's code tracer: a program run one line at a time. Each press runs the next line and shows what it changed; where the lesson
 * asks what a line will do, the learner says it and then sees it happen.
 */
@Composable
private fun CodeTracerActivity(props: ActivityProps) {
    val fields = (props.content as CodeTracerContent).value.fields
    val input = fields.input.orEmpty()
    val readByStep =
        remember(fields.code, fields.language, fields.trace, input) {
            inputReadByStep(fields.code, fields.language, fields.trace.map { it.line }, input.size)
        }
    val start = firstStep(fields.pauses, input, readByStep)
    val lastStep = fields.trace.size - 1
    val isAnswering = props.phase == ActivityPhase.Answering
    // A screen opened again already checked shows the trace as it ended.
    var step by rememberWork("step", valid = { it in -1..lastStep }) { mutableIntStateOf(if (props.isChecked) lastStep else start) }
    var predictions by rememberWork("predictions") { mutableStateOf(props.answer.assignmentPairs.orEmpty()) }
    var missed by rememberSaveable { mutableStateOf<String?>(null) }
    val asked = if (isAnswering) blockingPause(fields.pauses, predictions, step) else null
    val values = watchedValues(step, fields.trace, fields.watch)
    val missSound = rememberMissSound()
    PracticeProgress(predictions.size, missed != null)

    /** The program goes to its end, so its last values are seen before anything's judged. */
    fun runTo(
        next: Int,
        made: Map<String, String> = predictions,
    ) {
        step = next
        if (isAnswering && next >= lastStep) tracerAnswer(fields.pauses, made)?.let(props.onComplete)
    }

    fun predict(optionId: String) {
        val pause = asked ?: return
        if (props.isLocked) return
        if (!fields.isRightOption(pause.value, optionId)) {
            missed = optionId
            missSound()
            return
        }
        val next = predictions + (pause.index.toString() to optionId)
        missed = null
        predictions = next
        if (blockingPause(fields.pauses, next, step) == null) runTo(step + 1, next)
    }

    ActivityCanvas {
        Box {
            // A question is about the line that comes next, so that's the one lit.
            TracerProgram(
                fields.code,
                fields.language,
                fields.trace
                    .getOrNull(asked?.value?.step?.toInt() ?: step)
                    ?.line
                    ?.toInt(),
                values,
            )
            ActivityAnnouncement(spokenStep(fields.trace.getOrNull(step)?.line, values))
        }
        if (input.isNotEmpty()) TracerInput(input, inputLineStates(input.size, readByStep, step))
        asked?.let { Prediction(it.value, missed, isLocked = props.isLocked) { id -> predict(id) } }
        if (props.isExploring) {
            val isAtEnd = step >= lastStep
            OutlinedButton(
                onClick = { step = if (isAtEnd) start else step + 1 },
                modifier = Modifier.fillMaxWidth(),
                size = ButtonSize.Large,
            ) { Text(stringResource(if (isAtEnd) R.string.activities_code_start_over else R.string.activities_code_next_line)) }
        }
    }

    if (isAnswering && asked == null && step < lastStep) {
        BarAction(
            stringResource(R.string.activities_code_next_line),
            onPress = { runTo(step + 1) },
            plays = true,
            enabled = !props.isLocked,
        )
    }
    if (asked != null && missed != null) BarResult(ToolResult(line = props.lastHint?.let(::AnnotatedString)))
}

/** What the line that just ran left in memory, in words. */
@Composable
private fun spokenStep(
    line: Long?,
    values: List<WatchedValue>,
): String {
    val ran =
        if (line == null) {
            stringResource(R.string.activities_code_before_first_line)
        } else {
            stringResource(R.string.activities_code_line_ran, line.toInt())
        }
    val held =
        values.mapNotNull { item ->
            item.value?.let { stringResource(R.string.activities_code_value_is, item.name, it) }
        }
    return listOf(ran, held.joinToString(", ")).filter(String::isNotEmpty).joinSentences()
}

/** The program and, under its lines, what it holds in memory: a value the last line changed is lit. */
@Composable
private fun TracerProgram(
    code: String,
    language: String,
    currentLine: Int?,
    values: List<WatchedValue>,
) {
    val colors = MaterialTheme.colorScheme
    val current = stringResource(R.string.activities_code_current_line)
    val variables = stringResource(R.string.activities_code_variables)
    ActivityBox {
        CodeListing(
            code,
            language,
            stringResource(R.string.activities_code_code),
            toneOf = { if (it == currentLine) CodeLineTone.Current else CodeLineTone.Plain },
            stateOf = { line -> current.takeIf { line == currentLine } },
            stopPerLine = true,
        )
        HorizontalDivider(Modifier.padding(vertical = 8.dp), color = colors.outlineVariant)
        FlowRow(
            Modifier.fillMaxWidth().semantics { contentDescription = variables },
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            values.forEach { VariableBox(it) }
        }
    }
}

@Composable
private fun VariableBox(item: WatchedValue) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.lg)
    val look =
        when {
            item.changed -> Modifier.background(MaterialTheme.zoonk.vizHighlightSoft).border(1.dp, MaterialTheme.zoonk.vizHighlight, shape)
            item.value == null -> Modifier.dashedBorder(1.dp, colors.outlineVariant, shape)
            else -> Modifier.border(1.dp, colors.outlineVariant, shape)
        }
    Column(
        Modifier
            .widthIn(min = 80.dp)
            .clip(shape)
            .then(look)
            .semantics(mergeDescendants = true) {}
            .padding(horizontal = 10.dp, vertical = 6.dp),
    ) {
        val value =
            MaterialTheme.typography.titleLarge.copy(
                fontFamily = GeistMono,
                fontWeight = FontWeight.SemiBold,
                hyphens = Hyphens.None,
            )
        Text(
            item.name,
            color = colors.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium.copy(fontFamily = GeistMono, hyphens = Hyphens.None),
        )
        if (item.value == null) {
            val empty = stringResource(R.string.activities_code_not_set)
            Text(BLANK, Modifier.semantics { contentDescription = empty }, style = value)
        } else {
            Text(item.value, style = value)
        }
    }
}

private const val BLANK = "\u200B"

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
                        .then(if (state == InputLineState.ReadNow) Modifier.background(MaterialTheme.zoonk.vizHighlightSoft) else Modifier)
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

/** What a line will do, asked before it runs: the right value runs it, and another says so. */
@Composable
private fun Prediction(
    pause: Pause,
    missed: String?,
    isLocked: Boolean,
    onPick: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        RichText(pause.question, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold))
        ActivitySelectGrid(pause.options, label = pause.question, columns = optionColumns(pause)) { option ->
            ActivityTile(
                picked = missed == option.id,
                result = AnswerResult.Wrong.takeIf { missed == option.id },
                onClick = { onPick(option.id) },
                enabled = !isLocked,
                role = Role.RadioButton,
            ) {
                Text(option.text, fontFamily = GeistMono)
            }
        }
    }
}

private fun PlayableLibraryStepActivityContentCodeTracerFields.isRightOption(
    pause: Pause,
    optionId: String,
): Boolean {
    val text =
        pause.options
            .firstOrNull { it.id == optionId }
            ?.text
            .orEmpty()
    return text.jsTrim() == tracedText(pause)
}
