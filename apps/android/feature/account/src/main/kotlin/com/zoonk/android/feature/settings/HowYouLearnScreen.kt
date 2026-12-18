package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.collectShown
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowPlus
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TextButton
import com.zoonk.api.models.LessonOrder
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
internal fun HowYouLearnScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val store = app.studySettings
    val state by store.preferences.collectShown()
    val scope = rememberCoroutineScope()
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    var draft by rememberSaveable { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }

    fun submit(change: suspend () -> MutationResult<*>) {
        if (saving) return
        saving = true
        scope.launch {
            when (change()) {
                is MutationResult.Done -> editing = null
                is MutationResult.Failed -> app.snackbars.show(R.string.settings_preferences_save_failed)
                MutationResult.Obsolete -> Unit
            }
            saving = false
        }
    }
    val title = stringResource(R.string.settings_how_you_learn)
    ProfilePage(navigator, title) {
        PageHeader(title, null as String?, Modifier.padding(horizontal = LIST_ITEM_INSET))
        when (val shown = state) {
            is LoadState.Loaded -> {
                Column {
                    shown.value.sayings.forEach { saying ->
                        ListRow(
                            headline = { Text(saying.text) },
                            onClick = {
                                editing = saying.id.toString()
                                draft = saying.text
                            },
                            enabled = !saving,
                            trailing = {
                                TextButton(
                                    onClick = { submit { store.remove(saying.id) } },
                                    enabled = !saving,
                                ) { Text(stringResource(R.string.settings_remove_saying)) }
                            },
                        )
                    }
                    ListRow(
                        headline = { Text(stringResource(R.string.settings_add)) },
                        leading = { ListRowPlus() },
                        chevron = false,
                        onClick = {
                            editing = ""
                            draft = ""
                        },
                        enabled = !saving,
                    )
                }
                shown.value.order?.let { order ->
                    SectionHeader(order.goalTitle, Modifier.padding(horizontal = LIST_ITEM_INSET))
                    val label = stringResource(R.string.settings_study_order)
                    SelectionChips(Modifier.padding(horizontal = LIST_ITEM_INSET).semantics { contentDescription = label }) {
                        listOf(
                            LessonOrder.TRY_FIRST to R.string.settings_situations_first,
                            LessonOrder.EXPLAIN_FIRST to R.string.settings_explanations_first,
                        ).forEach { (choice, name) ->
                            SelectionChip(
                                stringResource(name),
                                order.value == choice,
                                { submit { store.order(order.goalId, choice) } },
                                enabled = !saving,
                            )
                        }
                    }
                    if (order.followsStudy) {
                        Text(
                            stringResource(R.string.settings_follows_study),
                            modifier = Modifier.padding(horizontal = LIST_ITEM_INSET),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            is LoadState.Failed -> {
                LoadFailedMessage(onRetry = { scope.launch { store.preferences.refresh() } })
            }

            else -> {
                PageLoading()
            }
        }
    }
    editing?.let { key ->
        val field = rememberTextFieldState(initialText = draft)
        AlertDialog(
            onDismissRequest = { if (!saving) editing = null },
            title = {
                Text(
                    stringResource(if (key.isEmpty()) R.string.profile_questions_support_title else R.string.settings_edit_saying),
                )
            },
            text = {
                OutlinedTextField(
                    state = field,
                    maxLength = 300,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !saving,
                    placeholder = { Text(stringResource(R.string.settings_saying_example)) },
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        val text = field.text.toString().trim()
                        submit { store.save(key.takeIf { it.isNotEmpty() }?.let(UUID::fromString), text) }
                    },
                    enabled = !saving && field.text.isNotBlank(),
                ) { Text(stringResource(R.string.settings_save)) }
            },
            dismissButton = {
                TextButton(
                    onClick = { editing = null },
                    enabled = !saving,
                ) { Text(stringResource(R.string.settings_cancel)) }
            },
        )
    }
}
