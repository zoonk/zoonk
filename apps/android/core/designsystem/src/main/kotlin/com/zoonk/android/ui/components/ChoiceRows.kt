package com.zoonk.android.ui.components

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.zoonk

/**
 * One choice's rows, as every choice list draws them (main's `ChoiceRows`): they reach the sheet's edges, a picked
 * row takes the selected fill, and a divider between rows hides beside it.
 */
@Composable
fun <T> ChoiceRows(
    items: List<T>,
    selected: (T) -> Boolean,
    row: @Composable (T) -> Unit,
) {
    Column(Modifier.bleed(LIST_ITEM_INSET).selectableGroup()) {
        items.forEachIndexed { index, item ->
            if (index > 0) ListDivider(besideHighlight = selected(item) || selected(items[index - 1]))
            row(item)
        }
    }
}

@Composable
fun ChoiceRow(
    label: String,
    description: String?,
    selected: Boolean,
    onSelect: () -> Unit,
    enabled: Boolean = true,
    markRoom: String? = null,
    marked: Boolean = false,
    trailing: String? = null,
    supporting: (@Composable () -> Unit)? = listRowDescription(description),
) {
    val interaction = remember { MutableInteractionSource() }
    ListRow(
        headline = {
            // A mark that can come after the first frame, such as a recommendation: every row lays out room for
            // it, beside the label where it fits and under it where it doesn't, so it moves nothing when it comes.
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(label)
                markRoom?.let { room -> Eyebrow(room, if (marked) Modifier else Modifier.reservesRoom()) }
            }
        },
        modifier =
            Modifier.selectable(
                selected = selected,
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.RadioButton,
                onClick = onSelect,
            ),
        highlighted = selected,
        highlightColor = MaterialTheme.zoonk.selectedTint,
        interactionSource = interaction,
        supporting = supporting,
        meta = trailing?.let { { Text(it) } },
        trailing = { RadioButton(selected = selected, onClick = null, modifier = Modifier.controlInk(), enabled = enabled) },
    )
}
