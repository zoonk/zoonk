package com.zoonk.android.feature.brands

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.lessonCount
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MarkedLine
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.scaffold.DETAIL_GAP
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.BrandOpeningLine
import com.zoonk.api.models.BrandOpeningSection
import java.util.UUID

/** Main's `JobSections`: what a posting says, always in one order. [known] is what the learner already learned here, theirs alone. */
@Composable
internal fun JobSections(
    sections: List<BrandOpeningSection>,
    known: Set<UUID>,
) {
    val marked = sections.find { section -> section.lines.any { it.id in known } }?.kind

    Column(verticalArrangement = Arrangement.spacedBy(DETAIL_GAP)) {
        sections.forEach { section ->
            val title = section.kind.title() ?: return@forEach
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    WholeWordsText(title, MaterialTheme.typography.titleLarge, Modifier.weight(1f).semantics { heading() })
                    if (section.kind == marked) LearnedHere()
                }
                when (section.kind) {
                    BrandOpeningSection.Kind.ABOUT, BrandOpeningSection.Kind.COMPANY -> Paragraphs(section.lines)
                    BrandOpeningSection.Kind.ASKS, BrandOpeningSection.Kind.PLUS -> Requirements(section.lines, known)
                    BrandOpeningSection.Kind.STEPS -> Lines(section.lines, isOrdered = true)
                    else -> Lines(section.lines)
                }
            }
        }
    }
}

/** Null for a part of a posting this build doesn't know, which is left out. */
@Composable
private fun BrandOpeningSection.Kind.title(): String? =
    when (this) {
        BrandOpeningSection.Kind.ABOUT -> R.string.brands_job_about
        BrandOpeningSection.Kind.DOES -> R.string.brands_job_does
        BrandOpeningSection.Kind.ASKS -> R.string.brands_job_asks
        BrandOpeningSection.Kind.PLUS -> R.string.brands_job_plus
        BrandOpeningSection.Kind.OFFERS -> R.string.brands_job_offers
        BrandOpeningSection.Kind.STEPS -> R.string.brands_job_steps
        BrandOpeningSection.Kind.COMPANY -> R.string.brands_job_company
        BrandOpeningSection.Kind.UNKNOWN_DEFAULT_OPEN_API -> null
    }?.let { stringResource(it) }

/** What the checks under it mean. TalkBack hears it on each checked line instead. */
@Composable
private fun LearnedHere() =
    Row(
        Modifier.clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        StatusMark(MarkStatus.Done)
        Text(
            stringResource(R.string.brands_job_learned),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.compact,
        )
    }

@Composable
private fun Paragraphs(lines: List<BrandOpeningLine>) =
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        lines.runs().forEach { run ->
            if (run.first().isListItem) Lines(run) else ReadingText(run.first().text, style = MaterialTheme.typography.bodyLarge)
        }
    }

/** Each run of lines that was a list stays one, between the paragraphs around it. */
private fun List<BrandOpeningLine>.runs(): List<List<BrandOpeningLine>> =
    fold(emptyList()) { runs, line ->
        val last = runs.lastOrNull()
        if (line.isListItem && last?.last()?.isListItem == true) runs.dropLast(1) + listOf(last + line) else runs + listOf(listOf(line))
    }

@Composable
private fun Lines(
    lines: List<BrandOpeningLine>,
    isOrdered: Boolean = false,
) {
    val style = MaterialTheme.typography.bodyLarge
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        lines.forEachIndexed { index, line ->
            MarkedLine(style, mark = { if (isOrdered) RowNumber(index) else Dot() }) { ReadingText(line.text, style = style) }
        }
    }
}

@Composable
private fun Dot() =
    Box(Modifier.size(6.dp * glyphScale()).background(MaterialTheme.colorScheme.onSurface.copy(alpha = DOT_ALPHA), CircleShape))

/** Each requirement with what's the learner's own at its ends: a check, or the lessons that teach it. */
@Composable
private fun Requirements(
    lines: List<BrandOpeningLine>,
    known: Set<UUID>,
) {
    val style = MaterialTheme.typography.bodyLarge
    val learned = stringResource(R.string.brands_job_learned)
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        lines.forEachIndexed { index, line ->
            val isKnown = line.id in known
            if (index > 0) ListDivider()
            ListRow(
                headline = { ReadingText(line.text, style = style) },
                headlineStyle = style,
                // Kept where nothing's learned, so every line starts on one edge and a check moves none when it arrives.
                leading = { if (isKnown) StatusMark(MarkStatus.Done, contentDescription = learned) else Box(Modifier) },
                meta = if (!isKnown && line.lessons > 0) ({ Text(lessonCount(line.lessons.toInt())) }) else null,
            )
        }
    }
}

private const val DOT_ALPHA = 0.25f
