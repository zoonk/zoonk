package com.zoonk.android.feature.memory

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.tutor.CONFLICT
import com.zoonk.android.ui.components.BusyContent
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.richtext.feedbackText
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MemoryChangeReference
import java.util.UUID

/** One change to memory: the fact it added ([statement]) and the one it replaced or removed. */
data class MemoryChangeShown(
    val factId: UUID?,
    val statement: String?,
    val previousFactId: UUID?,
    val previousStatement: String?,
) {
    val reference: MemoryChangeReference get() = MemoryChangeReference(factId, previousFactId)
}

/** Where an Undo of a memory change stands: [Changed] means memory changed since; after [Failed] it can be tried again. */
enum class MemoryUndo {
    Offered,
    Undoing,
    Undone,
    Changed,
    Failed,
    ;

    /** Whether a tap on Undo starts one. */
    val canUndo: Boolean get() = this == Offered || this == Failed
}

/** What an Undo's answer leaves: only the API's conflict means it can't be undone anymore. */
internal fun MutationResult<Unit>.memoryUndo(): MemoryUndo =
    when (this) {
        is MutationResult.Done -> MemoryUndo.Undone
        is MutationResult.Failed -> if (status == CONFLICT) MemoryUndo.Changed else MemoryUndo.Failed
        MutationResult.Obsolete -> MemoryUndo.Offered
    }

/**
 * Main's "Memory updated" line wherever Zoonk learns or forgets something (the tutor, the memory page): the memory
 * mark, then one sentence with what changed and Undo at its end. The screen's view model runs the Undo, so leaving the
 * line doesn't cancel it.
 */
@Composable
fun MemoryUpdated(
    changes: List<MemoryChangeShown>,
    undo: MemoryUndo,
    onUndo: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val first = changes.firstOrNull() ?: return
    val style = MaterialTheme.zoonkType.compact
    val line = with(LocalDensity.current) { style.lineHeight.toDp() }

    Row(
        modifier = modifier.semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // The mark stays on the sentence's first line, however many it takes.
        Box(Modifier.height(line), contentAlignment = Alignment.Center) {
            MarkIcon(R.drawable.ic_psychology, size = MARK_SIZE, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        val busy = undo == MemoryUndo.Undoing
        Text(
            text = memoryLine(first, changes.size - 1, undo, onUndo),
            modifier = Modifier.weight(1f),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            inlineContent = if (busy) busyUndo(style) else emptyMap(),
            style = style,
        )
    }
}

@Composable
private fun memoryLine(
    first: MemoryChangeShown,
    more: Int,
    undo: MemoryUndo,
    onUndo: () -> Unit,
): AnnotatedString {
    val error = SpanStyle(color = MaterialTheme.colorScheme.error)
    val strong = MaterialTheme.colorScheme.onSurface

    return when (undo) {
        MemoryUndo.Undone -> {
            AnnotatedString(stringResource(R.string.memory_change_undone))
        }

        MemoryUndo.Changed -> {
            AnnotatedString(stringResource(R.string.memory_undo_failed), error)
        }

        MemoryUndo.Offered, MemoryUndo.Undoing, MemoryUndo.Failed -> {
            val extra = if (more > 0) pluralStringResource(R.plurals.memory_updated_more, more, more) else null
            val undoLabel = stringResource(R.string.memory_undo)
            val retry = stringResource(R.string.memory_undo_retry)

            val change =
                buildAnnotatedString {
                    first.statement?.let { append("\u2068$it\u2069") }
                    first.previousStatement?.let {
                        if (first.statement != null) append(" ")
                        withStyle(SpanStyle(textDecoration = TextDecoration.LineThrough)) { append("\u2068$it\u2069") }
                    }
                }
            val line = feedbackText(R.string.memory_updated, SpokenText(change), SpanStyle(color = strong, fontWeight = FontWeight.Medium))
            buildAnnotatedString {
                append(line.text)
                extra?.let { append(" $it") }
                // Undo ends the sentence, as main's: "Memory updated: Works in the morning · Undo".
                append(" · ")
                if (undo == MemoryUndo.Undoing) {
                    appendInlineContent(BUSY_UNDO, undoLabel)
                } else {
                    withStyle(SpanStyle(color = strong)) { append(statusLink(undoLabel, onUndo)) }
                }
                if (undo == MemoryUndo.Failed) {
                    append("\n")
                    withStyle(error) { append(retry) }
                }
            }
        }
    }
}

/** Undo while it runs: the spinner over its words' place, so the line keeps its size and its wrapping. */
@Composable
private fun busyUndo(style: TextStyle): Map<String, InlineTextContent> {
    val label = stringResource(R.string.memory_undo)
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val size = remember(label, style, density) { measurer.measure(label, style.copy(fontWeight = FontWeight.Medium)).size }
    val placeholder =
        with(density) { Placeholder(size.width.toSp(), size.height.toSp(), PlaceholderVerticalAlign.TextCenter) }

    return mapOf(BUSY_UNDO to InlineTextContent(placeholder) { BusyContent(busy = true) { Box(Modifier.fillMaxSize()) } })
}

private const val BUSY_UNDO = "busy-undo"

/** Main's `size-3.5` mark. */
private val MARK_SIZE = 14.dp
