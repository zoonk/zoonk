package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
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
import com.zoonk.api.models.LanguageLevelTestResultLevelsInner
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue

/** Each tested skill's range on its bar, "Not tested yet" for one whose questions weren't finished. */
@Composable
fun LevelRanges(
    ranges: Map<String, LanguageLevelTestResultResultRangesValue>,
    captioned: Boolean = false,
) {
    val levels = rangeRows(ranges)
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
internal fun rangeRows(ranges: Map<String, LanguageLevelTestResultResultRangesValue>): List<RangeRow> =
    RANGE_SKILLS.map { (key, skill) ->
        val range = ranges[key]
        val name = skillName(skill)
        if (range == null) {
            RangeRow(name, stringResource(R.string.placementtest_not_tested), muted = true) { LevelRangeBar(-1, -1, it) }
        } else {
            RangeRow(name, levelRange(range)) {
                LevelRangeBar(CEFR_LEVELS.indexOf(range.low.value), CEFR_LEVELS.indexOf(range.high.value), it)
            }
        }
    }

private val CEFR_LEVELS = listOf("A1", "A2", "B1", "B2", "C1", "C2")
private const val READING = "reading"
private const val LISTENING = "listening"

private val RANGE_SKILLS =
    listOf(
        READING to LanguageLevelTestResultLevelsInner.Skill.READING,
        LISTENING to LanguageLevelTestResultLevelsInner.Skill.LISTENING,
    )

/** A skill's row: its name, its level's bar and its level, [muted] when the skill wasn't tested. */
internal class RangeRow(
    val name: String,
    val label: String,
    val muted: Boolean = false,
    val bar: @Composable (Modifier) -> Unit,
)

@Composable
internal fun RangeRows(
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
                    modifier = Modifier.width(labelWidth),
                    color = if (level.muted) MaterialTheme.colorScheme.onSurfaceVariant else Color.Unspecified,
                    style = if (level.muted) labelStyle.copy(fontWeight = FontWeight.Normal) else labelStyle,
                    textAlign = layoutEnd(),
                )
            }
        }
    }
}

@Composable
private fun skillName(skill: LanguageLevelTestResultLevelsInner.Skill): String {
    return stringResource(
        when (skill) {
            LanguageLevelTestResultLevelsInner.Skill.READING -> R.string.onboarding_language_test_reading
            LanguageLevelTestResultLevelsInner.Skill.UNKNOWN_DEFAULT_OPEN_API -> return ""
            LanguageLevelTestResultLevelsInner.Skill.LISTENING -> R.string.onboarding_language_test_listening
            LanguageLevelTestResultLevelsInner.Skill.SPEAKING -> R.string.onboarding_language_test_speaking
            LanguageLevelTestResultLevelsInner.Skill.WRITING -> R.string.onboarding_language_test_writing
        },
    )
}

private const val NAME_SHARE_LIMIT = 0.4f
