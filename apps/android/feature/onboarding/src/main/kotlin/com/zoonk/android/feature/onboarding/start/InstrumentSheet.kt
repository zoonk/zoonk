package com.zoonk.android.feature.onboarding.start

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.feature.onboarding.InstrumentMark
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.api.models.InstrumentChoice

/** Every instrument we teach, for a goal to change to: a pick saves at once, and the goal's own closes it. */
@Composable
internal fun InstrumentSheet(
    instruments: List<InstrumentChoice>,
    value: String,
    onDismiss: () -> Unit,
    onPick: (String) -> Unit,
    pending: Boolean,
    failed: Boolean,
) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val title = stringResource(R.string.onboarding_row_instrument)

    TitledSheet(title = title, onDismiss = onDismiss) {
        ChoiceList(
            choices =
                instruments.map { instrument ->
                    Choice(
                        instrument.id.value,
                        instrument.name,
                        mark = { InstrumentMark(instrument, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                    )
                },
            value = picked.takeIf { pending } ?: value,
            label = title,
            readOnly = pending,
            busyValue = picked.takeIf { pending },
            onChange = {
                if (it == value) {
                    onDismiss()
                } else {
                    picked = it
                    onPick(it)
                }
            },
        )
        if (failed) Text(stringResource(R.string.onboarding_save_failed), color = MaterialTheme.colorScheme.error)
    }
}
