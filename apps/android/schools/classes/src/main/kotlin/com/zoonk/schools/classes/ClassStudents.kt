package com.zoonk.schools.classes

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassLearningOutput
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeClassOutputTaughtInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.FacesPicture
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.Pager
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.StudentFaces
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage

/** How the class is doing in each subject this person sees, by the subject, once each is read. */
@Composable
internal fun rememberLearned(
    seen: SeeClassOutput,
    app: SchoolsContainer,
): Map<String, SeeClassLearningOutput> =
    seen.subjects
        .filter { it.hasWork && seen.may.seeLearning }
        .mapNotNull { subject ->
            key(subject.id) {
                val read = remember { app.classes.learning(subject.id) }
                val state by read.collectShown()
                state.value?.let { subject.id to it }
            }
        }.toMap()

/** Who teaches what: the subjects that name somebody. */
@Composable
internal fun Taught(
    subjects: List<SeeClassOutputTaughtInner>,
    languages: List<String>,
) {
    val language = currentLocale().language
    DayRows(subjects) { subject ->
        ListRow(
            headline = { Text(subject.name.readName(language, languages)) },
            leading = { SubjectPicture(subject.key, 40.dp, languages) },
            supporting = { Text(subject.teachers.orEmpty()) },
        )
    }
}

internal fun SeeClassOutput.people() = students.map { SchoolPerson(it.personId, it.name.full, it.name.short, it.alerts) }

/** A class can share a mistake. Past these, the rest are a number. */
private const val MOST_NAMED = 4

@Composable
private fun nameStudents(names: List<String>): String {
    val more = names.size - MOST_NAMED
    val rest = if (more > 0) listOf(pluralStringResource(R.plurals.school_class_more_students, more, more)) else emptyList()
    return formatList(names.take(MOST_NAMED) + rest, currentLocale())
}

@Composable
internal fun ClassStudents(
    seen: SeeClassOutput,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    if (seen.students.isEmpty()) {
        PageColumn { EmptyClass(seen) }
        return
    }
    val learned = rememberLearned(seen, app)
    val groups =
        learned.entries
            .flatMap { (id, learning) ->
                learning.groups.map { id to it }
            }.sortedByDescending { it.second.personIds.size }
    val students = seen.people()
    val web = rememberOpenSchoolPage()
    var index by rememberSaveable(seen.id) { mutableIntStateOf(0) }
    PageColumn {
        if (groups.isNotEmpty()) {
            val current = index.coerceAtMost(groups.lastIndex)
            val (subjectId, group) = groups[current]
            val skill = learned.getValue(subjectId).skills.firstOrNull { it.id == group.skillId }
            val choice = group.choice
            val people = students.filter { it.id in group.personIds }
            val stuck = skill?.let { stringResource(R.string.school_class_stuck, it.name) }
            var answer by rememberSaveable(subjectId, group.skillId) { mutableStateOf(false) }
            if (choice != null && answer) {
                TitledSheet(choice.question, onDismiss = { answer = false }) {
                    Text(
                        stringResource(R.string.school_class_they_said),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(choice.picked, style = MaterialTheme.typography.headlineSmall)
                    choice.misconception?.let { Text(it, Modifier.padding(top = 12.dp)) }
                }
            }
            SchoolCover(
                nameStudents(people.map { it.short }),
                PictureKind.Practice,
                ground = CoverGround.Needed,
                art = { FacesPicture(people, it, onCover = true) },
                line = if (choice == null) stuck else null,
                chip = {
                    if (choice != null && stuck != null) {
                        Row(
                            Modifier.clickable(role = Role.Button) { answer = true }.heightIn(min = 48.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(stuck, Modifier.weight(1f, fill = false), color = MaterialTheme.colorScheme.onSurfaceVariant)
                            ListRowChevron()
                        }
                    }
                    Pager(current + 1, groups.size) { index = (current + 1) % groups.size }
                },
            ) {
                if (seen.subjects.any { it.id == subjectId && it.mayGiveWork }) {
                    val action = if (group.hasPractice) R.string.school_class_practice else R.string.school_class_teach_again
                    CoverButton(stringResource(action), inBrowser = true) {
                        val path = if (group.hasPractice) "give" else "plan/skill"
                        val ids = group.personIds.joinToString(",")
                        web("classes/${seen.id}/$path?subject=$subjectId&skill=${group.skillId}&for=$ids")
                    }
                } else if (seen.may.askRoom) {
                    CoverButton(stringResource(R.string.school_class_practice_together)) {
                        navigator.open(RoomPage(seen.id, seen.name, subjectId, skillId = group.skillId))
                    }
                }
            }
        }
        val numbers = seen.students.mapNotNull { it.number }
        val numbered = numbers.size == students.size && numbers == numbers.sorted()
        StudentFaces(students, if (numbered) numbers else emptyList()) { navigator.open(StudentPage(it.id, it.name)) }
    }
}

@Composable
internal fun EmptyClass(seen: SeeClassOutput) {
    val web = rememberOpenSchoolPage()
    val canAdd = seen.may.changeClass && LocalPeopleHere.current.school?.keepsRecords == true
    SchoolCover(
        if (canAdd) stringResource(R.string.school_class_who, seen.name) else stringResource(R.string.school_class_no_students),
        PictureKind.LoginCard,
        ground = if (canAdd) CoverGround.Next else CoverGround.Calm,
        art = { ClassCircle(seen.name, size = it) },
        actions =
            if (canAdd) {
                { CoverButton(stringResource(R.string.school_class_add_students), inBrowser = true) { web("classes/${seen.id}/students") } }
            } else {
                null
            },
    )
}
