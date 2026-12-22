package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.richtext.FeedbackLine
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.richLine
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentStepSolverFieldsStepsInner
import kotlin.math.abs
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerNumericValue as NumericValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentStepSolverValue as StepSolverContent

private typealias Step = PlayableLibraryStepActivityContentStepSolverFieldsStepsInner

private enum class StepStatus { Done, Current, Later }

val stepSolverRenderer =
    ActivityRenderer(
        badge = { ActivityBadge(R.string.activities_badge_step_by_step, R.drawable.ic_format_list_numbered) },
        canvas = { StepSolverActivity(it) },
    )

@Composable
private fun StepSolverActivity(props: ActivityProps) {
    val content = (props.content as StepSolverContent).value
    if (props.preview) {
        RichText(content.fields.problem, style = MaterialTheme.typography.bodyLarge)
        return
    }
    val steps = content.fields.steps
    val solver = steps.map { step -> SolverStep(step.id, step.choices.firstOrNull { it.isCorrect }?.id) }
    val typed = props.answer as? NumericValue
    var picks by rememberWork("picks") {
        mutableStateOf(
            typed?.value?.operations ?: props.answer.assignmentPairs
                ?.let { picksFromFirst(solver, it) }
                .orEmpty(),
        )
    }
    val current = currentStepIndex(solver, picks)
    val help = LocalPracticeHelp.current
    LaunchedEffect(current, picks) { help?.progress?.invoke(current, !picks[steps.getOrNull(current)?.id].isNullOrEmpty()) }
    val maxValue = steps.maxOf { abs(it.value) }
    val numeric = content.check as? NumericCheckValue
    val target = numeric?.let { it.value.output ?: steps.last().id }
    LaunchedEffect(typed, picks) {
        if (!props.isLocked && typed != null && picks.isNotEmpty() && typed.value.operations != picks) {
            props.onAnswerChange(NumericValue(typed.value.copy(operations = picks)))
        }
    }
    val pick = { stepId: String, choiceId: String ->
        val next = addPick(picks, stepId, choiceId)
        picks = next
        if (numeric == null) props.onAnswerChange(firstPicks(solver, next)?.let(::assignmentAnswer))
    }
    val line = MaterialTheme.colorScheme.outlineVariant
    val stepsLabel = stringResource(R.string.activities_solver_steps)
    val position = stringResource(R.string.activities_solver_step_of, minOf(current + 1, steps.size), steps.size)

    ActivityCanvas(description = position, gap = 16.dp) {
        RichText(content.fields.problem, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium))
        Column(
            Modifier
                .semantics { contentDescription = stepsLabel }
                .drawBehind {
                    val x = if (layoutDirection == LayoutDirection.Rtl) size.width - MARKER.toPx() / 2 else MARKER.toPx() / 2
                    drawLine(line, Offset(x, MARKER.toPx() / 2), Offset(x, size.height - MARKER.toPx() / 2), strokeWidth = 2.dp.toPx())
                },
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            steps.forEachIndexed { index, step ->
                SolverStepRow(
                    index = index,
                    step = step,
                    status =
                        when {
                            index < current -> StepStatus.Done
                            index == current -> StepStatus.Current
                            else -> StepStatus.Later
                        },
                    picks = picks[step.id].orEmpty(),
                    isChecked = props.isChecked,
                    showWork = props.isChecked || step.id != target,
                    isLocked = props.isLocked,
                    maxValue = maxValue,
                    onPick = { pick(step.id, it) },
                )
            }
        }
    }
}

@Composable
private fun SolverStepRow(
    index: Int,
    step: Step,
    status: StepStatus,
    picks: List<String>,
    isChecked: Boolean,
    showWork: Boolean,
    isLocked: Boolean,
    maxValue: Double,
    onPick: (String) -> Unit,
) {
    val correct = step.choices.firstOrNull { it.isCorrect }
    val lastWrong = step.choices.firstOrNull { it.id == picks.lastOrNull() && !it.isCorrect }
    val firstPick = picks.firstOrNull()
    val firstPickWrong = firstPick != null && firstPick != correct?.id

    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        StepMarker(index, status)
        Column(Modifier.weight(1f).padding(top = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val heading = MaterialTheme.typography.bodyLarge
            RichText(
                step.prompt,
                style =
                    if (status == StepStatus.Later) {
                        heading.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        heading.copy(fontWeight = FontWeight.SemiBold)
                    },
            )
            if (status == StepStatus.Done && correct != null) {
                RichText(correct.text, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
            }
            if (status == StepStatus.Current && !isChecked) {
                ActivitySelectGrid(step.choices, label = step.prompt) { choice ->
                    ActivityTile(
                        picked = false,
                        result = AnswerResult.Wrong.takeIf { choice.id in picks },
                        enabled = choice.id !in picks && !isLocked,
                        role = Role.Button,
                        onClick = { onPick(choice.id) },
                    ) { RichText(choice.text) }
                }
            }
            if (status == StepStatus.Current) {
                lastWrong?.let { Verdict(it.reason, right = false) }
            }
            if (status == StepStatus.Done && correct != null) {
                if (showWork) StepWork(step, maxValue)
                Verdict(correct.reason, right = true)
            }
            if (status == StepStatus.Done && firstPickWrong) {
                step.choices.firstOrNull { it.id == firstPick }?.let {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(painterResource(R.drawable.ic_close), null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.error)
                        Text(
                            stringResource(R.string.activities_solver_first_pick, it.text),
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StepMarker(
    index: Int,
    status: StepStatus,
) {
    val colors = MaterialTheme.colorScheme
    val modifier = Modifier.size(MARKER).clip(CircleShape).clearAndSetSemantics {}
    val number = @Composable { color: Color ->
        Text("${index + 1}", color = color, style = MaterialTheme.typography.labelLarge.withTabularFigures())
    }
    when (status) {
        StepStatus.Done -> {
            Box(modifier.background(colors.tertiary), contentAlignment = Alignment.Center) {
                Icon(
                    painterResource(R.drawable.ic_check),
                    null,
                    Modifier.size(16.dp),
                    tint = colors.onTertiary,
                )
            }
        }

        StepStatus.Current -> {
            Box(modifier.background(colors.primary), contentAlignment = Alignment.Center) { number(colors.onPrimary) }
        }

        StepStatus.Later -> {
            Box(
                modifier.background(colors.surface).dashedBorder(2.dp, colors.outlineVariant, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                number(colors.onSurfaceVariant)
            }
        }
    }
}

/** The step's value as a bar and as math. */
@Composable
private fun StepWork(
    step: Step,
    maxValue: Double,
) {
    val locale = currentLocale()
    val accent = MaterialTheme.zoonk.vizAccent
    val share = if (maxValue == 0.0) BAR_MIN else maxOf(abs(step.value) / maxValue, BAR_MIN)

    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(ZoonkRadius.xl))
            .background(MaterialTheme.colorScheme.surfaceContainerHigh)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            Modifier.clearAndSetSemantics {},
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(Modifier.weight(1f, fill = false)) {
                Box(
                    Modifier
                        .fillMaxWidth(
                            share.toFloat(),
                        ).height(28.dp)
                        .clip(RoundedCornerShape(ZoonkRadius.md))
                        .background(accent.copy(alpha = SOFT)),
                )
            }
            Text(
                formatAmount(step.value, locale, step.unit),
                color = accent,
                style =
                    MaterialTheme.typography.labelLarge
                        .withTabularFigures()
                        .copy(fontWeight = FontWeight.SemiBold),
            )
        }
        RichText(step.math, style = MaterialTheme.typography.bodyMedium.withTabularFigures())
    }
}

@Composable
private fun Verdict(
    reason: String,
    right: Boolean,
) {
    val color = if (right) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.error
    FeedbackLine(
        if (right) R.string.activities_solver_right else R.string.activities_solver_not_quite,
        richLine(reason),
        label = SpanStyle(color = color, fontWeight = FontWeight.SemiBold),
        modifier = if (right) Modifier else Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        style = MaterialTheme.typography.bodyMedium,
    )
}

private val MARKER = 32.dp
private const val BAR_MIN = 0.04
private const val SOFT = 0.16f
