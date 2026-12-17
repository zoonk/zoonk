package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.PlanSkipped
import com.zoonk.api.models.PlanSkippedRow

/**
 * Main's `PlanSkipped`: the Plan's last row, what the learner skipped and what a test found they know, each with Add back,
 * which brings exactly that row back to its place on the path.
 */
@Composable
internal fun PlanSkippedSection(
    skipped: PlanSkipped,
    edits: PlanEdits,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        ListDivider()
        ListRow(
            headline = { SkippedTitle(stringResource(R.string.plan_skipped_fold)) },
            onClick = { open = !open },
            expanded = open,
            meta = if (skipped.lessons > 0) ({ Text(lessonCount(skipped.lessons.toInt())) }) else null,
        )
        if (open) {
            skipped.rows.forEach { row ->
                ListDivider()
                SkippedItem(row, edits)
            }
        }
    }
}

@Composable
private fun SkippedTitle(title: String) {
    Text(title, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Normal)
}

/** A row the learner can bring back; one that groups lessons opens to them, each with its own Add back. */
@Composable
private fun SkippedItem(
    row: PlanSkippedRow,
    edits: PlanEdits,
) {
    val title = row.title ?: stageName(row.number ?: 0)
    val group = row.items.isNotEmpty()
    var open by rememberSaveable(row.key) { mutableStateOf(false) }
    Column {
        SkippedLine(
            title,
            row.key,
            edits,
            value = if (group || row.lessons > 1) lessonCount(row.lessons.toInt()) else null,
            onClick = if (group) ({ open = !open }) else null,
            expanded = open.takeIf { group },
        )
        if (group && open) {
            row.items.forEach { item ->
                ListDivider()
                SkippedLine(item.title, item.key, edits, indent = true)
            }
        }
    }
}

@Composable
private fun SkippedLine(
    title: String,
    key: String,
    edits: PlanEdits,
    value: String? = null,
    onClick: (() -> Unit)? = null,
    expanded: Boolean? = null,
    indent: Boolean = false,
) {
    val busy = key in edits.addingBack
    ListRow(
        headline = { SkippedTitle(title) },
        onClick = onClick,
        expanded = expanded,
        indent = if (indent) ROWS_INDENT else 0.dp,
        meta = value?.let { { Text(it) } },
        supporting =
            if (edits.addBackFailure == key) {
                { Text(stringResource(R.string.today_save_failed), color = MaterialTheme.colorScheme.error) }
            } else {
                null
            },
        trailing = {
            OutlinedButton(onClick = { edits.addBack(key) }, busy = busy, enabled = !busy, size = ButtonSize.Small) {
                Text(stringResource(R.string.plan_add_back))
            }
        },
    )
}
