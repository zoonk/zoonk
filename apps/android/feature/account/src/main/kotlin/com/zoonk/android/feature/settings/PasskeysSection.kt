package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.EmailCodeForm
import com.zoonk.android.feature.account.PasskeyChange
import com.zoonk.android.feature.account.PasskeyResult
import com.zoonk.android.feature.account.failureMessage
import com.zoonk.android.feature.account.failureString
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.HostSheets
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.RowMenu
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.api.models.Passkey
import kotlinx.coroutines.launch

/** Main's "Passkeys" under the profile form. A device too old for passkeys still shows the account's, to rename or delete. */
@Composable
internal fun PasskeysSection(
    app: AppContainer,
    signedIn: SessionState.SignedIn,
) {
    val email = signedIn.account.user.email
    val loaded by app.passkeys.passkeys.collectShown()
    val scope = rememberCoroutineScope()
    val changes =
        viewModel(key = "passkeys:${signedIn.session.localId}") {
            PasskeysViewModel(app.passkeys, app.account, signedIn.session, email, createSavedStateHandle())
        }
    VisitOf(changes.visit)
    HostSheets(changes.window)
    ActOn(changes.failed) { app.snackbars.show(resultString(it)) }

    if (loaded is LoadState.Failed) {
        SettingsSection(stringResource(R.string.passkeys_title)) {
            Column(
                Modifier.padding(horizontal = LIST_ITEM_INSET, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    stringResource(R.string.country_load_failed),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                LoadFailureRetry(onRetry = { scope.launch { app.passkeys.passkeys.refresh() } }, inBar = false)
            }
        }
        return
    }

    val passkeys = loaded.value ?: return
    PasskeyList(passkeys, changes, canAdd = app.passkeys.isSupported)
    PasskeySheets(passkeys, changes, email)
}

@Composable
internal fun PasskeyList(
    passkeys: List<Passkey>,
    changes: PasskeysViewModel,
    canAdd: Boolean,
) {
    if (passkeys.isEmpty() && !canAdd) return
    val unconfirmed = changes.open.unconfirmed

    SettingsSection(stringResource(R.string.passkeys_title)) {
        passkeys.forEachIndexed { index, passkey ->
            if (index > 0) ListDivider()
            PasskeyRow(passkey, changes)
        }
        if (canAdd) {
            val label = stringResource(R.string.passkeys_add_label)
            ListRow(
                headline = { Text(label) },
                supporting =
                    listRowDescription(
                        stringResource(R.string.passkeys_add_confirm).takeIf {
                            passkeys.isNotEmpty() &&
                                unconfirmed == null
                        },
                    ),
                trailing = {
                    OutlinedButton(
                        onClick = changes::add,
                        modifier = Modifier.semantics { contentDescription = label },
                        enabled = changes.running == null,
                        busy = changes.running == PasskeyChange.Add && unconfirmed == null,
                        leadingIcon = { ButtonIcon(R.drawable.ic_add) },
                        size = ButtonSize.Small,
                    ) { Text(stringResource(R.string.passkeys_add), Modifier.clearAndSetSemantics {}) }
                },
            )
        }
        // Together, so the scroll never leaves the last line cut by the bar.
        Column(if (unconfirmed == null) Modifier else Modifier.revealWhenShown(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (unconfirmed != null) UnconfirmedChange(changes)
            if (canAdd) {
                Text(
                    stringResource(R.string.passkeys_description),
                    Modifier.padding(horizontal = LIST_ITEM_INSET, vertical = 4.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }
}

@Composable
private fun PasskeyRow(
    passkey: Passkey,
    changes: PasskeysViewModel,
) {
    val name = passkey.shownName()
    val locale = currentLocale()

    ListRow(
        headline = { Text(name) },
        supporting =
            listRowDescription(
                passkey.createdAt?.let {
                    stringResource(R.string.passkeys_added, formatMomentDay(it, locale, style = DateStyle.Short))
                },
            ),
        trailing = {
            RowMenu(
                name,
                onEdit = { changes.startRenaming(passkey.id) },
                onDelete = { changes.askToDelete(passkey.id) },
                edit = stringResource(R.string.passkeys_rename),
                enabled = changes.running == null,
            )
        },
    )
}

/** Stays until it's settled, so someone who lost the phone with their passkey has time to reach it. */
@Composable
private fun UnconfirmedChange(changes: PasskeysViewModel) {
    Column(Modifier.padding(horizontal = LIST_ITEM_INSET, vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            changes.codeFailed?.let { failureMessage(it) } ?: stringResource(R.string.passkeys_unconfirmed),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
        OutlinedButton(onClick = changes::emailCode, busy = changes.running != null, size = ButtonSize.Small) {
            Text(stringResource(R.string.passkeys_email_code))
        }
    }
}

@Composable
private fun PasskeySheets(
    passkeys: List<Passkey>,
    changes: PasskeysViewModel,
    email: String,
) {
    val open = changes.open

    passkeys.firstOrNull { it.id == open.renaming }?.let { passkey ->
        EditTextSheet(
            title = stringResource(R.string.passkeys_rename_title),
            label = stringResource(R.string.passkeys_name),
            value = passkey.name.orEmpty(),
            maxLength = MAX_NAME_LENGTH,
            saving = changes.isRenaming,
            onDismiss = changes::stopRenaming,
            onSave = changes::rename,
            error = changes.renameFailed?.let { failureMessage(it) },
            placeholder = stringResource(R.string.passkeys_name_placeholder),
        )
    }

    passkeys.firstOrNull { it.id == open.deleting }?.let { passkey ->
        val isDeleting = changes.running != null
        AlertDialog(
            onDismissRequest = changes::dismissDeletion,
            title = { Text(stringResource(R.string.passkeys_delete_title, passkey.shownName())) },
            text = { Text(stringResource(R.string.passkeys_delete_description)) },
            confirmButton = {
                TextButton(
                    onClick = changes::delete,
                    busy = isDeleting,
                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                ) { Text(stringResource(R.string.passkeys_delete)) }
            },
            dismissButton = {
                TextButton(onClick = changes::dismissDeletion, enabled = !isDeleting) { Text(stringResource(R.string.settings_cancel)) }
            },
        )
    }

    if (open.coding != null) {
        TitledSheet(stringResource(R.string.account_check_email_title), onDismiss = changes::closeCode) {
            EmailCodeForm(
                changes.code,
                email,
                submit = stringResource(R.string.passkeys_verify),
                leave = stringResource(R.string.settings_cancel),
                onLeave = changes::closeCode,
            )
        }
    }
}

@Composable
private fun Passkey.shownName(): String = name ?: stringResource(R.string.passkeys_unnamed)

private fun resultString(result: PasskeyResult): Int =
    when (result) {
        PasskeyResult.NotConfirmed -> R.string.passkeys_not_confirmed
        PasskeyResult.AlreadyAdded -> R.string.passkeys_already_added
        is PasskeyResult.Failed -> failureString(result.failure)
        else -> R.string.account_failure_passkey_change
    }

private const val MAX_NAME_LENGTH = 50
