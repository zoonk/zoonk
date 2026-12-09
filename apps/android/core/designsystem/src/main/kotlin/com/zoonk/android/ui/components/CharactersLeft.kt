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
 * A capped field's [words] with the number of characters [left] at their end, inside the field's box: centered on
 * a [singleLine] field, on the last line's slot at the box's bottom end of a multi-line one, [padding] (the words'
 * own, when [words] draws it) in from the box's end and bottom. The words give the number a gutter as wide as
 * three digits, so it never covers them: a single line always keeps it, since its words scroll and the room costs
 * nothing; several lines make it only while the number shows, rewrapping inside a box that stays the height they
 * take without it, so nothing around the field moves. [lineStyle] is the words' style, whose line height places
 * the number on their last line.
 */
@Composable
internal fun CharactersLeftBeside(
    left: Int?,
    singleLine: Boolean,
    lineStyle: TextStyle,
    padding: PaddingValues = PaddingValues(0.dp),
    words: @Composable () -> Unit,
) {
    // Geist Mono's plain zero, as a key's digits use, so 0 never reads as Ø.
    val style = MaterialTheme.zoonkType.data.copy(fontFeatureSettings = "ss09")
    val direction = LocalLayoutDirection.current
    val measurer = rememberTextMeasurer(cacheSize = 1)
    val gutter = remember(measurer, style) { measurer.measure(WIDEST, style).size.width }
    val color = if (left == 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
    val zero = stringResource(R.string.field_no_characters_left)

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
        val room = if (singleLine || left != null) gutter + GUTTER_GAP.roundToPx() else 0
        val wordsMeasurable = wordsList.first()
        val narrowed =
            constraints.copy(
                minWidth = (constraints.minWidth - room).coerceAtLeast(0),
                maxWidth = if (constraints.hasBoundedWidth) (constraints.maxWidth - room).coerceAtLeast(0) else Constraints.Infinity,
            )
        val rewrapped =
            if (!singleLine && room > 0 && constraints.hasBoundedWidth) {
                val unchanged =
                    wordsMeasurable.minIntrinsicHeight(constraints.maxWidth).coerceIn(constraints.minHeight, constraints.maxHeight)
                narrowed.copy(minHeight = unchanged, maxHeight = unchanged)
            } else {
                narrowed
            }
        val wordsPlaceable = wordsMeasurable.measure(rewrapped)
        val width = wordsPlaceable.width + room
        val height = wordsPlaceable.height
        val count = counts.firstOrNull()?.measure(Constraints())
        val announcer = announcers.first().measure(Constraints())
        val end = padding.calculateEndPadding(direction).roundToPx()
        val bottom = padding.calculateBottomPadding().roundToPx()
        val lineHeight = if (lineStyle.lineHeight.isSpecified) lineStyle.lineHeight.roundToPx() else height - bottom
        val lineCenter = if (singleLine) height / 2 else height - bottom - minOf(lineHeight, height - bottom) / 2

        layout(width, height) {
            wordsPlaceable.placeRelative(0, 0)
            count?.placeRelative(width - end - count.width, lineCenter - count.height / 2)
            announcer.placeRelative(0, 0)
        }
    }
}

/** Three digits: the most the count shows, since it starts at 100 left at most. */
private const val WIDEST = "000"
private const val MAX_SHOWN = 100
private const val SHOWN_PARTS = 5
private val GUTTER_GAP = 8.dp
