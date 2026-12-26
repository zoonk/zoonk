package com.zoonk.schools.attendance

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.data.AttendanceStore
import com.zoonk.schools.data.RollOnPhone
import com.zoonk.schools.data.Waiting
import com.zoonk.schools.ui.readName

/** What this phone's attendance needs its teacher for, over whatever page is open. Closed, it's asked again at the next opening. */
@Composable
fun WhichIsRight(store: AttendanceStore) {
    val waiting by store.onPhone.collectAsStateWithLifecycle(emptyList())
    var later by rememberSaveable { mutableStateOf(emptyList<String>()) }
    val asked = waiting.firstOrNull { (it.content.theirs != null || it.content.unseen.isNotEmpty()) && it.key !in later } ?: return
    val dismiss = { later = later + asked.key }
    val theirs = asked.content.theirs
    if (theirs != null) Choice(asked, theirs, dismiss, store::answer) else Unseen(asked, dismiss, store::answer)
}

private typealias TellsWhoWasHere = (Waiting<RollOnPhone>, marks: RollMarks) -> Unit

/** Two people said something different about the same students. */
@Composable
private fun Choice(
    asked: Waiting<RollOnPhone>,
    theirs: RollOnPhone.Theirs,
    onDismiss: () -> Unit,
    onAnswer: TellsWhoWasHere,
) {
    val roll = asked.content
    val mine = roll.input.marks.associate { it.enrollmentId.toString() to it.code }
    val other = theirs.marks.associate { it.enrollmentId.toString() to it.code }
    var takesTheirs by rememberSaveable(asked.key) { mutableStateOf(emptyList<String>()) }
    val them = theirs.takenBy ?: stringResource(R.string.school_attendance_someone)

    Question(
        stringResource(R.string.school_attendance_which),
        asked.label,
        canSave = true,
        onDismiss = onDismiss,
        onSave = {
            val said = roll.names.keys.mapNotNull { id -> (if (id in takesTheirs) other[id] else mine[id])?.let { id to it } }
            // Someone this phone never showed stays as they said.
            onAnswer(asked, other.filterKeys { it !in roll.names } + said)
        },
    ) {
        for ((id, name) in roll.names.filterKeys { mine[it] != other[it] }) {
            val mark = roll.nameOf(mine[id])
            val otherMark = roll.nameOf(other[id])
            Person(name) {
                Side(
                    stringResource(R.string.school_attendance_you),
                    mark,
                    stringResource(R.string.school_attendance_as_you_said, name, mark),
                    id !in takesTheirs,
                ) { takesTheirs = takesTheirs - id }
                Side(them, otherMark, stringResource(R.string.school_attendance_as_they_said, name, otherMark), id in takesTheirs) {
                    takesTheirs = takesTheirs + id
                }
            }
        }
    }
}

/** Students the class has and this phone's attendance says nothing about, each to say. */
@Composable
private fun Unseen(
    asked: Waiting<RollOnPhone>,
    onDismiss: () -> Unit,
    onAnswer: TellsWhoWasHere,
) {
    val roll = asked.content
    val away = roll.codes.away?.key
    // Each one's code, or nothing for one who's here.
    var said by rememberSaveable(asked.key) { mutableStateOf(emptyMap<String, String>()) }

    Question(
        stringResource(R.string.school_attendance_unseen),
        asked.label,
        canSave = roll.unseen.all { it.enrollmentId in said },
        onDismiss = onDismiss,
        onSave = {
            val before = roll.input.marks.associate { it.enrollmentId.toString() to it.code }
            onAnswer(asked, before + said.filterValues(String::isNotEmpty))
        },
    ) {
        for (student in roll.unseen) {
            Person(student.name) {
                for (code in listOf(null, away)) {
                    val mark = roll.nameOf(code)
                    SelectionChip(
                        mark,
                        said[student.enrollmentId] == code.orEmpty(),
                        onClick = { said = said + (student.enrollmentId to code.orEmpty()) },
                        Modifier.semantics { contentDescription = "${student.name}: $mark" },
                    )
                }
            }
        }
    }
}

@Composable
private fun RollOnPhone.nameOf(code: String?): String =
    codes.of(code)?.label?.readName(currentLocale().language, languages) ?: stringResource(R.string.school_attendance_is_here)

@Composable
private fun Question(
    title: String,
    className: String,
    canSave: Boolean,
    onDismiss: () -> Unit,
    onSave: () -> Unit,
    content: @Composable () -> Unit,
) {
    TitledSheet(
        title,
        onDismiss,
        line = className,
        footer = {
            Button(onSave, Modifier.fillMaxWidth(), enabled = canSave, size = ButtonSize.Large) {
                Text(stringResource(R.string.school_attendance_save))
            }
        },
    ) { content() }
}

@Composable
private fun Person(
    name: String,
    choices: @Composable () -> Unit,
) {
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
        Text(name, Modifier.weight(1f).align(Alignment.CenterVertically), style = MaterialTheme.typography.titleSmall)
        choices()
    }
}

/** Who said it, over what they said. */
@Composable
private fun Side(
    who: String,
    mark: String,
    said: String,
    isPicked: Boolean,
    onPick: () -> Unit,
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            who,
            Modifier.clearAndSetSemantics {},
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelSmall,
        )
        SelectionChip(mark, isPicked, onPick, Modifier.semantics { contentDescription = said })
    }
}
