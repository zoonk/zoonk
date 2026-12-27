package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.PickFocusGroup
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.rememberFollowsPick
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.PlayableLibraryStepActivityContentFindErrorFields
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFindErrorValue as FindErrorContent

val findErrorRenderer =
    ActivityRenderer(
        practice =
            PracticeTool(
                isRight = { content, answer -> answer.selectionIds == listOf((content as FindErrorContent).value.fields.errorStepId) },
            ),
        canvas = { FindErrorActivity(it) },
        keyPick = { content, index ->
            (content as FindErrorContent)
                .value.fields.steps
                .getOrNull(index)
                ?.let { selectionAnswer(listOf(it.id)) }
        },
        explain = ActivityExplain { FindErrorExplain(it) },
    )

@Composable
private fun FindErrorActivity(props: ActivityProps) {
    val fields = (props.content as FindErrorContent).value.fields
    val pickedId = props.answer.selectionIds?.firstOrNull()
    val errorId = props.expected.selectionIds?.firstOrNull()
    val isAi = fields.author == PlayableLibraryStepActivityContentFindErrorFields.Author.AI
    ActivityCanvas(gap = 16.dp) {
        if (isAi) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(
                    painterResource(R.drawable.ic_smart_toy),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    stringResource(R.string.activities_find_error_ai_answer),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
        val listLabel = stringResource(if (isAi) R.string.activities_find_error_ai_answer else R.string.activities_find_error_worked)
        PickFocusGroup { followsPick ->
            Box {
                Column(
                    Modifier.selectableGroup().then(followsPick).semantics { contentDescription = listLabel },
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    fields.steps.forEachIndexed { index, step ->
                        val result =
                            when {
                                step.id == errorId -> AnswerResult.Right
                                (props.isChecked || props.missed) && step.id == pickedId -> AnswerResult.Wrong
                                else -> null
                            }
                        StepRow(
                            number = index + 1,
                            text = step.text,
                            struck = result == AnswerResult.Right,
                            picked = step.id == pickedId,
                            result = result,
                            enabled = !props.isLocked,
                            onClick = { props.choose(selectionAnswer(listOf(step.id))) },
                        )
                    }
                }
                if (LocalShowsHand.current) {
                    ToolHand(Modifier.align(Alignment.TopCenter).offset(y = HAND_TOP), HAND_WAY, isChoice = true)
                }
            }
        }
    }
}

private val HAND_TOP = 28.dp

/** Down the steps, so none stands out. */
private val HAND_WAY = DpOffset(0.dp, 56.dp) to DpOffset(0.dp, 108.dp)

@Composable
private fun FindErrorExplain(checked: ActivityChecked) {
    val fields = (checked.content as FindErrorContent).value.fields
    val errorId = checked.expected.selectionIds?.firstOrNull()
    val errorIndex = fields.steps.indexOfFirst { it.id == errorId }
    val body = MaterialTheme.typography.bodyMedium
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!checked.isCorrect && errorIndex >= 0) {
            Text(stringResource(R.string.activities_find_error_wrong_step, errorIndex + 1), style = body)
        }
        fields.steps.getOrNull(errorIndex)?.let { error ->
            Column {
                RichText(
                    error.text,
                    style = body.copy(color = MaterialTheme.colorScheme.onSurfaceVariant, textDecoration = TextDecoration.LineThrough),
                )
                RichText(fields.correction, style = body.copy(color = MaterialTheme.colorScheme.tertiary, fontWeight = FontWeight.Medium))
            }
        }
        RichText(fields.why, style = body.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
    }
}

@Composable
private fun StepRow(
    number: Int,
    text: String,
    struck: Boolean,
    picked: Boolean,
    result: AnswerResult?,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val tone = answerTone(picked, result)
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val verdict =
        when (result) {
            AnswerResult.Right -> stringResource(R.string.activities_find_error_the_wrong_step)
            AnswerResult.Wrong -> stringResource(R.string.activities_find_error_your_pick)
            else -> null
        }

    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .clip(shape)
                .background(if (result == null) MaterialTheme.colorScheme.surface else tone.container)
                .border(tone.border, shape)
                .focusRequester(rememberFollowsPick(picked))
                .selectable(selected = picked, enabled = enabled, role = Role.RadioButton, onClick = onClick)
                .semantics { verdict?.let { stateDescription = it } }
                .padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StepNumber(number, result)
        RichText(
            text,
            Modifier.weight(1f),
            style =
                MaterialTheme.typography.bodyLarge.copy(
                    color = if (struck) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                    textDecoration = if (struck) TextDecoration.LineThrough else null,
                ),
        )
    }
}

@Composable
private fun StepNumber(
    number: Int,
    result: AnswerResult?,
) {
    val colors = MaterialTheme.colorScheme
    val name = stringResource(R.string.activities_find_error_step, number)
    val (container, content) =
        when (result) {
            AnswerResult.Right -> colors.tertiary to colors.onTertiary
            AnswerResult.Wrong -> colors.error to colors.onError
            else -> colors.surfaceContainerHigh to colors.onSurface
        }
    Box(
        Modifier
            .size(28.dp)
            .clip(CircleShape)
            .background(container)
            .clearAndSetSemantics { text = AnnotatedString(name) },
        contentAlignment = Alignment.Center,
    ) {
        when (result) {
            AnswerResult.Right -> Icon(painterResource(R.drawable.ic_check), null, Modifier.size(16.dp), tint = content)
            AnswerResult.Wrong -> Icon(painterResource(R.drawable.ic_close), null, Modifier.size(16.dp), tint = content)
            else -> Text("$number", color = content, style = MaterialTheme.typography.labelMedium.withTabularFigures())
        }
    }
}
