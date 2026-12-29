package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.ProfileFields
import com.zoonk.android.feature.account.ProfileFormViewModel
import com.zoonk.android.feature.account.ProfileSaveFailure
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.PAGE_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.api.models.LearnerSummary

@Composable
fun ProfileScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session as? SessionState.SignedIn
    val form =
        signedIn?.takeUnless { it.isGuest }?.let {
            viewModel(key = "profile-form:${it.session.localId}") {
                ProfileFormViewModel(app.account, it.account.user, createSavedStateHandle())
            }
        }

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(R.string.settings_profile)) },
        columnWidth = SETTINGS_COLUMN_WIDTH,
        bottomBar =
            form?.let {
                {
                    TaskActions { main ->
                        Button(
                            onClick = it::save,
                            enabled = it.canSave && it.isChanged,
                            busy = it.isSaving,
                            modifier = main,
                        ) {
                            Text(stringResource(R.string.settings_save))
                        }
                    }
                }
            },
    ) { padding ->
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .consumeWindowInsets(padding)
                    .imePadding()
                    .verticalScroll(rememberBarScrollState()),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                modifier =
                    Modifier.settingsColumn(),
                verticalArrangement = Arrangement.spacedBy(PAGE_GAP),
            ) {
                PageTitleRow(stringResource(R.string.settings_profile), Modifier.padding(horizontal = LIST_ITEM_INSET))

                when {
                    signedIn == null -> {}

                    signedIn.isGuest -> {
                        Column(Modifier.padding(horizontal = LIST_ITEM_INSET), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                            Text(
                                text = stringResource(R.string.settings_profile_needs_account),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyLarge,
                            )
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { navigator.open(AppRoute.Login) },
                                ) { Text(stringResource(R.string.account_menu_create_account)) }
                                LogInAction(onClick = { navigator.open(AppRoute.Login) })
                            }
                        }
                    }

                    form != null -> {
                        Profile(app, form)
                        PasskeysSection(app, signedIn)
                    }

                    else -> {}
                }
            }
        }
    }
}

@Composable
private fun Profile(
    app: AppContainer,
    form: ProfileFormViewModel,
) {
    // A save's answer is a snackbar, so Save and the rows under it stay where they are.
    VisitOf(form.visit)
    ActOn(form.saved) { app.snackbars.show(R.string.settings_saved) }
    val summary by app.learnerSummary.summary.collectShown()

    Column(Modifier.padding(horizontal = LIST_ITEM_INSET), verticalArrangement = Arrangement.spacedBy(PAGE_GAP)) {
        CertificateNamePreview(form.name)
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            ProfileFields(form, hasPlus = summary.value?.tier == LearnerSummary.Tier.PLUS)
            ProfileSaveFailure(form)
        }
    }
}
