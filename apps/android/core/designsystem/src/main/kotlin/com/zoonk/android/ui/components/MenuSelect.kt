package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenu
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import com.zoonk.android.app.HoldsWork

/** Main's `NativeSelect`: one of [options], the picked one showing in a field named [label], or [placeholder] while none is. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T> MenuSelect(
    label: String,
    options: List<T>,
    value: T?,
    optionLabel: @Composable (T) -> String,
    onPick: (T) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    placeholder: String? = null,
    showLabel: Boolean = true,
    valueLabel: String? = null,
    optionDescription: ((T) -> String)? = null,
) {
    var expanded by rememberSaveable { mutableStateOf(false) }

    HoldsWork(expanded)
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it && enabled }, modifier = modifier) {
        val option = value?.let { optionLabel(it) }.orEmpty()
        val spoken = value?.let { optionDescription?.invoke(it) } ?: option
        OutlinedTextField(
            state = readOnlyFieldState(valueLabel ?: option),
            modifier =
                Modifier
                    .fillMaxWidth()
                    .menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable, enabled)
                    .then(if ((valueLabel ?: option) != spoken) Modifier.semantics { stateDescription = spoken } else Modifier)
                    .then(if (showLabel) Modifier else Modifier.semantics { contentDescription = label }),
            enabled = enabled,
            readOnly = true,
            label = label.takeIf { showLabel },
            placeholder = placeholder?.let { { Text(it) } },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
            lineLimits = TextFieldLineLimits.SingleLine,
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = {
                        val description = optionDescription?.invoke(option)
                        val semantics = description?.let { Modifier.clearAndSetSemantics { contentDescription = it } }
                        Text(optionLabel(option), semantics ?: Modifier)
                    },
                    onClick = {
                        expanded = false
                        onPick(option)
                    },
                    contentPadding = ExposedDropdownMenuDefaults.ItemContentPadding,
                )
            }
        }
    }
}
