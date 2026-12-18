package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyGlassesPicker
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.BuddyPicker
import com.zoonk.android.ui.characters.customBuddyName
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.TitledSheet

/**
 * Main's buddy editor, in Preferences and on the buddy tab: its kind and name, and its glasses
 * where the learner's [ownedGlasses] are given (Preferences). It stays open until the change saves.
 */
@Composable
fun BuddyEditor(
    look: BuddyLook,
    name: String,
    isSaving: Boolean,
    saveFailed: Boolean,
    onClose: () -> Unit,
    onSave: (BuddyKind, BuddyGlasses, String) -> Unit,
    knownKind: Boolean,
    knownGlasses: Boolean,
    ownedGlasses: Set<BuddyGlasses>? = null,
) {
    var kind by rememberSaveable { mutableStateOf(look.kind) }
    var glasses by rememberSaveable { mutableStateOf(look.glasses) }
    var selectedKind by rememberSaveable { mutableStateOf(knownKind) }
    var selectedGlasses by rememberSaveable { mutableStateOf(knownGlasses) }
    val typed = rememberTextFieldState(name)
    val custom = customBuddyName(kind, typed.text)

    TitledSheet(
        title = stringResource(R.string.settings_preferences_buddy),
        onDismiss = onClose,
        footer = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (saveFailed) InlineFailure(stringResource(R.string.settings_preferences_save_failed))
                Button(
                    onClick = { onSave(kind, glasses, custom.orEmpty()) },
                    modifier = Modifier.fillMaxWidth(),
                    busy = isSaving,
                    enabled = selectedKind && selectedGlasses,
                    size = ButtonSize.Large,
                ) {
                    Text(stringResource(R.string.settings_save))
                }
            }
        },
    ) {
        BuddyPicker(
            kind = kind,
            name = typed,
            onSelect = {
                kind = it
                selectedKind = true
            },
            glasses = glasses,
            look = look,
        )
        if (ownedGlasses != null) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(stringResource(R.string.buddy_glasses), style = MaterialTheme.typography.titleSmall)
                BuddyGlassesPicker(
                    look = look.copy(kind = kind),
                    owned = ownedGlasses,
                    selected = glasses,
                    onSelect = {
                        glasses = it
                        selectedGlasses = true
                    },
                )
            }
        }
    }
}
