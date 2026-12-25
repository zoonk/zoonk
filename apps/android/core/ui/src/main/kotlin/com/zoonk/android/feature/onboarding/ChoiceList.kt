package com.zoonk.android.feature.onboarding

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DividerDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PickFocusGroup
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.controlInk
import com.zoonk.android.ui.components.layoutPart
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.pickIndex
import com.zoonk.android.ui.components.rememberFollowsPick
import com.zoonk.android.ui.theme.disabledEmphasis
import com.zoonk.android.ui.theme.zoonk

data class Choice<T>(
    val value: T,
    val label: String,
    val description: String? = null,
    val meta: String? = null,
    /** Drawn before the words, such as an instrument. */
    val mark: (@Composable () -> Unit)? = null,
)

/** Main's `OnboardingAnnouncer`: the setup reads this out above its steps, so the next step doesn't cut it off. */
val LocalOnboardingAnnounce = staticCompositionLocalOf<(String) -> Unit> { {} }

/**
 * One row per choice with its radio, flat on the page as main's, the words on the page's margin.
 * [onPick] hears a tap or a number key, so a one-answer question saves at once while the row shows
 * picked, and a Continue during that save can't send it again.
 */
@Composable
fun <T> ChoiceList(
    choices: List<Choice<T>>,
    value: T?,
    label: String,
    onChange: (T) -> Unit,
    modifier: Modifier = Modifier,
    onPick: ((T) -> Unit)? = null,
    readOnly: Boolean = false,
    busyValue: T? = null,
    afterChoice: @Composable (T) -> Unit = {},
) {
    val announce = LocalOnboardingAnnounce.current
    val resources = LocalResources.current
    val choose = { choice: Choice<T> ->
        if (!readOnly) {
            onChange(choice.value)
            onPick?.let { pick ->
                pick(choice.value)
                announce(resources.getString(R.string.onboarding_you_picked, choice.label))
            }
        }
    }

    PickFocusGroup { followsPick ->
        Column(
            modifier =
                modifier
                    .bleed(LIST_ITEM_INSET)
                    .layoutPart(LayoutPart.CHOICES, LayoutPart.Part.Group, gap = DividerDefaults.Thickness)
                    .selectableGroup()
                    .then(followsPick)
                    .semantics { contentDescription = label },
        ) {
            choices.forEachIndexed { index, choice ->
                val selected = choice.value == value
                if (index > 0) ListDivider(besideHighlight = selected || choices[index - 1].value == value)
                val interaction = remember { MutableInteractionSource() }
                ListRow(
                    headline = { Text(choice.label) },
                    busy = busyValue != null && choice.value == busyValue,
                    meta = choice.meta?.let { { Text(it) } },
                    interactionSource = interaction,
                    leading = choice.mark,
                    highlighted = selected,
                    highlightColor = MaterialTheme.zoonk.selectedTint,
                    modifier =
                        Modifier
                            .focusRequester(rememberFollowsPick(selected))
                            .onPreviewKeyEvent { event ->
                                val numbered = event.key.pickIndex()?.let(choices::getOrNull)
                                if (event.type == KeyEventType.KeyUp && numbered != null) {
                                    choose(numbered)
                                    true
                                } else {
                                    false
                                }
                            }.selectable(
                                selected = selected,
                                interactionSource = interaction,
                                indication = null,
                                enabled = !readOnly,
                                role = Role.RadioButton,
                            ) { choose(choice) },
                    supporting = listRowDescription(choice.description),
                    trailing = { RadioButton(selected = selected, onClick = null, modifier = Modifier.controlInk()) },
                )
                afterChoice(choice.value)
            }
        }
    }
}

/**
 * A row's own edit: a pick shows and stays busy while it saves, and picking [value] again only calls [onDismiss].
 */
@Composable
fun SavingChoiceList(
    choices: List<Choice<String>>,
    value: String?,
    label: String,
    pending: Boolean,
    onDismiss: () -> Unit,
    onPick: (String) -> Unit,
) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val saving = picked.takeIf { pending }
    ChoiceList(
        choices = choices,
        value = saving ?: value,
        label = label,
        readOnly = pending,
        busyValue = saving,
        onChange = {
            if (it == value) {
                onDismiss()
            } else {
                picked = it
                onPick(it)
            }
        },
    )
}

/**
 * Several answers at once, one row per choice with its checkbox; with [max], the other rows are disabled once that many are picked.
 * While [readOnly], as a save runs, every row is disabled, as main's.
 */
@Composable
fun <T> CheckList(
    choices: List<Choice<T>>,
    value: List<T>,
    label: String,
    onToggle: (T) -> Unit,
    modifier: Modifier = Modifier,
    max: Int? = null,
    readOnly: Boolean = false,
    canPick: ((T) -> Boolean)? = null,
    afterChoice: @Composable (T) -> Unit = {},
) {
    val full = max != null && value.size >= max

    Column(
        modifier
            .bleed(LIST_ITEM_INSET)
            .layoutPart(LayoutPart.CHOICES, LayoutPart.Part.Group, gap = DividerDefaults.Thickness)
            .semantics { contentDescription = label },
    ) {
        choices.forEachIndexed { index, choice ->
            val checked = choice.value in value
            if (index > 0) ListDivider(besideHighlight = checked || choices[index - 1].value in value)
            val interaction = remember { MutableInteractionSource() }
            val open = !readOnly && (canPick?.invoke(choice.value) ?: (checked || !full))
            // A disabled option is dimmed in its words' own colors (Material's disabled emphasis), so what it draws
            // stays its words' color, and the box takes Material's disabled look.
            val dim = { color: Color -> if (open) Color.Unspecified else color.disabledEmphasis() }
            ListRow(
                headline = { Text(choice.label, color = dim(MaterialTheme.colorScheme.onSurface)) },
                interactionSource = interaction,
                highlighted = checked,
                highlightColor = MaterialTheme.zoonk.selectedTint,
                modifier =
                    Modifier.toggleable(
                        value = checked,
                        interactionSource = interaction,
                        indication = null,
                        enabled = open,
                        role = Role.Checkbox,
                    ) {
                        onToggle(choice.value)
                    },
                supporting = listRowDescription(choice.description, dim(MaterialTheme.colorScheme.onSurfaceVariant)),
                trailing = { Checkbox(checked = checked, onCheckedChange = null, modifier = Modifier.controlInk(), enabled = open) },
            )
            afterChoice(choice.value)
        }
    }
}
