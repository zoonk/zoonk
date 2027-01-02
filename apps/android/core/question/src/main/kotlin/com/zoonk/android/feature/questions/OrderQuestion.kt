package com.zoonk.android.feature.questions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivitySortableList
import com.zoonk.android.feature.activities.SortableItem
import com.zoonk.android.feature.activities.sorting.stepResults
import com.zoonk.android.ui.components.OutlinedButton

@Composable
internal fun OrderQuestion(
    steps: List<String>,
    order: List<Int>?,
    check: AnswerCheck?,
    enabled: Boolean,
    onAnswer: (Answer.Order) -> Unit,
    modifier: Modifier = Modifier,
) {
    val placed = (check?.answer as? Answer.Order)?.order
    val displayed = placed ?: order ?: steps.indices.toList()
    val sorted =
        check?.let {
            val expected = (it.correct as? Answer.Order)?.order.orEmpty()
            stepResults(expected.map(Int::toString), placed.orEmpty().map(Int::toString))
        }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ActivitySortableList(
            items = displayed.map { SortableItem(it.toString(), steps.getOrNull(it).orEmpty()) },
            label = stringResource(R.string.activities_sorting_steps_in_your_order),
            onReorder = { ids -> onAnswer(Answer.Order(ids.map(String::toInt))) },
            enabled = enabled,
            sorted = sorted,
        ) { item, _ ->
            ItemLine(
                item.label,
                Modifier.weight(1f),
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            )
        }
        if (enabled && order == null) {
            Text(
                text = stringResource(R.string.questions_hold_step),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
            if (steps.size == 2) {
                OutlinedButton(onClick = { onAnswer(Answer.Order(displayed)) }) {
                    Text(stringResource(R.string.questions_keep_order))
                }
            }
        }
    }
}
