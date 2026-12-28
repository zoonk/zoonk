package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.engine.explanationsAfter
import com.zoonk.android.feature.player.engine.isDrawnBoard
import com.zoonk.android.feature.player.engine.recap
import com.zoonk.android.feature.player.engine.recapMark
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.WorkedExampleStepContent
import com.zoonk.android.feature.player.steps.GrammarTipSteps
import com.zoonk.android.feature.player.steps.LessonStepVisual
import com.zoonk.android.feature.player.steps.TipScale
import com.zoonk.android.ui.code.CodeBlock
import com.zoonk.android.ui.code.isProgramOutputLanguage
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NumberedLine
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.isBlankWords
import com.zoonk.android.ui.richtext.MathText
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.readWholeCodeFence

/** A drawn board has the lesson's own endings on it, so it needs no other way back to them. */
internal fun LessonPlayerState.screenRecap(): LessonStep? =
    recap()?.takeIf { explanationsAfter().isEmpty() && currentStep?.isDrawnBoard != true }

/**
 * Main's "From the lesson" under a question: the explanation it sits next to, folded, until the question is checked; then
 * Explain holds it ([LessonRecapSection]).
 */
@Composable
internal fun LessonRecap(
    state: LessonPlayerState,
    screen: LessonScreen,
    expanded: Boolean,
    onExpandedChange: (Boolean) -> Unit,
) {
    if (screen.step == null || state.phase == LessonPhase.Feedback) return
    val recap = remember(state) { state.screenRecap() } ?: return
    val title = recap.recapTitle

    DisclosureRow(
        title = stringResource(R.string.player_from_the_lesson),
        expanded = expanded,
        onExpandedChange = onExpandedChange,
        leading = { MarkIcon(R.drawable.ic_text_quote) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        // As listRowDescription decides for a row's description: a blank title shows no line.
        supporting = title?.takeUnless(::isBlankWords)?.let { { RichInlineText(it) } },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { RecapBody(recap, mark = null) }
    }
}

@Composable
internal fun LessonRecapSection(
    state: LessonPlayerState,
    screen: LessonScreen,
) {
    val step = screen.step ?: return
    val recap = remember(state) { state.screenRecap() } ?: return
    val mark = if (state.showsMiss(screen)) step.recapMark(recap) else null

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionLabel(stringResource(R.string.player_from_the_lesson))
        recap.recapTitle?.let { title ->
            RichText(
                text = title,
                modifier = Modifier.semantics { heading() },
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
            )
        }
        RecapBody(recap, mark)
    }
}

private val LessonStep.recapTitle: String?
    get() =
        when (val content = content) {
            is StepContent.Explanation -> content.content.title
            is StepContent.WorkedExample -> content.content.title
            else -> null
        }

@Composable
private fun RecapBody(
    recap: LessonStep,
    mark: String?,
) {
    val style = MaterialTheme.typography.bodyMedium

    when (val content = recap.content) {
        is StepContent.Explanation -> {
            val tip = content.content.tip
            if (tip != null) {
                GrammarTipSteps(tip.language, tip.steps, scale = TipScale.Row)
            } else {
                RichText(text = content.content.text, mark = mark, style = style)
            }
            LessonStepVisual(content.content.visual)
        }

        is StepContent.WorkedExample -> {
            WorkedExampleRecap(content.content, mark)
        }

        else -> {}
    }
}

@Composable
private fun WorkedExampleRecap(
    worked: WorkedExampleStepContent,
    mark: String?,
) {
    val style = MaterialTheme.typography.bodyMedium
    val stepsLabel = stringResource(R.string.player_worked_example_steps)
    val output = remember(worked.result) { readWholeCodeFence(worked.result)?.takeIf { isProgramOutputLanguage(it.language) } }

    RichText(text = worked.problem, mark = mark, style = style)

    Column(Modifier.semantics { contentDescription = stepsLabel }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        worked.steps.forEachIndexed { index, line ->
            NumberedLine(index + 1, small = true) {
                RichText(text = line.text, mark = mark, style = style)
                line.math?.let { MathText(it) }
            }
        }
    }

    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            stringResource(R.string.player_worked_example_result),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = style.copy(fontWeight = FontWeight.Medium),
        )
        if (output == null) {
            RichInlineText(text = worked.result, mark = mark, style = style)
        } else {
            CodeBlock(output.code, output.language)
        }
    }

    LessonStepVisual(worked.visual)
}

/** Main's miss: a checked answer shown wrong, never a hook's guess. */
fun LessonPlayerState.showsMiss(screen: LessonScreen): Boolean {
    val step = screen.step ?: return false
    val result = results[step.id]
    return phase == LessonPhase.Feedback && result != null && result.checked && !result.isCorrect && step.content.kind != StepKind.Hook
}
