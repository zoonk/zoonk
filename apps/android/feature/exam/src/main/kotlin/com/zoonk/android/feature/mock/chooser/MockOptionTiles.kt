package com.zoonk.android.feature.mock.chooser

import android.icu.text.BreakIterator
import android.icu.util.ULocale
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.keyboardRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import java.util.Locale

@Immutable
internal data class MockTile(
    val key: String,
    val label: String,
    val day: String?,
    val lastPercent: Int?,
    val limit: String?,
    /** False for a mock of written parts alone, whose grade is no share of right answers. */
    val scored: Boolean,
)

/** [spanLast] gives a lone last tile its whole row where the tiles sit two abreast, as the one mock that is all the others. */
@Composable
internal fun MockTiles(
    tiles: List<MockTile>,
    picked: String?,
    onEnter: () -> Unit,
    spanLast: Boolean = false,
    onPick: (String) -> Unit,
) {
    val needs = rememberTileNeeds(tiles)
    val widestWord = needs.values.maxOfOrNull { it.word } ?: 0.dp

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val width = maxWidth
        val most =
            when {
                width >= FOUR_ABREAST -> 4
                width >= THREE_ABREAST -> 3
                else -> 2
            }
        // At large text sizes fewer tiles share a row, so no name breaks inside a word.
        val columns = (most downTo 1).first { it == 1 || nameRoom(width, it) >= widestWord }
        Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(TILE_GAP)) {
            tiles.chunked(columns).forEach { row ->
                val whole = spanLast && columns == 2 && row.size == 1
                val room = nameRoom(width, if (whole) 1 else columns)
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(TILE_GAP)) {
                    row.forEach { tile ->
                        val need = needs.getValue(tile.key)
                        MockTileView(
                            tile,
                            selected = tile.key == picked,
                            percentBeside = room - need.percent >= need.word,
                            modifier = Modifier.weight(1f).fillMaxHeight(),
                            onEnter = onEnter,
                        ) { onPick(tile.key) }
                    }
                    if (!whole) repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

private fun nameRoom(
    width: Dp,
    columns: Int,
): Dp = (width - TILE_GAP * (columns - 1)) / columns - TILE_PADDING * 2

private class TileNeed(
    val word: Dp,
    val percent: Dp,
)

/** Each tile's widest stretch of its name a line can't break inside, and its percent's width with its gap. */
@Composable
private fun rememberTileNeeds(tiles: List<MockTile>): Map<String, TileNeed> {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val locale = currentLocale()
    val nameStyle = MaterialTheme.typography.titleSmall
    val percentStyle = percentStyle()
    return remember(tiles, measurer, density, locale, nameStyle, percentStyle) {
        val width = { text: String, style: TextStyle ->
            with(density) {
                measurer
                    .measure(text, style, softWrap = false)
                    .size.width
                    .toDp()
            }
        }
        tiles.associate { tile ->
            tile.key to
                TileNeed(
                    word = unbreakable(tile.label, locale).maxOfOrNull { width(it, nameStyle) } ?: 0.dp,
                    percent = tile.lastPercent?.let { width(percentText(it, locale), percentStyle) + NAME_GAP } ?: 0.dp,
                )
        }
    }
}

/** Korean wraps only between words here; ICU's line breaks would allow it between syllables. */
private fun unbreakable(
    text: String,
    locale: Locale,
): List<String> {
    if (locale.language == "ko") return text.split(' ')
    val breaks = BreakIterator.getLineInstance(ULocale.forLocale(locale)).apply { setText(text) }
    val parts = mutableListOf<String>()
    var start = breaks.first()
    var end = breaks.next()
    while (end != BreakIterator.DONE) {
        parts += text.substring(start, end).trim()
        start = end
        end = breaks.next()
    }
    return parts
}

private fun percentText(
    percent: Int,
    locale: Locale,
): String = formatPercent(percent / PERCENT.toDouble(), locale)

@Composable
private fun percentStyle(): TextStyle = MaterialTheme.zoonkType.data.withTabularFigures()

@Composable
private fun MockTileView(
    tile: MockTile,
    selected: Boolean,
    percentBeside: Boolean,
    modifier: Modifier,
    onEnter: () -> Unit,
    onClick: () -> Unit,
) {
    val shape = MaterialTheme.shapes.large
    val colors = MaterialTheme.colorScheme
    val fill = if (selected) MaterialTheme.zoonk.selectedTint else colors.surfaceVariant.copy(alpha = QUIET_FILL)

    Column(
        modifier
            .heightIn(min = TILE_MIN_HEIGHT)
            .keyboardRing(shape)
            .clip(shape)
            .background(fill)
            .then(if (selected) Modifier.border(PICKED_RING, colors.onSurface, shape) else Modifier)
            .onPreviewKeyEvent { event -> enterTakes(event, if (selected) onEnter else onClick) }
            .selectable(selected = selected, role = Role.RadioButton, onClick = onClick)
            .padding(TILE_PADDING),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            if (percentBeside) {
                Row(horizontalArrangement = Arrangement.spacedBy(NAME_GAP)) {
                    Text(tile.label, Modifier.weight(1f).alignByBaseline(), style = MaterialTheme.typography.titleSmall)
                    tile.lastPercent?.let { LastPercent(it, Modifier.alignByBaseline()) }
                }
            } else {
                Text(tile.label, style = MaterialTheme.typography.titleSmall)
                tile.lastPercent?.let { LastPercent(it, Modifier) }
            }
            tile.day?.let { Text(it, color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
            tile.limit?.let { GradingReturns(it) }
        }
        if (tile.scored) {
            Meter((tile.lastPercent ?: 0) / PERCENT, Modifier.padding(top = TILE_PADDING))
        }
    }
}

@Composable
private fun LastPercent(
    percent: Int,
    modifier: Modifier,
) {
    val shown = percentText(percent, currentLocale())
    val spoken = stringResource(R.string.mock_chooser_last_result)
    Text(
        shown,
        modifier.semantics { contentDescription = "$spoken $shown" },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = percentStyle(),
    )
}

@Composable
private fun GradingReturns(day: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Icon(
            painterResource(R.drawable.ic_schedule),
            contentDescription = null,
            modifier = Modifier.size(14.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(day, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

private const val PERCENT = 100f
private const val QUIET_FILL = 0.6f
private val TILE_GAP = 8.dp
private val NAME_GAP = 8.dp
private val TILE_PADDING = 12.dp
private val TILE_MIN_HEIGHT = 80.dp
private val PICKED_RING = 2.dp

// Main's container widths (`@2xl`, `@4xl`), measured on the column the tiles fill.
private val THREE_ABREAST = 672.dp
private val FOUR_ABREAST = 896.dp
