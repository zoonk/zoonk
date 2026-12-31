package com.zoonk.android.feature.stages

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LevelRangeBar
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue

/**
 * Each tested skill's range on its bar, "Not tested yet" for one whose questions weren't finished. [start] is the skill
 * whose answers set the starting level, and that level, marked on its bar. With [captioned], a hairline closes the rows
 * over the caption under them, which is about every row: right under the last row, it would read as that row's own line.
 */
@Composable
fun LevelRanges(
    ranges: Map<String, LanguageLevelTestResultResultRangesValue>,
    start: Pair<String, String>? = null,
    captioned: Boolean = false,
) {
    val levels = rangeRows(ranges, start)
    val nameStyle = MaterialTheme.typography.labelLarge
    val labelStyle = MaterialTheme.typography.labelMedium.withTabularFigures()
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val nameWidth = with(density) { levels.maxOf { measurer.measure(it.name, nameStyle).size.width }.toDp() }
    val labelWidth = with(density) { levels.maxOf { measurer.measure(it.label, labelStyle).size.width }.toDp() }

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val nameColumn = nameWidth.coerceAtMost(maxWidth * NAME_SHARE_LIMIT)
        Column {
            RangeRows(levels, nameColumn, labelWidth, 16.dp, nameStyle)
            if (captioned) HorizontalDivider()
        }
    }
}

@Composable
fun rangeRows(
    ranges: Map<String, LanguageLevelTestResultResultRangesValue>,
    start: Pair<String, String>? = null,
): List<RangeRow> =
    RANGE_SKILLS.map { (key, skill) ->
        val range = ranges[key]
        val name = stringResource(skill)
        if (range == null) {
            RangeRow(name, stringResource(R.string.placementtest_not_tested), muted = true) { LevelRangeBar(-1, -1, it) }
        } else {
            val startLevel = start?.takeIf { it.first == key }?.second
            val spoken =
                if (range.low.value == range.high.value) {
                    levelLabel(range.low.value)
                } else {
                    stringResource(R.string.placementtest_range, levelLabel(range.low.value), levelLabel(range.high.value))
                }
            val startLine =
                stringResource(if (key == "reading") R.string.placementtest_reading_start else R.string.placementtest_listening_start)
            RangeRow(name, levelRange(range), description = if (startLevel != null) "$spoken, $startLine" else spoken) {
                RangeMeter(range, startLevel, it)
            }
        }
    }

@Composable
fun levelLabel(code: String): String {
    val name = levelName(code) ?: return code
    return "$code (${stringResource(name)})"
}

/** What a language level is called: "A1" is "Beginner". */
@StringRes
fun levelName(code: String): Int? =
    when (code) {
        "A1" -> R.string.catalog_level_beginner
        "A2" -> R.string.placementtest_elementary
        "B1" -> R.string.catalog_level_intermediate
        "B2" -> R.string.placementtest_upper_intermediate
        "C1" -> R.string.catalog_level_advanced
        "C2" -> R.string.placementtest_proficient
        else -> null
    }

@Composable
private fun RangeMeter(
    range: LanguageLevelTestResultResultRangesValue,
    start: String?,
    modifier: Modifier,
) {
    Box(modifier, contentAlignment = Alignment.Center) {
        LevelRangeBar(CEFR_LEVELS.indexOf(range.low.value), CEFR_LEVELS.indexOf(range.high.value), Modifier.fillMaxWidth())
        if (start != null) {
            Row(Modifier.fillMaxWidth().clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                CEFR_LEVELS.forEach { band ->
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                        if (band == start) {
                            Text(
                                band,
                                modifier =
                                    Modifier
                                        .background(
                                            MaterialTheme.colorScheme.onSurface,
                                            CircleShape,
                                        ).padding(horizontal = 6.dp, vertical = 2.dp),
                                color = MaterialTheme.colorScheme.surface,
                                style = MaterialTheme.typography.labelSmall,
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
        }
    }
}

val CEFR_LEVELS = listOf("A1", "A2", "B1", "B2", "C1", "C2")

val RANGE_SKILLS =
    listOf(
        "reading" to R.string.onboarding_language_test_reading,
        "listening" to R.string.onboarding_language_test_listening,
    )

/** A skill's row: its name, its level's bar and its level, [muted] when the skill wasn't tested. */
class RangeRow(
    val name: String,
    val label: String,
    val muted: Boolean = false,
    val description: String? = null,
    val bar: @Composable (Modifier) -> Unit,
)

@Composable
fun RangeRows(
    levels: List<RangeRow>,
    nameWidth: Dp?,
    labelWidth: Dp,
    gap: Dp,
    nameStyle: TextStyle,
) {
    val labelStyle = MaterialTheme.typography.labelMedium.withTabularFigures()
    levels.forEachIndexed { index, level ->
        if (index > 0) HorizontalDivider()
        Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}) {
            if (nameWidth == null) Text(level.name, style = nameStyle)
            Row(
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                horizontalArrangement = Arrangement.spacedBy(gap),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (nameWidth != null) Text(level.name, modifier = Modifier.width(nameWidth), style = nameStyle)
                level.bar(Modifier.weight(1f))
                Text(
                    level.label,
                    modifier =
                        Modifier.width(labelWidth).semantics {
                            level.description?.let { contentDescription = it }
                        },
                    color = if (level.muted) MaterialTheme.colorScheme.onSurfaceVariant else Color.Unspecified,
                    style = if (level.muted) labelStyle.copy(fontWeight = FontWeight.Normal) else labelStyle,
                    textAlign = layoutEnd(),
                )
            }
        }
    }
}

private const val NAME_SHARE_LIMIT = 0.4f
