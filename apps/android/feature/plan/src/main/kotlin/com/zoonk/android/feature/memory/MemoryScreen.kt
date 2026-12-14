package com.zoonk.android.feature.memory

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.iconButtonEdge
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.pageListMargin
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.api.models.Memory
import com.zoonk.api.models.MemoryCategory
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemorySource
import com.zoonk.api.models.ProfileQuestion
import kotlinx.coroutines.launch

/** Main's memory page: the switch, and what Zoonk remembers by label. */
@Composable
fun MemoryScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val memory by app.memory.memory.collectShown()
    val screen = viewModel { MemoryViewModel(app.memory, createSavedStateHandle()) }
    val scope = rememberCoroutineScope()
    VisitOf(screen.visit)
    val removal = screen.removal
    LaunchedEffect(removal) {
        if (removal == null) return@LaunchedEffect
        val message =
            when (removal.status) {
                MemoryUndo.Failed -> R.string.memory_undo_retry
                MemoryUndo.Changed -> R.string.memory_undo_failed
                else -> R.string.memory_removed
            }
        val action = R.string.memory_undo.takeIf { removal.status.canUndo }
        val result = app.snackbars.showForResult(message, action)
        screen.finishRemoval(removal, undo = result == SnackbarResult.ActionPerformed)
    }

    PageScaffold(onBack = {
        navigator.back()
    }, title = { Text(stringResource(R.string.settings_memory)) }, columnWidth = COLUMN_WIDTH) { padding ->
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState()),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                modifier =
                    Modifier
                        .widthIn(max = COLUMN_WIDTH)
                        .fillMaxWidth()
                        .padding(horizontal = pageListMargin())
                        .padding(top = pagePadding().calculateTopPadding(), bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(28.dp),
            ) {
                PageTitleRow(stringResource(R.string.settings_memory), Modifier.padding(horizontal = LIST_ITEM_INSET))

                when (val state = memory) {
                    is LoadState.Loaded -> {
                        Loaded(state.value, screen, navigator)
                    }

                    is LoadState.Failed -> {
                        LoadFailedMessage(
                            onRetry = { scope.launch { app.memory.memory.refresh() } },
                            Modifier.padding(horizontal = LIST_ITEM_INSET),
                        )
                    }

                    LoadState.Idle, LoadState.Loading, LoadState.Empty -> {
                        CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
                    }
                }
            }
        }
    }
}

@Composable
private fun Loaded(
    memory: Memory,
    screen: MemoryViewModel,
    navigator: AppNavigator,
) {
    val groups =
        MemoryCategory.entries
            .filterNot { it == MemoryCategory.UNKNOWN_DEFAULT_OPEN_API }
            .map { category ->
                category to memory.facts.filter { it.category == category }
            }.filter { it.second.isNotEmpty() }

    ListRow(
        headline = { Text(stringResource(R.string.memory_use)) },
        supporting = listRowDescription(stringResource(R.string.memory_use_description)),
        trailing = { Switch(checked = memory.enabled, onCheckedChange = null) },
        modifier = Modifier.toggleable(value = memory.enabled, role = Role.Switch, onValueChange = screen::setEnabled),
    )

    if (screen.saveFailed) {
        Text(
            text = stringResource(R.string.memory_save_failed),
            modifier = Modifier.padding(horizontal = LIST_ITEM_INSET).semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
    }

    if (groups.isEmpty()) {
        if (memory.enabled) {
            Text(
                text = stringResource(R.string.memory_empty),
                modifier = Modifier.padding(horizontal = LIST_ITEM_INSET),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    } else {
        groups.forEach { (category, facts) ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SectionHeader(categoryName(category), Modifier.padding(horizontal = LIST_ITEM_INSET))
                facts.forEachIndexed { index, fact ->
                    if (index > 0) ListDivider()
                    FactRow(
                        fact,
                        isUsed = memory.enabled,
                        onEdit = { screen.openEdit(fact.id) },
                        onDelete = { screen.deleteFact(fact.id) },
                        onEditProfile =
                            fact.source?.takeIf { it.kind == MemorySource.Kind.PROFILE }?.id?.let { id ->
                                val opensQuestion = memory.enabled || id == ProfileQuestion.LEARNING_SUPPORT.value
                                { navigator.open(if (opensQuestion) AppRoute.ProfileQuestionEdit(id) else AppRoute.AboutYou) }
                            },
                    )
                }
            }
        }
    }

    screen.factEdit?.let { edit ->
        memory.facts.find { it.id == edit.id }?.let { fact ->
            key(edit.id) { EditFactDialog(fact, edit, onClose = screen::closeEdit, onSave = screen::saveEdit) }
        }
    }
}

@Composable
private fun FactRow(
    fact: MemoryFact,
    /** Off, the note stays but goes unused, so it's drawn muted. */
    isUsed: Boolean,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    onEditProfile: (() -> Unit)? = null,
) {
    var isMenuOpen by rememberSaveable { mutableStateOf(false) }

    val day = factDate(fact)
    val source = sourceName(fact)

    // Main's row: a mark for how Zoonk learned it, the note, and its source inside the menu.
    ListRow(
        headline = { Text(fact.statement, color = if (isUsed) Color.Unspecified else MaterialTheme.colorScheme.onSurfaceVariant) },
        leading = {
            PlaceMark(if (fact.origin == MemoryFact.Origin.NOTICED) R.drawable.ic_visibility else R.drawable.ic_chat_bubble)
        },
        trailing = {
            Box(Modifier.iconButtonEdge(ButtonEdge.End)) {
                MoreButton(
                    onClick = { isMenuOpen = true },
                    contentDescription = stringResource(R.string.memory_fact_options, fact.statement),
                    quiet = true,
                )
                DropdownMenu(expanded = isMenuOpen, onDismissRequest = { isMenuOpen = false }) {
                    Text(
                        text = if (source == null) day else stringResource(R.string.memory_fact_source, source, day),
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                    )
                    DropdownMenuItem(
                        text = { Text(stringResource(R.string.memory_edit)) },
                        leadingIcon = { Icon(painterResource(R.drawable.ic_edit), contentDescription = null) },
                        onClick = {
                            isMenuOpen = false
                            if (onEditProfile != null) onEditProfile() else onEdit()
                        },
                    )
                    DropdownMenuItem(
                        text = { Text(stringResource(R.string.memory_delete)) },
                        leadingIcon = { Icon(painterResource(R.drawable.ic_delete), contentDescription = null) },
                        colors =
                            MenuDefaults.itemColors(
                                textColor = MaterialTheme.colorScheme.error,
                                leadingIconColor = MaterialTheme.colorScheme.error,
                            ),
                        onClick = {
                            isMenuOpen = false
                            onDelete()
                        },
                    )
                }
            }
        },
    )
}

@Composable
private fun EditFactDialog(
    fact: MemoryFact,
    edit: FactEdit,
    onClose: () -> Unit,
    onSave: (String) -> Unit,
) {
    val statementField = rememberTextFieldState(fact.statement)
    val statement = statementField.text.toString()
    val original = rememberSaveable { fact.statement }
    val trimmed = statement.trim()
    val changed = trimmed.isNotEmpty() && trimmed != original

    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(stringResource(R.string.memory_edit_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.memory_edit_description))
                OutlinedTextField(
                    state = statementField,
                    maxLength = MAX_STATEMENT_LENGTH,
                    label = stringResource(R.string.memory_edit_label),
                    supportingText = if (edit.failed) ({ Text(stringResource(R.string.memory_save_failed)) }) else null,
                    isError = edit.failed,
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(trimmed) }, enabled = changed, busy = edit.saving) {
                Text(stringResource(R.string.settings_save))
            }
        },
        dismissButton = { TextButton(onClick = onClose, enabled = !edit.saving) { Text(stringResource(R.string.settings_cancel)) } },
    )
}

@Composable
private fun categoryName(category: MemoryCategory): String {
    return stringResource(
        when (category) {
            MemoryCategory.UNKNOWN_DEFAULT_OPEN_API -> return ""
            MemoryCategory.GOALS -> R.string.memory_category_goals
            MemoryCategory.BACKGROUND -> R.string.memory_category_background
            MemoryCategory.ROUTINE -> R.string.memory_category_routine
            MemoryCategory.PREFERENCES -> R.string.memory_category_preferences
            MemoryCategory.LEARNING -> R.string.memory_category_learning
            MemoryCategory.CONTEXT -> R.string.memory_category_context
        },
    )
}

@Composable
private fun sourceName(fact: MemoryFact): String? {
    return stringResource(
        when {
            fact.origin == MemoryFact.Origin.NOTICED -> R.string.memory_source_noticed
            fact.origin == MemoryFact.Origin.UNKNOWN_DEFAULT_OPEN_API -> return null
            fact.source?.kind == MemorySource.Kind.UNKNOWN_DEFAULT_OPEN_API -> return null
            fact.source == null || fact.source?.kind == MemorySource.Kind.ONBOARDING -> R.string.memory_source_you
            fact.source?.kind == MemorySource.Kind.CALL -> R.string.memory_source_call
            fact.source?.kind == MemorySource.Kind.CHAT -> R.string.memory_source_chat
            else -> R.string.profile_questions_you_told_us
        },
    )
}

@Composable
private fun factDate(fact: MemoryFact): String = formatMomentDay(fact.createdAt, currentLocale())

/** Core's `MAX_MEMORY_STATEMENT_LENGTH`. */
private const val MAX_STATEMENT_LENGTH = 300

/** Memory's column, its margins included; its rows' words sit on the page's margin, as its way back does. */
private val COLUMN_WIDTH = 640.dp
