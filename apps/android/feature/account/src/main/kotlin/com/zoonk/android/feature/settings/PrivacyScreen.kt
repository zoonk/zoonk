package com.zoonk.android.feature.settings

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.AuthStatus
import com.zoonk.android.feature.account.EmailCodeField
import com.zoonk.android.feature.account.EmailCodeStatus
import com.zoonk.android.feature.account.failureMessage
import com.zoonk.android.feature.subscription.deletionPlusNotices
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DestructiveButton
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TextButton
import kotlinx.coroutines.launch

/** A switch that didn't save is put back, and the page says so in the app's snackbars, on the visit that flipped it. */
class PrivacyViewModel(
    private val profile: LearningProfileStore,
) : ViewModel() {
    val visit = Visit()

    val saveFailed = visit.outcome<Unit>()

    fun setShareUsageData(share: Boolean) {
        val started = visit.number
        viewModelScope.launch { if (!profile.setShareUsageData(share)) saveFailed.send(started, Unit) }
    }
}

/**
 * Main's Privacy page: sharing usage data for anyone with a profile and the companies that see them, then, for an
 * account, a copy of its data and deleting it.
 */
@Composable
fun PrivacyScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = (session as? SessionState.SignedIn)?.takeUnless { it.isGuest }
    val profile by app.learningProfile.profile.collectShown()
    val summary by app.learnerSummary.summary.collectShown()
    val privacy = viewModel { PrivacyViewModel(app.learningProfile) }
    VisitOf(privacy.visit)
    ActOn(privacy.saveFailed) { app.snackbars.show(R.string.settings_preferences_save_failed) }
    val scope = rememberCoroutineScope()

    SettingsPageScaffold(stringResource(R.string.settings_privacy), onBack = { navigator.back() }) {
        when (val state = profile) {
            is LoadState.Loaded -> {
                // The learner's own choice, or with none yet what the summary resolved for where they are.
                SwitchRow(
                    title = stringResource(R.string.settings_preferences_share_usage_data),
                    description = stringResource(R.string.settings_preferences_share_usage_data_description),
                    checked = state.value.shareUsageData ?: (summary.value?.analytics?.usageDataSharing == true),
                    onCheckedChange = privacy::setShareUsageData,
                )
            }

            is LoadState.Failed -> {
                LoadFailedMessage(onRetry = { scope.launch { app.learningProfile.profile.refresh() } })
            }

            LoadState.Loading -> {
                PageLoading()
            }

            LoadState.Idle, LoadState.Empty -> {}
        }

        SharedCompanies(app)
        BlockedPeople(app)
        signedIn?.let { YourData(app, navigator, it) }
    }
}

@Composable
private fun YourData(
    app: AppContainer,
    navigator: AppNavigator,
    signedIn: SessionState.SignedIn,
) {
    val files = LocalContext.current.applicationContext.contentResolver
    val data =
        viewModel(key = "your-data:${signedIn.session.localId}") {
            YourDataViewModel(app.account, signedIn.session, signedIn.account.user.email, createSavedStateHandle(), files::openOutputStream)
        }
    VisitOf(data.visit)
    val export =
        rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
            if (uri != null) data.export(uri)
        }

    SettingsSection(stringResource(R.string.settings_your_data)) {
        val copy = stringResource(R.string.settings_download_data)
        ListRow(
            headline = { Text(copy) },
            trailing = {
                val download = stringResource(R.string.settings_download)
                OutlinedButton(
                    onClick = { export.launch(EXPORT_FILE_NAME) },
                    modifier = Modifier.semantics { contentDescription = "$download, $copy" },
                    busy = data.isExporting,
                    leadingIcon = { ButtonIcon(R.drawable.ic_download) },
                    size = ButtonSize.Small,
                ) {
                    Text(download)
                }
            },
        )
        if (data.exportFailed) AuthStatus(stringResource(R.string.settings_download_failed), Modifier.padding(horizontal = LIST_ITEM_INSET))
        ListRow(
            headline = { Text(stringResource(R.string.settings_your_account)) },
            trailing = {
                val spoken = stringResource(R.string.settings_delete_account)
                DestructiveButton(
                    onClick = data::askToDelete,
                    modifier = Modifier.semantics { contentDescription = spoken },
                    size = ButtonSize.Small,
                ) {
                    Text(stringResource(R.string.settings_delete_ellipsis))
                }
            },
        )
    }

    val account by app.subscriptions.account.collectShown()
    val provider =
        account.value
            ?.account
            ?.subscription
            ?.provider
    val plusNotices =
        deletionPlusNotices(app.subscriptions.websiteSubscription, provider, providerUnknown = account.value == null)
    DeletionDialogs(app, navigator, data, signedIn, plusNotices)
}

@Composable
private fun DeletionDialogs(
    app: AppContainer,
    navigator: AppNavigator,
    data: YourDataViewModel,
    signedIn: SessionState.SignedIn,
    plusNotices: List<String>,
) {
    val email = signedIn.account.user.email
    val context = LocalContext.current

    when (data.deletionStep) {
        DeletionStep.None -> {}

        DeletionStep.Confirm -> {
            AlertDialog(
                onDismissRequest = data::dismissDeletion,
                title = { Text(stringResource(R.string.settings_delete_confirm_title)) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(stringResource(R.string.settings_delete_confirm_description))
                        plusNotices.forEach { Text(it) }
                        data.deletionFailure?.let { AuthStatus(failureMessage(it)) }
                    }
                },
                confirmButton = { DeleteButton(R.string.settings_delete_my_account, data.isDeleting, data::delete) },
                dismissButton = {
                    TextButton(
                        onClick = data::dismissDeletion,
                        enabled = !data.isDeleting,
                    ) { Text(stringResource(R.string.settings_cancel)) }
                },
            )
        }

        DeletionStep.Code -> {
            val code = data.code

            AlertDialog(
                onDismissRequest = data::dismissDeletion,
                title = { Text(stringResource(R.string.settings_delete_code_title)) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(stringResource(R.string.settings_delete_code_description, email))
                        EmailCodeField(code)
                        if (code.failure != null || code.resend != null) EmailCodeStatus(code)
                    }
                },
                confirmButton = {
                    if (code.needsNewCode) {
                        TextButton(onClick = code::sendAgain, busy = code.isSending) {
                            Text(stringResource(R.string.account_send_new_code))
                        }
                    } else {
                        DeleteButton(R.string.settings_delete_verify, data.isDeleting, data::delete, enabled = code.canSubmit)
                    }
                },
                dismissButton = {
                    TextButton(
                        onClick = data::dismissDeletion,
                        enabled = !data.isDeleting,
                    ) { Text(stringResource(R.string.settings_cancel)) }
                },
            )
        }

        DeletionStep.AppleNote -> {
            AlertDialog(
                onDismissRequest = {},
                title = { Text(stringResource(R.string.settings_account_deleted_title)) },
                text = { Text(stringResource(R.string.settings_apple_not_revoked)) },
                confirmButton = { TextButton(onClick = data::finish) { Text(stringResource(R.string.settings_done)) } },
                dismissButton = {
                    TextButton(onClick = { openWebPage(context, APPLE_ID_MANAGE_URL) }) {
                        Text(stringResource(R.string.settings_manage_apple))
                    }
                },
            )
        }

        // Leaves first: forgetting the session would take this page away before it could.
        DeletionStep.Deleted -> {
            LaunchedEffect(Unit) {
                navigator.popToRoots()
                navigator.showRoot(AppTab.Today)
                app.scope.launch {
                    app.account.forgetDeletedAccount(signedIn.session)
                    app.snackbars.show(R.string.settings_account_deleted)
                }
            }
        }
    }
}

@Composable
private fun DeleteButton(
    text: Int,
    isDeleting: Boolean,
    onClick: () -> Unit,
    enabled: Boolean = true,
) {
    TextButton(
        busy = isDeleting,
        onClick = onClick,
        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
        enabled = enabled,
    ) { Text(stringResource(text)) }
}

private const val EXPORT_FILE_NAME = "zoonk-data.json"
private const val APPLE_ID_MANAGE_URL = "https://account.apple.com/account/manage"
