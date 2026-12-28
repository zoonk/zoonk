package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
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
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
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

val shortWritingRenderer =
    ActivityRenderer(
        canvas = { ShortWriting(it) },
        practice =
            PracticeTool(
                read = { task, answer -> (task.content as Writing).value.fields.progress(answer.assignmentPairs.orEmpty()) },
                retry = { _, answer -> answer },
            ),
    )

/** Main's `ShortWritingActivity`: a text to write for somebody. Once sent it stays where it was written, its words marked. */
@Composable
private fun ShortWriting(props: ActivityProps) {
    val fields = (props.content as Writing).value.fields
    val pairs = props.answer.assignmentPairs.orEmpty()
    val feedback = (props.readings as? WritingResult)?.value?.feedback
    val isStrength = feedback?.kind == Kind.STRENGTH
    val edits = mutableMapOf<String, String>()

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        fields.parts.forEach { part ->
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                part.original?.let { Original(it) }
                Text(part.label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                if (props.isChecked) {
                    SentText(markedWords(pairs[part.id].orEmpty(), feedback?.quote, isStrength))
                } else {
                    val state = rememberTextFieldState(pairs[part.id].orEmpty())
                    val text = state.text.toString()
                    if (text != pairs[part.id].orEmpty()) edits[part.id] = text
                    OutlinedTextField(
                        state,
                        Modifier.fillMaxWidth().semantics { contentDescription = part.label },
                        enabled = !props.isLocked,
                        maxLength = WRITING_LIMIT,
                        lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = WRITING_LINES),
                    )
                }
            }
        }
        if (fields.parts.all { !pairs[it.id].isNullOrBlank() } && !props.isChecked && !fields.progress(pairs).ready) {
            Text(
                stringResource(R.string.player_in_your_own_words),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
    if (edits.isNotEmpty() && !props.isLocked) SideEffect { props.onAnswerChange(assignmentAnswer(pairs + edits)) }
    if (props.isChecked) BarResult(writingResult(feedback?.explanation, isStrength, fields.parts.joinToString("\n\n") { it.sample }))
}

/** The message to fix, struck through in the bubble it was sent in. */
@Composable
private fun Original(text: String) {
    Text(
        text,
        Modifier
            .background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(ZoonkRadius.xl))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textDecoration = TextDecoration.LineThrough,
        style = MaterialTheme.typography.bodyLarge,
    )
}

/** What they sent, in the room the field had, so a check moves nothing. */
@Composable
private fun SentText(text: AnnotatedString) {
    Box(
        Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(ZoonkRadius.xl))
            .padding(horizontal = 16.dp, vertical = 12.dp),
    ) { Text(text, style = MaterialTheme.typography.bodyLarge, minLines = WRITING_LINES) }
}

private const val WRITING_LINES = 3
