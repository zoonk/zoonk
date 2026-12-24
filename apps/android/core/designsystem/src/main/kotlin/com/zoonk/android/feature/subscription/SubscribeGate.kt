package com.zoonk.android.feature.subscription

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.HeldSlot
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.scaffold.barNoteAlignment
import com.zoonk.android.ui.scaffold.barNoteTextAlign

/** Main's `GateWords`: what stopped, and at most one line under it. */
@Composable
fun GateWords(
    title: String?,
    line: String?,
    modifier: Modifier = Modifier,
    said: String? = null,
) {
    val align = barNoteTextAlign()
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp), horizontalAlignment = barNoteAlignment()) {
        title?.let { Text(it, style = MaterialTheme.typography.titleSmall, textAlign = align) }
        line?.let {
            Text(
                it,
                modifier = Modifier.saidAs(said),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                // A wait that counts down keeps its width as its digits change.
                style = MaterialTheme.typography.bodyMedium.let { if (said == null) it else it.copy(fontFeatureSettings = "tnum") },
                textAlign = align,
            )
        }
    }
}

/** A line that counts down is heard as [said], so TalkBack reads the wait once and not again every second. */
fun Modifier.saidAs(said: String?): Modifier = if (said == null) this else clearAndSetSemantics { contentDescription = said }

/** The one action that leads to paying: small in place of what the learner tried, [ButtonSize.Large] as a sheet's own action. */
@Composable
fun SubscribeButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: ButtonSize = ButtonSize.Small,
) {
    OutlinedButton(onClick = onClick, modifier = modifier, size = size) { Text(stringResource(R.string.subscription_subscribe)) }
}

/** A guest's way on, where a subscriber's would be [SubscribeButton]. */
@Composable
fun CreateAccountButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: ButtonSize = ButtonSize.Small,
) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier,
        size = size,
        leadingIcon = { ButtonIcon(R.drawable.ic_person_add) },
    ) { Text(stringResource(R.string.limit_create_account)) }
}

/** Beside a bar's "Create a free account", for a guest whose account is already made: logging in brings this plan into it. */
@Composable
fun LogInAction(
    onClick: () -> Unit,
    enabled: Boolean = true,
) {
    QuietAction(onClick = onClick, enabled = enabled) { Text(stringResource(R.string.gate_log_in)) }
}

/**
 * Main's `SubscribeGate`: where a learner tried something that needs a subscription, in place of
 * what they asked for, on the column's edge with no card or icon. Nothing announces it before the try.
 *
 * - [title] is null under a heading that already says what needs the subscription.
 * - [line] is at most one sentence, only where the learner would otherwise think they're stuck.
 * - [action] is one way on that isn't paying, such as "See plan", after "Subscribe".
 */
@Composable
fun SubscribeGate(
    title: String?,
    onSubscribe: () -> Unit,
    modifier: Modifier = Modifier,
    line: String? = null,
    action: (@Composable () -> Unit)? = null,
) {
    GateLayout(title, line, modifier) {
        SubscribeButton(onSubscribe)
        action?.invoke()
    }
}

/** [SubscribeGate]'s place for a guest, whose one way on is an account: what stopped, and "Create a free account" beside "Log in". */
@Composable
fun CreateAccountGate(
    title: String?,
    onCreateAccount: () -> Unit,
    modifier: Modifier = Modifier,
    line: String? = null,
) {
    GateLayout(title, line, modifier) {
        CreateAccountButton(onCreateAccount)
        TextButton(onClick = onCreateAccount, size = ButtonSize.Small) { Text(stringResource(R.string.gate_log_in)) }
    }
}

/** [GateWords] over the gate's buttons, read out when it appears. */
@Composable
private fun GateLayout(
    title: String?,
    line: String?,
    modifier: Modifier = Modifier,
    buttons: (@Composable () -> Unit)?,
) {
    Column(
        modifier.semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.Start,
    ) {
        GateWords(title, line)
        buttons?.let {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { it() }
        }
    }
}
