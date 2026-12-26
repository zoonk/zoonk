package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.isSpecified
import com.zoonk.android.R
import com.zoonk.android.ui.theme.zoonkType

/**
 * How many characters a field capped at [maxLength] has left, once [length] UTF-16 units of it are within the last
 * `min(100, ceil(maxLength × 0.2))`, the same rule main and iOS show it by; `null` before then.
 */
fun charactersLeft(
    length: Int,
    maxLength: Int,
): Int? {
    val left = (maxLength - length).coerceAtLeast(0)
    val from = minOf(MAX_SHOWN, (maxLength + SHOWN_PARTS - 1) / SHOWN_PARTS)
    return left.takeIf { it <= from }
}

/** [charactersLeft] for [state]'s text, read so a field recomposes only when the number it shows changes. */
@Composable
internal fun rememberCharactersLeft(
    state: TextFieldState,
    maxLength: Int?,
): Int? {
    val left by remember(state, maxLength) {
        derivedStateOf { maxLength?.let { charactersLeft(state.text.length, it) } }
    }
    return left
}

/**
 * The field's value for TalkBack while [left] shows: "12 characters left", "No characters left" at the limit.
 * The drawn number is hidden from it, so it's read once, with the field.
 */
@Composable
internal fun Modifier.charactersLeftSemantics(left: Int?): Modifier {
    val said = left?.let { charactersLeftSaid(it) } ?: return this
    return semantics { stateDescription = said }
}

@Composable
private fun charactersLeftSaid(left: Int): String =
    if (left == 0) stringResource(R.string.field_no_characters_left) else pluralStringResource(R.plurals.field_characters_left, left, left)

/**
 * Nothing around the field moves while the learner types: a [singleLine] field always keeps the number's gutter, and a
 * multi-line one gives the number a row inside its box. [row] is the height whose middle is that of the action at
 * that row's end.
 */
@Composable
internal fun CharactersLeftBeside(
    left: Int?,
    singleLine: Boolean,
    lineStyle: TextStyle,
    padding: PaddingValues = PaddingValues(0.dp),
    row: Dp = 0.dp,
    words: @Composable () -> Unit,
) {
    val style = MaterialTheme.zoonkType.data
    val direction = LocalLayoutDirection.current
    val measurer = rememberTextMeasurer(cacheSize = 1)
    val gutter = remember(measurer, style) { measurer.measure(WIDEST, style).size.width }
    val color = if (left == 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
    val zero = stringResource(R.string.field_no_characters_left)
    // Whether the number showed as the field opened; once it goes, it can only come while the learner types.
    val opening = remember { Opening(left != null) }
    if (left == null) opening.withCount = false
    val opened = opening.withCount

    Layout(
        contents =
            listOf(
                words,
                {
                    if (left != null) {
                        Text(
                            left.toString(),
                            Modifier.semantics(mergeDescendants = true) { hideFromAccessibility() },
                            color = color,
                            style = style,
                            maxLines = 1,
                        )
                    }
                },
                // Said once as the field reaches its limit, apart from the field's own words.
                {
                    Layout(
                        Modifier.semantics(mergeDescendants = true) {
                            liveRegion = LiveRegionMode.Polite
                            contentDescription = if (left == 0) zero else ""
                        },
                    ) { _, _ -> layout(0, 0) {} }
                },
            ),
    ) { (wordsList, counts, announcers), constraints ->
        val wordsMeasurable = wordsList.first()
        val count = counts.firstOrNull()?.measure(Constraints())
        val announcer = announcers.first().measure(Constraints())
        val end = padding.calculateEndPadding(direction).roundToPx()
        val bottom = padding.calculateBottomPadding().roundToPx()

        if (singleLine) {
            val room = gutter + GUTTER_GAP.roundToPx()
            val wordsPlaceable =
                wordsMeasurable.measure(
                    constraints.copy(
                        minWidth = (constraints.minWidth - room).coerceAtLeast(0),
                        maxWidth =
                            if (constraints.hasBoundedWidth) {
                                (constraints.maxWidth - room).coerceAtLeast(
                                    0,
                                )
                            } else {
                                Constraints.Infinity
                            },
                    ),
                )
            val width = wordsPlaceable.width + room
            val height = wordsPlaceable.height

            return@Layout layout(width, height) {
                wordsPlaceable.placeRelative(0, 0)
                count?.placeRelative(width - end - count.width, (height - count.height) / 2)
                announcer.placeRelative(0, 0)
            }
        }

        val countRow = count?.let { maxOf(it.height, row.roundToPx()) } ?: 0
        val wordsConstraints =
            when {
                count == null -> {
                    constraints
                }

                opened || !constraints.hasBoundedWidth -> {
                    constraints.copy(
                        minHeight = (constraints.minHeight - countRow).coerceAtLeast(0),
                        maxHeight =
                            if (constraints.hasBoundedHeight) {
                                (constraints.maxHeight - countRow).coerceAtLeast(
                                    0,
                                )
                            } else {
                                Constraints.Infinity
                            },
                    )
                }

                else -> {
                    val line = if (lineStyle.lineHeight.isSpecified) lineStyle.lineHeight.roundToPx() else 0
                    val oneLine = padding.calculateTopPadding().roundToPx() + line + bottom + countRow
                    val held =
                        maxOf(wordsMeasurable.minIntrinsicHeight(constraints.maxWidth), oneLine)
                            .coerceIn(constraints.minHeight, constraints.maxHeight)
                    val shown = (held - countRow).coerceAtLeast(0)
                    constraints.copy(minHeight = shown, maxHeight = shown)
                }
            }
        val wordsPlaceable = wordsMeasurable.measure(wordsConstraints)
        val width = wordsPlaceable.width
        val height = wordsPlaceable.height + countRow

        layout(width, height) {
            wordsPlaceable.placeRelative(0, 0)
            count?.placeRelative(width - end - count.width, height - bottom - (countRow + count.height) / 2)
            announcer.placeRelative(0, 0)
        }
    }
}

private class Opening(
    var withCount: Boolean,
)

/** Three digits: the most the count shows, since it starts at 100 left at most. */
private const val WIDEST = "000"
private const val MAX_SHOWN = 100
private const val SHOWN_PARTS = 5
private val GUTTER_GAP = 8.dp
