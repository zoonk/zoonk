package com.zoonk.schools.writing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeRecipientsOutput
import com.zoonk.schools.api.models.SeeRecipientsOutputGroupsInner
import com.zoonk.schools.api.models.SeeRecipientsOutputStudentsInner
import com.zoonk.schools.ui.FaceGrid
import com.zoonk.schools.ui.FaceTile
import com.zoonk.schools.ui.FaceTone
import com.zoonk.schools.ui.initialsOf
import com.zoonk.android.R as ZoonkR

internal const val ALL = "all"
internal const val SOME = "some"

private const val MOST_OPTIONS = 6
private const val MOST_LETTERS = 60

/** Whose families it's for: a group the class's own records suggest, some students, or everyone. */
@Composable
internal fun WhoFor(
    recipients: SeeRecipientsOutput,
    who: String,
    picked: List<String>,
    onWho: (String) -> Unit,
    onPick: (List<String>) -> Unit,
) {
    var isPicking by rememberSaveable { mutableStateOf(false) }
    Labeled(R.string.school_writing_address) {
        SelectionChips {
            recipients.groups.forEach { SelectionChip(it.words(), who == it.id, { onWho(it.id) }, role = Role.RadioButton) }
            SelectionChip(stringResource(R.string.school_writing_pick), who == SOME, { isPicking = true }, role = Role.RadioButton)
            val all = stringResource(R.string.school_messages_to_class, recipients.className)
            SelectionChip(all, who == ALL, { onWho(ALL) }, role = Role.RadioButton)
        }
    }
    if (isPicking) {
        PickStudents(recipients.students, picked, onClose = { isPicking = false }) {
            isPicking = false
            onPick(it)
        }
    }
}

/** What they have in common, such as "3 without “Chapter 2”". */
@Composable
private fun SeeRecipientsOutputGroupsInner.words(): String {
    val count = personIds.size
    return when (why) {
        SeeRecipientsOutputGroupsInner.Why.AWAY -> pluralStringResource(R.plurals.school_writing_away, count, count)
        SeeRecipientsOutputGroupsInner.Why.NOT_HANDED_IN -> stringResource(R.string.school_writing_not_handed_in, count, title.orEmpty())
        else -> stringResource(R.string.school_writing_said_nothing, count, title.orEmpty())
    }
}

/** Keeps whom it was for until the teacher confirms somebody else. */
@Composable
private fun PickStudents(
    students: List<SeeRecipientsOutputStudentsInner>,
    picked: List<String>,
    onClose: () -> Unit,
    onPick: (List<String>) -> Unit,
) {
    var draft by rememberSaveable { mutableStateOf(picked) }
    TitledSheet(
        stringResource(R.string.school_writing_students),
        onDismiss = onClose,
        footer = {
            Button(onClick = { onPick(draft) }, Modifier.fillMaxWidth(), enabled = draft.isNotEmpty(), size = ButtonSize.Large) {
                Text(stringResource(R.string.school_note_save))
            }
        },
    ) {
        FaceGrid {
            students.forEach { student ->
                val id = student.personId
                val isPicked = id in draft
                FaceTile(
                    initialsOf(student.name),
                    student.name,
                    student.name,
                    "",
                    isPicked,
                    if (isPicked) FaceTone.Solid else FaceTone.Plain,
                    true,
                    { draft = if (isPicked) draft - id else draft + id },
                    personId = id,
                )
            }
        }
    }
}

/** The answers a family picks one of. */
@Composable
internal fun OptionFields(
    options: List<String>,
    onChange: (List<String>) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEachIndexed { index, option ->
            key(index) {
                val field = rememberTextFieldState(option)
                val label = stringResource(R.string.school_writing_answer, index + 1)
                LaunchedEffect(options, onChange) {
                    snapshotFlow { field.text.toString() }.collect { words ->
                        if (words != options[index]) onChange(options.mapIndexed { at, one -> if (at == index) words else one })
                    }
                }
                OutlinedTextField(
                    field,
                    Modifier.fillMaxWidth().semantics { contentDescription = label },
                    placeholder = { Text(label) },
                    maxLength = MOST_LETTERS,
                )
            }
        }
        if (options.size < MOST_OPTIONS) {
            TextButton(
                onClick = { onChange(options + "") },
                edge = ButtonEdge.Start,
                leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_add) },
            ) { Text(stringResource(R.string.school_writing_add_answer)) }
        }
    }
}
