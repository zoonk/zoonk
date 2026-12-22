package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.profile.SAYING_LIMIT
import com.zoonk.android.feature.profile.SayingsStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowPlus
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TextItemRow
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.scaffold.ResourceScaffold
import kotlinx.coroutines.launch
import java.util.UUID

internal class SayingsViewModel(
    private val store: SayingsStore,
) : ViewModel() {
    val page = Visit()
    val sheet = page.opening()
    val removedFailed = page.outcome<Unit>()
    val saved = sheet.outcome<Boolean>()
    var saving by mutableStateOf(false)
        private set

    fun save(
        id: UUID?,
        text: String,
    ) {
        if (saving) return
        val started = sheet.number
        saving = true
        viewModelScope.launch {
            val result = store.save(id, text)
            if (result != MutationResult.Obsolete) saved.send(started, result is MutationResult.Done)
            saving = false
        }
    }

    fun remove(id: UUID) {
        if (saving) return
        val started = page.number
        saving = true
        viewModelScope.launch {
            if (store.remove(id) is MutationResult.Failed) removedFailed.send(started, Unit)
            saving = false
        }
    }
}

@Composable
internal fun HowYouLearnScreen(
    app: AppContainer,
    navigator: AppNavigator,
    store: SayingsStore = app.sayings,
) {
    val vm = viewModel { SayingsViewModel(store) }
    VisitOf(vm.page)
    ActOn(vm.removedFailed) { app.snackbars.show(R.string.settings_preferences_save_failed) }
    val state by store.sayings.collectShown()
    var editing by rememberSaveable { mutableStateOf<UUID?>(null) }
    var original by rememberSaveable { mutableStateOf<String?>(null) }
    val title = stringResource(R.string.settings_how_you_learn)
    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { app.scope.launch { store.sayings.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { view ->
        ProfilePage(navigator, title) {
            PageTitleRow(title, Modifier.padding(horizontal = LIST_ITEM_INSET))
            Column {
                view.sayings.forEach { saying ->
                    key(saying.id) {
                        TextItemRow(
                            saying.text,
                            onEdit = {
                                editing = saying.id
                                original = saying.text
                            },
                            onDelete = { vm.remove(saying.id) },
                            enabled = !vm.saving,
                        )
                        ListDivider()
                    }
                }
                if (view.sayings.size < MAX_SAYINGS) {
                    ListRow(
                        headline = { Text(stringResource(R.string.profile_questions_add)) },
                        leading = { ListRowPlus() },
                        chevron = false,
                        onClick = {
                            editing = null
                            original = ""
                        },
                        enabled = !vm.saving,
                    )
                }
            }
        }
    }
    original?.let { initial ->
        VisitOf(vm.sheet)
        ActOn(vm.saved) { if (it) original = null else app.snackbars.show(R.string.settings_preferences_save_failed) }
        val field = rememberTextFieldState(initial)
        val text = field.text.toString().trim()
        TitledSheet(
            title = stringResource(if (editing == null) R.string.profile_questions_support_title else R.string.settings_edit_saying),
            onDismiss = { if (!vm.saving) original = null },
            footer = {
                TaskActions { main ->
                    TextButton(onClick = { original = null }, enabled = !vm.saving) { Text(stringResource(R.string.settings_cancel)) }
                    Button(
                        onClick = { vm.save(editing, text) },
                        enabled = text.isNotEmpty() && text != initial,
                        busy = vm.saving,
                        modifier = main,
                    ) { Text(stringResource(R.string.settings_save)) }
                }
            },
        ) {
            OutlinedTextField(
                state = field,
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = title },
                enabled = !vm.saving,
                maxLength = SAYING_LIMIT,
                lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 2),
                placeholder =
                    if (editing == null) {
                        { Text(stringResource(R.string.settings_saying_example)) }
                    } else {
                        null
                    },
            )
        }
    }
}

private const val MAX_SAYINGS = 30
