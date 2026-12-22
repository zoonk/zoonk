package com.zoonk.android.feature.memory

import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.value
import com.zoonk.android.feature.settings.EditTextSheet
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TextItemRow
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemorySource

/** Offers each removed note back, says when a change didn't save and holds the note being edited. */
@Composable
internal fun MemoryChanges(
    app: AppContainer,
    screen: MemoryViewModel,
    facts: List<MemoryFact>,
) {
    VisitOf(screen.visit)
    ActOn(screen.saveFailure) { app.snackbars.show(R.string.memory_save_failed) }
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

    screen.factEdit?.let { edit ->
        facts.find { it.id == edit.id }?.let { fact ->
            key(edit.id) { EditFactSheet(fact, edit, onClose = screen::closeEdit, onSave = screen::saveEdit) }
        }
    }
}

@Composable
internal fun MemorySwitch(
    enabled: Boolean,
    onChange: (Boolean) -> Unit,
) {
    ListRow(
        headline = { Text(stringResource(R.string.memory_use)) },
        supporting = listRowDescription(stringResource(R.string.memory_use_description)),
        trailing = { Switch(checked = enabled, onCheckedChange = null) },
        modifier = Modifier.toggleable(value = enabled, role = Role.Switch, onValueChange = onChange),
    )
}

/** Main's `MemoryFactRow`: a mark for how Zoonk learned it, the note, and its source inside the menu. */
@Composable
internal fun MemoryFactRow(
    fact: MemoryFact,
    /** Off, the note stays but goes unused, so it's drawn muted. */
    isUsed: Boolean,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    val day = factDate(fact)
    val source = sourceName(fact)

    TextItemRow(
        fact.statement,
        onEdit = onEdit,
        onDelete = onDelete,
        muted = !isUsed,
        menuNote = if (source == null) day else stringResource(R.string.memory_fact_source, source, day),
        leading = {
            PlaceMark(if (fact.origin == MemoryFact.Origin.NOTICED) R.drawable.ic_visibility else R.drawable.ic_chat_bubble)
        },
    )
}

@Composable
private fun EditFactSheet(
    fact: MemoryFact,
    edit: FactEdit,
    onClose: () -> Unit,
    onSave: (String) -> Unit,
) {
    // Saving shows the new text on the row at once, so the sheet keeps the one it opened with.
    val original = rememberSaveable { fact.statement }

    EditTextSheet(
        title = stringResource(R.string.memory_edit_title),
        label = stringResource(R.string.memory_edit_label),
        value = original,
        maxLength = MAX_STATEMENT_LENGTH,
        saving = edit.saving,
        onDismiss = onClose,
        onSave = onSave,
        description = stringResource(R.string.memory_edit_description),
        error = if (edit.failed) stringResource(R.string.memory_save_failed) else null,
    )
}

@Composable
internal fun sourceName(fact: MemoryFact): String? {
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
