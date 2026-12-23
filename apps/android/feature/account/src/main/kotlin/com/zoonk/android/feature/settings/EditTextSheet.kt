package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet

/** Main's `EditTextDialog`: a sheet that edits one text. Save stays off until the text is there and differs from [value]. */
@Composable
internal fun EditTextSheet(
    title: String,
    /** The field's name, read to screen readers. */
    label: String,
    value: String,
    maxLength: Int,
    saving: Boolean,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit,
    description: String? = null,
    error: String? = null,
    placeholder: String? = null,
) {
    val field = rememberTextFieldState(value)
    val text = field.text.toString().trim()

    TitledSheet(
        title = title,
        onDismiss = { if (!saving) onDismiss() },
        footer = {
            TaskActions { main ->
                TextButton(onClick = onDismiss, enabled = !saving) { Text(stringResource(R.string.settings_cancel)) }
                Button(
                    onClick = { onSave(text) },
                    enabled = text.isNotEmpty() && text != value,
                    busy = saving,
                    modifier = main,
                ) { Text(stringResource(R.string.settings_save)) }
            }
        },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            description?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            OutlinedTextField(
                state = field,
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = label },
                enabled = !saving,
                maxLength = maxLength,
                lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 2),
                placeholder = placeholder?.let { { Text(it) } },
                supportingText = error?.let { { Text(it) } },
                isError = error != null,
            )
        }
    }
}
