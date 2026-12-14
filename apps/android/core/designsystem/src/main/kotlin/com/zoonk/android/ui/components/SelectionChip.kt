package com.zoonk.android.ui.components

import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.zoonk

/**
 * Reserves the check's width so selecting an answer never moves the next one.
 * A typed answer has a remove mark instead.
 */
@Composable
fun SelectionChip(
    text: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    role: Role? = null,
    enabled: Boolean = true,
    trailingIcon: (@Composable () -> Unit)? = null,
) {
    val colors = MaterialTheme.colorScheme

    FilterChip(
        selected = selected,
        onClick = onClick,
        enabled = enabled,
        label = { Text(text) },
        leadingIcon =
            if (trailingIcon == null) {
                { MarkIcon(R.drawable.ic_check, modifier = Modifier.alpha(if (selected) 1f else 0f), size = 16.dp) }
            } else {
                null
            },
        trailingIcon = trailingIcon,
        modifier = if (role != null) modifier.semantics { this.role = role } else modifier,
        colors =
            FilterChipDefaults.filterChipColors(
                selectedContainerColor = MaterialTheme.zoonk.selectedTint,
                labelColor = colors.onSurfaceVariant,
                selectedLabelColor = colors.onSurface,
                // While a save runs, the pick stays drawn, as a weekday's does.
                disabledSelectedContainerColor = MaterialTheme.zoonk.selectedTint,
            ),
        border =
            FilterChipDefaults.filterChipBorder(
                enabled = enabled,
                selected = selected,
                borderColor = colors.outline,
                selectedBorderColor = pickedBorderColor(),
                disabledSelectedBorderColor = pickedBorderColor(),
                selectedBorderWidth = 1.dp,
            ),
    )
}
