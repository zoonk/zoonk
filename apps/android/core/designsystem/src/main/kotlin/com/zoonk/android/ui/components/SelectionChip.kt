package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.TOGGLE_SHAPE
import com.zoonk.android.ui.theme.zoonk

@Composable
fun SelectionChips(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val gap = Arrangement.spacedBy(8.dp)
    DrawnBox {
        FlowRow(modifier, horizontalArrangement = gap, verticalArrangement = gap) { content() }
    }
}

/**
 * A pick among a few short answers, picked as main's toggles and the week's days are: an ink line on the picked
 * tint, with no check, so every picked option on a screen reads one way.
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
        shape = TOGGLE_SHAPE,
        selected = selected,
        onClick = onClick,
        enabled = enabled,
        label = { Text(text) },
        trailingIcon = trailingIcon,
        modifier = modifier.heightIn(min = 40.dp).then(if (role != null) Modifier.semantics { this.role = role } else Modifier),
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
