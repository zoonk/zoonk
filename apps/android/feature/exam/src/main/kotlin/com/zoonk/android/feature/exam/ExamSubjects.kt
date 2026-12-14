package com.zoonk.android.feature.exam

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.ExamView

/** Drawn like the Plan's subject rows: a hue here would key nothing, since every bar is the same measure. */
@Composable
internal fun ExamSubjects(exam: ExamView) {
    val trends = exam.progress?.subjects.orEmpty()
    if (trends.isEmpty()) return
    val locale = currentLocale()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.exam_by_subject))
        if (exam.mocks.all { it.scoring == ExamMockSummary.Scoring.NET }) {
            Text(
                stringResource(R.string.exam_mocks_right_answers),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            trends.forEachIndexed { index, trend ->
                if (index > 0) ListDivider()
                val latest = (trend.percents.lastOrNull() ?: 0L) / PERCENT

                ListRow(
                    headline = { Text(trend.name) },
                    meta = {
                        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Meter(latest, Modifier.width(METER_WIDTH))
                            Text(
                                formatPercent(latest.toDouble(), locale),
                                Modifier.widthIn(min = 40.dp),
                                color = MaterialTheme.colorScheme.onSurface,
                                textAlign = TextAlign.End,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    },
                )
            }
        }
    }
}

private const val PERCENT = 100f
private val METER_WIDTH = 80.dp
