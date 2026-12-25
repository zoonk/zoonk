package com.zoonk.android.feature.guide

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.sorting.processIcon
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GuideFacts
import com.zoonk.api.models.GuidePartState
import com.zoonk.api.models.GuideRow
import com.zoonk.api.models.GuideRows
import com.zoonk.api.models.GuideScreen

/** One case as a short record, so two cases differ where the eye can see it. */
@Composable
internal fun FactsBlock(block: GuideFacts) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        block.facts.forEachIndexed { index, fact ->
            if (index > 0) HorizontalDivider()
            val look =
                when (fact.state) {
                    GuidePartState.DONE -> PartLook.settled().copy(ink = MaterialTheme.colorScheme.onSurface)
                    GuidePartState.NOW -> PartLook.lit()
                    GuidePartState.WRONG -> PartLook.wrong()
                    else -> PartLook()
                }
            val quiet = fact.state == GuidePartState.PLAIN
            FlowRow(
                Modifier
                    .fillMaxWidth()
                    .litPart(fact.state)
                    .background(look.fill)
                    .alpha(fact.state.alpha)
                    .padding(16.dp)
                    .semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                RichInlineText(
                    fact.label,
                    Modifier.padding(end = 16.dp),
                    style =
                        MaterialTheme.zoonkType.lessonText.copy(
                            color = if (quiet) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                            lineHeight = FACT_LINE,
                        ),
                )
                RichInlineText(
                    fact.value,
                    Modifier.weight(1f),
                    style =
                        MaterialTheme.zoonkType.lessonText.copy(
                            fontWeight = FontWeight.SemiBold,
                            lineHeight = FACT_LINE,
                            textAlign = TextAlign.End,
                        ),
                )
            }
        }
    }
}

private val FACT_LINE = 24.sp

/** Up to this many characters, a text that is the whole drawing is drawn large. */
internal const val SHORT_TEXT = 48

/** Things one after another: a sequence being put together, a line of reasoning, lines to choose from. */
@Composable
internal fun RowsBlock(
    block: GuideRows,
    later: List<GuideRows>,
    taps: BlockTaps,
) {
    val lone =
        block.rows
            .singleOrNull()
            ?.text
            ?.takeIf { block.join == GuideRows.Join.NONE && later.all { it.rows.size <= 1 } }
    if (lone != null) {
        val style = if (lone.length <= SHORT_TEXT) MaterialTheme.typography.headlineSmall else MaterialTheme.zoonkType.lessonText
        RichInlineText(lone, Modifier.fillMaxWidth(), style = style)
        return
    }

    Column(
        Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        block.rows.forEachIndexed { index, row ->
            if (block.join == GuideRows.Join.ARROW && index > 0) {
                Icon(
                    painterResource(R.drawable.ic_arrow_downward),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            val others = later.mapNotNull { next -> next.rows.find { it.id == row.id } }
            GuideRowCard(row, others, number = (index + 1).takeIf { block.join == GuideRows.Join.NUMBER }, taps)
        }
    }
}

@Composable
private fun GuideRowCard(
    row: GuideRow,
    later: List<GuideRow>,
    number: Int?,
    taps: BlockTaps,
) {
    val state = taps.stateOf(row.id, row.state)
    // Only what this turn's presses found: a row core sends as done was settled before it.
    val isFound = row.id in taps.found
    val look =
        when {
            isFound -> PartLook.settled()
            state == GuidePartState.NOW -> PartLook.open()
            state == GuidePartState.WRONG -> PartLook.wrong()
            else -> PartLook()
        }
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    OutlinedCard(Modifier.fillMaxWidth().alpha(state.alpha)) {
        Row(
            Modifier
                .fillMaxWidth()
                .litPart(state)
                .partState(state)
                .guidePart(row.id, taps, look, shape)
                .heightIn(min = ROW_HEIGHT)
                .padding(horizontal = 14.dp, vertical = 12.dp)
                .semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            number?.let { RowNumber(it, isNow = state == GuidePartState.NOW) }
            row.icon?.value?.let { processIcon(it) }?.let {
                Icon(painterResource(it), null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Room(later, held = { RowWords(it) }, Modifier.weight(1f)) { RowWords(row, look.ink) }
        }
    }
}

@Composable
private fun RowWords(
    row: GuideRow,
    ink: Color = Color.Unspecified,
) {
    Column {
        row.text?.let { RichInlineText(it, style = MaterialTheme.typography.bodyLarge.copy(color = ink)) }
        row.note?.let {
            RichInlineText(
                it,
                style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
            )
        }
    }
}

@Composable
private fun RowNumber(
    number: Int,
    isNow: Boolean,
) {
    val colors = MaterialTheme.colorScheme
    Box(
        Modifier
            .background(if (isNow) MaterialTheme.zoonk.vizAccentSoft else colors.surfaceContainerHigh, CircleShape)
            .sizeIn(minWidth = 24.dp, minHeight = 24.dp)
            .padding(horizontal = 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            formatNumber(number.toDouble(), currentLocale()),
            color = if (isNow) MaterialTheme.zoonk.vizAccentText else colors.onSurface,
            fontWeight = FontWeight.SemiBold,
            style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
        )
    }
}

private val ROW_HEIGHT = 52.dp

/** What the person using a program sees, apart from its code. */
@Composable
internal fun ScreenBlock(block: GuideScreen) {
    Column(
        Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(ZoonkRadius.xl))
            .heightIn(min = SCREEN_HEIGHT)
            .padding(horizontal = 14.dp, vertical = 10.dp)
            .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
    ) {
        block.label?.let {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
        }
        val style = MaterialTheme.typography.bodyLarge.copy(lineHeight = 28.sp)
        block.lines.forEach { Text(it, style = style) }
    }
}

private val SCREEN_HEIGHT = 108.dp
