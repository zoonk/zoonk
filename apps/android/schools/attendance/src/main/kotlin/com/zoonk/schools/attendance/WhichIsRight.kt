package com.zoonk.schools.attendance

import androidx.compose.foundation.layout.Column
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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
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
    val differing = roll.names.filterKeys { mine[it] != other[it] }
    val them = theirs.takenBy ?: stringResource(R.string.school_attendance_someone)
    AskOne(
        asked,
        differing,
        onDismiss,
        onAnswer,
        other.filterKeys { it !in roll.names } + mine.filterKeys { it !in differing },
    ) { id, choose ->
        val name = differing.getValue(id)
        val mark = roll.nameOf(mine[id])
        val otherMark = roll.nameOf(other[id])
        Side(stringResource(R.string.school_attendance_you), mark, stringResource(R.string.school_attendance_as_you_said, name, mark)) {
            choose(mine[id])
        }
        Side(them, otherMark, stringResource(R.string.school_attendance_as_they_said, name, otherMark)) {
            choose(other[id])
        }
    }
}

@Composable
private fun Unseen(
    asked: Waiting<RollOnPhone>,
    onDismiss: () -> Unit,
    onAnswer: TellsWhoWasHere,
) {
    val roll = asked.content
    val before = roll.input.marks.associate { it.enrollmentId.toString() to it.code }
    val names = roll.unseen.associate { it.enrollmentId to it.name }
    AskOne(asked, names, onDismiss, onAnswer, before) { _, choose ->
        for (code in listOf(null, roll.codes.away?.key)) {
            OutlinedButton({ choose(code) }, Modifier.fillMaxWidth(), size = ButtonSize.Large) { Text(roll.nameOf(code)) }
        }
    }
}

@Composable
private fun AskOne(
    asked: Waiting<RollOnPhone>,
    names: Map<String, String>,
    onDismiss: () -> Unit,
    onAnswer: TellsWhoWasHere,
    unchanged: RollMarks,
    choices: @Composable (String, (String?) -> Unit) -> Unit,
) {
    var answers by rememberSaveable(asked.key, asked.content.theirs?.revision, names) { mutableStateOf(emptyMap<String, String>()) }
    val id = names.keys.firstOrNull { it !in answers }
    val student = id?.let { names.getValue(it) }
    val title = if (student == null) asked.label else stringResource(R.string.school_attendance_was_here, student)
    val count = if (names.size > 1 && id != null) stringResource(R.string.school_attendance_missing, answers.size + 1, names.size) else null
    TitledSheet(title, onDismiss, line = count) {
        if (id == null) {
            OutlinedButton(
                { onAnswer(asked, unchanged) },
                Modifier.fillMaxWidth(),
            ) { Text(stringResource(R.string.school_attendance_save)) }
        } else {
            choices(id) { code ->
                val picked = answers + (id to code.orEmpty())
                if (picked.size == names.size) {
                    onAnswer(asked, unchanged + picked.filterValues(String::isNotEmpty))
                } else {
                    answers = picked
                }
            }
        }
    }
}

@Composable
private fun RollOnPhone.nameOf(code: String?): String =
    codes.of(code)?.label?.readName(currentLocale().language, languages) ?: stringResource(R.string.school_attendance_is_here)

@Composable
private fun Side(
    who: String,
    mark: String,
    said: String,
    onPick: () -> Unit,
) {
    OutlinedButton(onPick, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
        Column(Modifier.clearAndSetSemantics { contentDescription = said }, horizontalAlignment = Alignment.CenterHorizontally) {
            Text(mark)
            Text(who, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
        }
    }
}
