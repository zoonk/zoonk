package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatVisualValue
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk

/** One value for each thing compared, none under zero, which a row's name and its number say whole. */
val LessonVisual.Chart.isPlain: Boolean
    get() = chart == LessonVisual.Chart.Kind.Bar && series.size == 1 && series.first().values.none { it < 0 }

/**
 * Main's `PlainBars`: a chart with nothing to read but its rows, each a name, a number and a bar, the longest standing out.
 * The screen's one line says what they mean, so it has no title and no axes.
 */
@Composable
fun PlainBars(
    visual: LessonVisual.Chart,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val values = visual.series.first().values
    val largest = values.maxOrNull()?.coerceAtLeast(0.0) ?: 0.0
    // The track behind a share is the whole it's a share of.
    val whole = if (visual.unit == "%") maxOf(100.0, largest) else largest

    Column(modifier) {
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                visual.categories.zip(values).forEach { (name, value) ->
                    Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            Text(name, Modifier.weight(1f).alignByBaseline(), style = MaterialTheme.typography.bodyLarge)
                            Text(
                                formatVisualValue(value, locale, visual.unit),
                                Modifier.alignByBaseline(),
                                fontWeight = FontWeight.Medium,
                                style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
                            )
                        }
                        Meter(
                            share = if (whole > 0) (value / whole).toFloat() else 0f,
                            color =
                                if (value == largest) {
                                    MaterialTheme.zoonk.vizAccent
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = OTHER_ALPHA)
                                },
                            height = 10.dp,
                        )
                    }
                }
            }
        }
        DataNote(visual.source, Modifier.padding(top = 8.dp), visual.sourceUrl, visual.fileId, visual.fileName, isNamed = true)
    }
}

private const val OTHER_ALPHA = 0.45f
