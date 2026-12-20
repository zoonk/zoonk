package com.zoonk.android.feature.activities

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.ActivityReadingsShortWritingFeedback
import com.zoonk.api.models.ActivityReadingsShortWritingFeedback.Kind
import java.text.Normalizer
import com.zoonk.api.models.ActivityReadings.ActivityReadingsShortWritingValue as WritingResult
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentShortWritingValue as Writing
import com.zoonk.api.models.PlayableLibraryStepActivityContentShortWritingFields as Fields

private const val WRITING_LIMIT = 240
private val punctuation = Regex("[^\\p{L}\\p{N}]")
private val attempt = Regex("\\p{L}[\\p{L}\\p{N}]")

private fun String.writingKey() = Normalizer.normalize(this, Normalizer.Form.NFKC).lowercase().replace(punctuation, "")

private fun Fields.progress(pairs: Map<String, String>): PracticeReading {
    val sources = listOf(situation) + parts.map { it.original.orEmpty() }
    val copied =
        (sources + sources.joinToString(" "))
            .flatMap {
                listOf(it) + it.split('.', '!', '?', '。', '！', '？', '\n')
            }.map { it.writingKey() }
            .toSet()
    val remaining =
        parts.size -
            parts
                .map { pairs[it.id].orEmpty().writingKey() }
                .filter { attempt.containsMatchIn(it) && it !in copied }
                .distinct()
                .size
    val valid = pairs.size == parts.size && pairs.values.all { it.length <= WRITING_LIMIT }
    return PracticeReading(valid && remaining == 0, remaining.toDouble())
}

private val ActivityProps.feedback get() = (readings as? WritingResult)?.value?.feedback

val shortWritingRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { ShortWriting(it) },
        practice =
            PracticeTool(
                preview = { true },
                read = { task, answer -> (task.content as Writing).value.fields.progress(answer.assignmentPairs.orEmpty()) },
                retry = { _, answer -> answer },
                title = { stringResource(R.string.player_worked_example_result) },
                feedback = { props, explanation ->
                    val feedback = props.feedback
                    if (feedback != null) {
                        Text(feedback.explanation, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.bodyLarge)
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Caption(stringResource(R.string.player_example))
                            (props.content as Writing)
                                .value.fields.parts
                                .forEach { Text(it.sample, style = MaterialTheme.typography.bodyLarge) }
                        }
                        explanation()
                    }
                },
            ),
    )

@Composable
private fun Caption(
    text: String,
    modifier: Modifier = Modifier,
) {
    Text(text, modifier, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

@Composable
private fun ShortWriting(props: ActivityProps) {
    val fields = (props.content as Writing).value.fields
    val pairs = props.answer.assignmentPairs.orEmpty()
    if (props.isChecked) {
        Comparison(fields, pairs, props.feedback)
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(fields.situation, style = MaterialTheme.typography.bodyLarge)
        val shown = fields.parts.filter { !props.preview || it.original != null }
        if (shown.isEmpty()) return@Column
        Column {
            HorizontalDivider()
            val edits = mutableMapOf<String, String>()
            shown.forEach { part ->
                Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Caption(part.label)
                    part.original?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
                    if (!props.preview) {
                        val state = rememberTextFieldState(pairs[part.id].orEmpty())
                        val text = state.text.toString()
                        if (text != pairs[part.id].orEmpty()) edits[part.id] = text
                        OutlinedTextField(
                            state,
                            Modifier.fillMaxWidth().semantics { contentDescription = part.label },
                            enabled = !props.isLocked,
                            maxLength = WRITING_LIMIT,
                        )
                    }
                }
                HorizontalDivider()
            }
            if (edits.isNotEmpty() && !props.isLocked) SideEffect { props.onAnswerChange(assignmentAnswer(pairs + edits)) }
        }
        if (!props.preview && fields.parts.all { !pairs[it.id].isNullOrBlank() } && !fields.progress(pairs).ready) {
            Caption(stringResource(R.string.player_in_your_own_words), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        }
    }
}

@Composable
private fun Comparison(
    fields: Fields,
    pairs: Map<String, String>,
    feedback: ActivityReadingsShortWritingFeedback?,
) {
    val rewrite = fields.parts.any { it.original != null }
    Column {
        if (rewrite) {
            Row(Modifier.padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Caption(stringResource(R.string.activities_geometry_line_before), Modifier.weight(1f))
                Caption(stringResource(R.string.player_your_answer), Modifier.weight(1f))
            }
        }
        HorizontalDivider()
        fields.parts.forEach { part ->
            val text = pairs[part.id].orEmpty()
            val quote = feedback?.quote
            val start = quote?.let { text.indexOf(it) } ?: -1
            val kind = feedback?.kind.takeIf { start >= 0 }
            val tone =
                when (kind) {
                    Kind.STRENGTH -> MaterialTheme.colorScheme.tertiary
                    Kind.CONFLICT -> MaterialTheme.zoonk.destructive
                    else -> MaterialTheme.zoonk.warning
                }
            val mark =
                when (kind) {
                    Kind.STRENGTH -> "✓ "
                    Kind.CONFLICT -> "✕ "
                    else -> ""
                }
            val label =
                when (kind) {
                    Kind.STRENGTH -> stringResource(R.string.player_correction_right)
                    Kind.CONFLICT -> stringResource(R.string.player_language_incorrect)
                    else -> null
                }
            val description =
                if (label == null) {
                    Modifier
                } else {
                    Modifier.semantics {
                        contentDescription = text.replaceRange(start, start, "$label. ")
                    }
                }
            val answer =
                buildAnnotatedString {
                    if (start >= 0 && quote != null) {
                        append(text.substring(0, start))
                        append(mark)
                        append(text.substring(start))
                        val end = start + mark.length + quote.length
                        addStyle(SpanStyle(background = tone.copy(alpha = 0.15f), textDecoration = TextDecoration.Underline), start, end)
                        if (mark.isNotEmpty()) addStyle(SpanStyle(color = tone), start, start + mark.length)
                    } else {
                        append(text)
                    }
                }
            val style = MaterialTheme.typography.bodyLarge
            if (!rewrite && fields.parts.size == 1) {
                Column(Modifier.padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Caption(part.label)
                    Text(answer, description, fontWeight = FontWeight.Medium, style = style)
                }
            } else {
                Row(Modifier.padding(vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text(
                        part.original ?: part.label,
                        Modifier.weight(1f),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = style,
                    )
                    Text(answer, description.weight(1f), fontWeight = FontWeight.Medium, style = style)
                }
            }
            HorizontalDivider()
        }
    }
}
