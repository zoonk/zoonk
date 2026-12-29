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

/** [leadsTo] is what TalkBack says the press opens, where the label doesn't. */
data class StepMenuChoice(
    val icon: Int,
    val label: String,
    val leadsTo: String? = null,
    val onClick: () -> Unit,
)

/** Only the question on screen knows which option applies, including whether its instrument can play. */
@Composable
internal fun StepMenuOption(
    icon: Int,
    label: String,
    leadsTo: String? = null,
    onClick: () -> Unit,
) = StepMenuOptions(listOf(StepMenuChoice(icon, label, leadsTo, onClick)))

/** The screen's own choices in its menu, all from one call: a second would take the first's place. */
@Composable
internal fun StepMenuOptions(choices: List<StepMenuChoice>) {
    val menu = LocalStepMenuItem.current ?: return
    val current by rememberUpdatedState(choices)
    DisposableEffect(menu, choices.map { Triple(it.icon, it.label, it.leadsTo) }) {
        if (choices.isEmpty()) return@DisposableEffect onDispose {}
        val item: StepMenuItem = { close -> MenuChoices(choices, close) { current.getOrNull(it)?.onClick?.invoke() } }
        menu.value = item
        onDispose { if (menu.value === item) menu.value = null }
    }
}

@Composable
private fun MenuChoices(
    choices: List<StepMenuChoice>,
    close: () -> Unit,
    choose: (Int) -> Unit,
) {
    choices.forEachIndexed { index, choice ->
        DropdownMenuItem(
            text = { Text(choice.label) },
            leadingIcon = { Icon(painterResource(choice.icon), contentDescription = null) },
            modifier = choice.leadsTo?.let { Modifier.semantics { onClick(label = it, action = null) } } ?: Modifier,
            onClick = {
                close()
                choose(index)
            },
        )
    }
}
