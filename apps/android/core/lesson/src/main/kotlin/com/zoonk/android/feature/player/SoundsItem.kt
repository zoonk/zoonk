package com.zoonk.android.feature.player

import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import com.zoonk.android.R

/** Whether answers make a sound, in the lesson's "…" menu. */
@Composable
fun SoundsItem(
    enabled: Boolean,
    onChange: (Boolean) -> Unit,
    saving: Boolean = false,
) {
    DropdownMenuItem(
        text = { Text(stringResource(R.string.settings_preferences_sounds)) },
        onClick = { onChange(!enabled) },
        enabled = !saving,
        modifier =
            Modifier.semantics {
                role = Role.Switch
                toggleableState = ToggleableState(enabled)
            },
        leadingIcon = { Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null) },
        trailingIcon = { Switch(checked = enabled, onCheckedChange = null, enabled = !saving) },
    )
}
