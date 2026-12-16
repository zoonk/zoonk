package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.zoonk.android.R
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.wrappedAs

/**
 * Main's `SelectRow`: a setting as one of a list's rows, its [icon] and [label], the pick [shown] at its end, and
 * every one of [options] a tap away in a menu. While a pick saves ([pending]), the row waits.
 */
@Composable
fun <T> SelectRow(
    @DrawableRes icon: Int,
    label: String,
    shown: String,
    options: List<T>,
    optionLabel: @Composable (T) -> String,
    onPick: (T) -> Unit,
    modifier: Modifier = Modifier,
    pending: Boolean = false,
) {
    var open by rememberSaveable { mutableStateOf(false) }

    Box(modifier) {
        SelectRow(icon, label, shown, onOpen = { open = true }, pending = pending)
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(optionLabel(option)) },
                    onClick = {
                        open = false
                        onPick(option)
                    },
                )
            }
        }
    }
}

@Composable
fun SelectRow(
    @DrawableRes icon: Int,
    label: String,
    shown: String,
    onOpen: () -> Unit,
    pending: Boolean = false,
) {
    ListRow(
        headline = { Text(label) },
        onClick = onOpen,
        enabled = !pending,
        focusableWhenDisabled = true,
        busy = pending,
        leading = { MarkIcon(icon) },
        meta = { SettingValue(shown) },
        trailing = if (pending) null else ({ EndGlyph(R.drawable.ic_row_select, MaterialTheme.colorScheme.onSurfaceVariant) }),
        chevron = false,
    )
}

@Composable
fun SettingValue(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
) {
    val typography = MaterialTheme.typography
    Text(text, modifier, color = color, style = typography.bodySmall.withTabularFigures().wrappedAs(typography.labelLarge))
}
