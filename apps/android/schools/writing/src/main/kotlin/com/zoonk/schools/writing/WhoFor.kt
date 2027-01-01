package com.zoonk.schools.writing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeRecipientsOutput
import com.zoonk.schools.api.models.SeeRecipientsOutputGroupsInner
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.FaceGrid
import com.zoonk.schools.ui.FaceStack
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.StudentChoice
import com.zoonk.schools.ui.well
import com.zoonk.android.R as ZoonkR

internal const val ALL = "all"
internal const val SOME = "some"

private const val MOST_OPTIONS = 6
private const val MOST_LETTERS = 60

internal fun SeeRecipientsOutput.chosen(
    who: String,
    picked: List<String>,
): List<String> =
    when (who) {
        ALL -> students.map { it.personId }
        SOME -> picked
        else -> groups.firstOrNull { it.id == who }?.personIds.orEmpty()
    }

@Composable
internal fun WhoFor(
    recipients: SeeRecipientsOutput,
    who: String,
    picked: List<String>,
    onPick: (String, List<String>) -> Unit,
) {
    var isPicking by rememberSaveable { mutableStateOf(false) }
    val chosen = recipients.chosen(who, picked)
    val people = recipients.students.filter { it.personId in chosen }
    val count = people.count { it.adults.isNotEmpty() }
    val names =
        if (who == ALL) {
            stringResource(R.string.school_messages_to_class, recipients.className)
        } else {
            formatList(people.map { it.name }, currentLocale())
        }
    ListRow(
        headline = { Text(pluralStringResource(R.plurals.school_writing_count, count, count)) },
        supporting = { Text(names, maxLines = 2, overflow = TextOverflow.Ellipsis) },
        modifier = Modifier.well(ZoonkRadius.xl),
        leading = {
            ClassCircle(recipients.className, size = 44.dp, isNamed = true, plainColor = MaterialTheme.colorScheme.surface)
        },
        trailing = { FaceStack(people.take(3).map { SchoolPerson(it.personId, it.fullName) }, size = 64.dp) },
        onClick = { isPicking = true },
    )
    if (isPicking) {
        PickStudents(recipients, who, picked, onClose = { isPicking = false }) { group, ids ->
            isPicking = false
            onPick(group, ids)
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
    recipients: SeeRecipientsOutput,
    who: String,
    picked: List<String>,
    onClose: () -> Unit,
    onPick: (String, List<String>) -> Unit,
) {
    var group by rememberSaveable { mutableStateOf(who) }
    var draft by rememberSaveable { mutableStateOf(picked) }
    val chosen = recipients.chosen(group, draft)
    TitledSheet(
        stringResource(R.string.school_writing_pick),
        onDismiss = onClose,
        footer = {
            Button(onClick = { onPick(group, draft) }, Modifier.fillMaxWidth(), enabled = chosen.isNotEmpty(), size = ButtonSize.Large) {
                Text(stringResource(R.string.school_attendance_done))
            }
        },
    ) {
        SelectionChips {
            val all = stringResource(R.string.school_writing_all, recipients.students.size)
            SelectionChip(all, group == ALL, { group = ALL }, role = Role.RadioButton)
            recipients.groups.forEach { SelectionChip(it.words(), group == it.id, { group = it.id }, role = Role.RadioButton) }
        }
        FaceGrid {
            for (student in recipients.students) {
                val id = student.personId
                val checked = id in chosen
                StudentChoice(id, student.fullName, checked, short = student.name) {
                    draft =
                        when {
                            group == ALL -> listOf(id)
                            checked -> chosen - id
                            else -> chosen + id
                        }
                    group = SOME
                }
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
