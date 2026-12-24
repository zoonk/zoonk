package com.zoonk.schools.classes

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassOutputNoteKindsInner
import com.zoonk.schools.data.NewNote
import com.zoonk.android.R as ZoonkR

private const val MOST_WORDS = 1000

/** What a note says happened: the school's own words, or ours. */
@Composable
internal fun SeeClassOutputNoteKindsInner.shownName(): String =
    name ?: when (key) {
        "helped" -> stringResource(R.string.school_note_helped)
        "hurtSomeone" -> stringResource(R.string.school_note_hurt)
        "leftTheRoom" -> stringResource(R.string.school_note_left_room)
        "onThePhone" -> stringResource(R.string.school_note_phone)
        "workedHard" -> stringResource(R.string.school_note_worked_hard)
        else -> key
    }

/** Says a note was saved, with a way to take it back, on the page it was written from. */
@Composable
internal fun SaysNotes(
    model: NoteViewModel,
    snackbars: AppSnackbars,
    onSaved: () -> Unit,
) {
    VisitOf(model.visit)
    var undoable by remember { mutableStateOf<SavedNote?>(null) }
    ActOn(model.saved) {
        undoable = it
        onSaved()
    }
    ActOn(model.stillThere) { snackbars.show(R.string.school_note_still_there) }
    val note = undoable
    LaunchedEffect(note) {
        if (note == null) return@LaunchedEffect
        val result = snackbars.showForResult(R.string.school_note_saved, ZoonkR.string.plan_undo)
        undoable = null
        if (result == SnackbarResult.ActionPerformed) model.takeBack(note)
    }
}

/** What happened with [name], for their teachers and, if they say so, their family. */
@Composable
internal fun QuickNote(
    personId: String,
    name: String,
    kinds: List<SeeClassOutputNoteKindsInner>,
    model: NoteViewModel,
    onClose: () -> Unit,
) {
    var kind by rememberSaveable(personId) { mutableStateOf<String?>(null) }
    var familySees by rememberSaveable(personId) { mutableStateOf(false) }
    val words = rememberTextFieldState()
    val isSerious = kinds.any { it.key == kind && it.isSerious }

    TitledSheet(
        name,
        onDismiss = onClose,
        footer = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (isSerious) Note(R.string.school_note_contact_told, MaterialTheme.colorScheme.onSurfaceVariant)
                if (model.hasFailed) Note(R.string.school_note_not_saved, MaterialTheme.colorScheme.error)
                Button(
                    onClick = { kind?.let { model.save(NewNote(personId, it, words.text.toString().trim(), familySees)) } },
                    Modifier.fillMaxWidth(),
                    enabled = kind != null,
                    busy = model.isSaving,
                    size = ButtonSize.Large,
                ) { Text(stringResource(R.string.school_note_save)) }
            }
        },
    ) {
        Choices(stringResource(R.string.school_note_what)) {
            kinds.forEach { SelectionChip(it.shownName(), it.key == kind, onClick = { kind = it.key }) }
        }
        val more = stringResource(R.string.school_note_more)
        OutlinedTextField(
            words,
            Modifier.fillMaxWidth().semantics { contentDescription = more },
            placeholder = { Text(more) },
            maxLength = MOST_WORDS,
        )
        Choices(stringResource(R.string.school_note_who_reads)) {
            SelectionChip(stringResource(R.string.school_note_teachers), !familySees, onClick = { familySees = false })
            SelectionChip(stringResource(R.string.school_note_family), familySees, onClick = { familySees = true })
        }
    }
}

@Composable
private fun Choices(
    label: String,
    chips: @Composable () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(label, style = MaterialTheme.typography.titleSmall)
        SelectionChips(content = chips)
    }
}

@Composable
private fun Note(
    @StringRes words: Int,
    color: Color,
) = Text(
    stringResource(words),
    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    color = color,
    style = MaterialTheme.typography.bodyMedium,
)
