package com.zoonk.android.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.theme.zoonkType

private const val NO_BREAK_SPACE = '\u00A0'

private class Spot(
    val part: Placeable,
    val x: Int,
    val y: Int,
)

/**
 * Main's `FactSegments`: short facts in a row with a dot between them, each kept whole. A line that wraps never ends or
 * starts on a dot.
 */
@Composable
fun Facts(
    facts: List<String>,
    modifier: Modifier = Modifier,
) {
    Layout(
        contents =
            listOf(
                { facts.forEach { FactText(it) } },
                { facts.drop(1).forEach { _ -> FactText(FACT_SEPARATOR.replace(' ', NO_BREAK_SPACE)) } },
            ),
        modifier = modifier.clearAndSetSemantics { contentDescription = facts.joinToString(", ") },
    ) { (words, dots), constraints ->
        val room = constraints.copy(minWidth = 0, minHeight = 0)
        val separators = dots.map { it.measure(room) }
        val spots = mutableListOf<Spot>()
        var x = 0
        var y = 0
        var bottom = 0

        words.map { it.measure(room) }.forEachIndexed { index, word ->
            separators.getOrNull(index - 1)?.let { separator ->
                if (x + separator.width + word.width > constraints.maxWidth) {
                    x = 0
                    y = bottom
                } else {
                    spots += Spot(separator, x, y)
                    x += separator.width
                }
            }

            spots += Spot(word, x, y)
            x += word.width
            bottom = maxOf(bottom, y + word.height)
        }

        layout(spots.maxOfOrNull { it.x + it.part.width } ?: 0, bottom) {
            spots.forEach { it.part.placeRelative(it.x, it.y) }
        }
    }
}

@Composable
private fun FactText(text: String) {
    Text(text = text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
}
