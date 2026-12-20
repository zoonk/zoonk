package com.zoonk.android.feature.player.steps

import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics

typealias StepMenuItem = @Composable (close: () -> Unit) -> Unit

val LocalStepMenuItem = staticCompositionLocalOf<MutableState<StepMenuItem?>?> { null }

/** Only the question on screen knows which option applies, including whether its instrument can play. */
@Composable
internal fun StepMenuOption(
    icon: Int,
    label: String,
    leadsTo: String? = null,
    onClick: () -> Unit,
) {
    val menu = LocalStepMenuItem.current ?: return
    val choose by rememberUpdatedState(onClick)
    DisposableEffect(menu, icon, label, leadsTo) {
        val item: StepMenuItem = { close ->
            val select = {
                close()
                choose()
            }
            DropdownMenuItem(
                text = { Text(label) },
                leadingIcon = { Icon(painterResource(icon), contentDescription = null) },
                modifier =
                    if (leadsTo == null) {
                        Modifier
                    } else {
                        Modifier.semantics { onClick(label = leadsTo, action = null) }
                    },
                onClick = select,
            )
        }
        menu.value = item
        onDispose { if (menu.value === item) menu.value = null }
    }
}
