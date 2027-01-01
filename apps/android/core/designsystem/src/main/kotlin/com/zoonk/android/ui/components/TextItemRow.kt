package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

/**
 * Main's `TextItemRow`: a line about the learner, which they wrote or Zoonk noted, with a "⋯" whose menu edits or
 * deletes it. [menuNote] heads the menu (where the line came from); a [muted] line is kept but goes unused.
 */
@Composable
fun TextItemRow(
    text: String,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    muted: Boolean = false,
    menuNote: String? = null,
    leading: @Composable () -> Unit,
) {
    ListRow(
        headline = { Text(text, color = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else Color.Unspecified) },
        modifier = modifier,
        leading = leading,
        trailing = { RowMenu(text, onEdit, onDelete, enabled = enabled, note = menuNote) },
    )
}

/** The "⋯" at the end of a row the learner can change: its menu edits what the row [name]s, in the words of [edit], or deletes it. */
@Composable
fun RowMenu(
    name: String,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    edit: String = stringResource(R.string.memory_edit),
    enabled: Boolean = true,
    note: String? = null,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }

    Box(Modifier.iconButtonEdge(ButtonEdge.End)) {
        MoreButton(
            onClick = { isOpen = true },
            contentDescription = stringResource(R.string.memory_fact_options, name),
            enabled = enabled,
            quiet = true,
        )
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            if (note != null) {
                Text(
                    text = note,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            DropdownMenuItem(
                text = { Text(edit) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_edit), contentDescription = null) },
                onClick = {
                    isOpen = false
                    onEdit()
                },
            )
            DropdownMenuItem(
                text = { Text(stringResource(R.string.memory_delete)) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_delete), contentDescription = null) },
                colors =
                    MenuDefaults.itemColors(
                        textColor = MaterialTheme.colorScheme.error,
                        leadingIconColor = MaterialTheme.colorScheme.error,
                    ),
                onClick = {
                    isOpen = false
                    onDelete()
                },
            )
        }
    }
}
