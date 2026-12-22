package com.zoonk.android.feature.activities.music

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk

/**
 * Main's `GuitarFretboard`, high E on top and the nut on the left in every language. With [onChange] each string is a radio
 * group (not played, open, or one of the frets shown) and one Tab stop whose arrows pick along it, and frets stay wide enough
 * to press, so a narrow window scrolls them sideways; without it the board shows a shape and says it in words.
 */
@Composable
internal fun GuitarFretboard(
    firstFret: Int,
    voicing: GuitarVoicing,
    labels: MusicLabels,
    markOf: (Int) -> NoteMarkKind,
    spell: (Int) -> String,
    modifier: Modifier = Modifier,
    onChange: ((string: Int, fret: Int?) -> Unit)? = null,
    enabled: Boolean = true,
    isMelody: Boolean = false,
) {
    val frets = (firstFret until firstFret + Guitar.FRETBOARD_SPAN).toList()
    val nameWidth = with(LocalDensity.current) { NAME_WIDTH.toDp() }
    val shown =
        if (onChange == null) {
            Modifier.clearAndSetSemantics { contentDescription = labels.shape(voicing, spell).joinToString(". ") }
        } else {
            Modifier
        }

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ProvideLayoutDirection(LayoutDirection.Ltr) {
            BoxWithConstraints(Modifier.fillMaxWidth().then(shown)) {
                val lead =
                    nameWidth +
                        if (onChange == null) {
                            INDICATOR_WIDTH
                        } else if (isMelody) {
                            PICK_WIDTH
                        } else {
                            PICK_WIDTH * 2
                        }
                val fretWidth = max(if (onChange == null) 0.dp else PICK_WIDTH, (maxWidth - lead) / Guitar.FRETBOARD_SPAN)

                Column(Modifier.fadingHorizontalScroll(rememberScrollState())) {
                    Guitar.tuning.indices.reversed().forEach { string ->
                        Row(Modifier.height(IntrinsicSize.Min), verticalAlignment = Alignment.CenterVertically) {
                            StringName(labels.stringNames[string], nameWidth)
                            if (onChange == null) {
                                StringRow(string, voicing[string], frets, firstFret, fretWidth, markOf) { labels.display(spell(it)) }
                            } else {
                                StringPicker(
                                    string,
                                    voicing[string],
                                    frets,
                                    firstFret,
                                    fretWidth,
                                    labels,
                                    markOf,
                                    spell,
                                    enabled,
                                    isMelody,
                                ) {
                                    onChange(string, it)
                                }
                            }
                        }
                    }

                    Row(Modifier.clearAndSetSemantics {}) {
                        Box(Modifier.width(lead))
                        frets.forEach { fret ->
                            Text(
                                "$fret",
                                Modifier.width(fretWidth).padding(top = 4.dp),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.Center,
                                style = MaterialTheme.typography.labelSmall.withTabularFigures(),
                            )
                        }
                    }
                }
            }
        }
        FretboardLegend(isMelody)
    }
}

@Composable
private fun FretboardLegend(isMelody: Boolean) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        LegendItem(stringResource(R.string.activities_music_legend_open)) { OpenMark(isPicked = true) }
        if (!isMelody) LegendItem(stringResource(R.string.activities_music_legend_muted)) { MutedMark(isPicked = true) }
    }
}

@Composable
private fun LegendItem(
    text: String,
    mark: @Composable () -> Unit,
) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Box(Modifier.clearAndSetSemantics {}) { mark() }
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
    }
}

@Composable
private fun StringName(
    name: String,
    width: Dp,
) {
    Text(
        name,
        Modifier.width(width).clearAndSetSemantics {},
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium),
    )
}

@Composable
private fun StringRow(
    string: Int,
    fret: Int?,
    frets: List<Int>,
    firstFret: Int,
    fretWidth: Dp,
    markOf: (Int) -> NoteMarkKind,
    nameOf: (Int) -> String,
) {
    Box(Modifier.width(INDICATOR_WIDTH).fillMaxHeight(), contentAlignment = Alignment.Center) {
        when (fret) {
            null -> MutedMark(isPicked = true)
            0 -> OpenMark(isPicked = true)
        }
    }
    // A note's mark grows with the text, so every string's row holds one, whether it shows a note or not.
    val height = with(LocalDensity.current) { SHOWN_HEIGHT.toDp() }
    frets.forEachIndexed { index, it ->
        FretCell(isFirst = index == 0, firstFret = firstFret, width = fretWidth, minHeight = height) {
            if (fret == it) NoteMark(markOf(string), nameOf(Guitar.noteMidi(string, it)))
        }
    }
}

@Composable
private fun StringPicker(
    string: Int,
    current: Int?,
    frets: List<Int>,
    firstFret: Int,
    fretWidth: Dp,
    labels: MusicLabels,
    markOf: (Int) -> NoteMarkKind,
    spell: (Int) -> String,
    enabled: Boolean,
    isMelody: Boolean,
    onPick: (Int?) -> Unit,
) {
    val options = (if (isMelody) listOf(0) else listOf(null, 0)) + frets
    val roving = rememberRovingFocus(options.size, initial = options.indexOf(current).coerceAtLeast(0))

    Row(
        Modifier
            .fillMaxHeight()
            .then(if (isMelody) Modifier else Modifier.selectableGroup())
            .semantics {
                contentDescription = labels.string(string)
                isTraversalGroup = true
            },
    ) {
        options.forEachIndexed { column, fret ->
            val isPicked = current == fret
            val input = Modifier.semantics { contentDescription = labels.position(string, fret, spell) }
            val pick =
                if (isMelody) {
                    input.rovingFocus(roving, column).clickable(enabled = enabled, role = Role.Button) { onPick(fret) }
                } else {
                    input
                        .rovingFocus(roving, column) { if (enabled) onPick(options[it]) }
                        .selectable(isPicked, enabled = enabled, role = Role.RadioButton) {
                            roving.active = column
                            onPick(fret)
                        }
                }

            when (fret) {
                null -> {
                    Box(Modifier.pickBox().then(pick), contentAlignment = Alignment.Center) { MutedMark(isPicked) }
                }

                0 -> {
                    Box(Modifier.pickBox().then(pick), contentAlignment = Alignment.Center) { OpenMark(isPicked) }
                }

                else -> {
                    FretCell(
                        isFirst = fret == firstFret,
                        firstFret = firstFret,
                        width = fretWidth,
                        minHeight = PICK_HEIGHT,
                        modifier = pick,
                    ) {
                        if (isPicked) NoteMark(markOf(string), labels.display(spell(Guitar.noteMidi(string, fret))))
                    }
                }
            }
        }
    }
}

private fun Modifier.pickBox(): Modifier = width(PICK_WIDTH).heightIn(min = PICK_HEIGHT).fillMaxHeight()

@Composable
private fun FretCell(
    isFirst: Boolean,
    firstFret: Int,
    width: Dp,
    minHeight: Dp,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val string = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = STRING_ALPHA)
    val wire = MaterialTheme.zoonk.vizGrid
    val nut = MaterialTheme.colorScheme.onSurface

    Box(
        Modifier
            .width(width)
            .heightIn(min = minHeight)
            .fillMaxHeight()
            .drawBehind {
                drawLine(string, Offset(0f, size.height / 2), Offset(size.width, size.height / 2), 1.dp.toPx())
                drawWire(wire, size.width, 2.dp)
                if (isFirst) drawWire(if (firstFret == 1) nut else wire, 0f, if (firstFret == 1) 4.dp else 2.dp)
            }.then(modifier),
        contentAlignment = Alignment.Center,
    ) {
        content()
    }
}

private fun DrawScope.drawWire(
    color: Color,
    x: Float,
    width: Dp,
) {
    val stroke = width.toPx()
    val center = x.coerceIn(stroke / 2, size.width - stroke / 2)
    drawLine(color, Offset(center, 0f), Offset(center, size.height), stroke)
}

/** Main's muted string: an X as large as the open string's ring, so a string's row is as tall whichever it shows. */
@Composable
private fun MutedMark(isPicked: Boolean) {
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    Icon(
        painterResource(R.drawable.ic_close),
        contentDescription = null,
        modifier = Modifier.size(with(LocalDensity.current) { OPEN_SIZE.toDp() }),
        tint = if (isPicked) MaterialTheme.colorScheme.onSurface else color.copy(alpha = FAINT_ALPHA),
    )
}

@Composable
private fun OpenMark(isPicked: Boolean) {
    val colors = MaterialTheme.colorScheme
    val size = with(LocalDensity.current) { OPEN_SIZE.toDp() }
    Box(
        Modifier
            .size(size)
            .background(if (isPicked) colors.onSurface.copy(alpha = OPEN_FILL_ALPHA) else Color.Transparent, CircleShape)
            .border(2.dp, if (isPicked) colors.onSurface else colors.onSurfaceVariant.copy(alpha = OPEN_FAINT_ALPHA), CircleShape),
    )
}

private const val STRING_ALPHA = 0.5f
private const val FAINT_ALPHA = 0.4f
private const val OPEN_FILL_ALPHA = 0.1f
private const val OPEN_FAINT_ALPHA = 0.3f
private val NAME_WIDTH = 20.sp
private val OPEN_SIZE = 14.sp
private val INDICATOR_WIDTH = 32.dp
private val PICK_WIDTH = 48.dp
private val PICK_HEIGHT = 48.dp
private val SHOWN_HEIGHT = 32.sp
