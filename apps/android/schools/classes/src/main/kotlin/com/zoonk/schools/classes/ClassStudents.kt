package com.zoonk.schools.classes

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatList
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassLearningOutput
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeClassOutputTaughtInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.FaceGrid
import com.zoonk.schools.ui.FaceTile
import com.zoonk.schools.ui.FaceTone
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.Pager
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.schoolSubject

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

/** The skills each student needs a hand with, in every subject on this page. */
private fun nameNeeds(learned: Collection<SeeClassLearningOutput>): Map<String, List<String>> =
    learned
        .flatMap { learning ->
            val names = learning.skills.associate { it.id to it.name }
            learning.needs.map { (personId, skillIds) -> personId to skillIds.mapNotNull { names[it] } }
        }.groupBy({ it.first }, { it.second })
        .mapValues { (_, own) -> own.flatten() }

/** Who teaches what: the subjects that name somebody. */
@Composable
internal fun Taught(
    subjects: List<SeeClassOutputTaughtInner>,
    languages: List<String>,
) {
    val language = currentLocale().language
    DaySection(stringResource(R.string.school_class_subjects), subjects) { subject ->
        ListRow(
            headline = { Text(subject.name.readName(language, languages)) },
            leading = { SubjectGlyph(schoolSubject(subject.key)) },
            supporting = { Text(subject.teachers.orEmpty()) },
        )
    }
}

/** A class can share a mistake. Past these, the rest are a number. */
private const val MOST_NAMED = 6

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
    val learned = rememberLearned(seen, app)
    val needs = remember(learned) { nameNeeds(learned.values) }
    val groups =
        learned.entries
            .flatMap { (id, learning) ->
                learning.groups.map { id to it }
            }.sortedByDescending { it.second.personIds.size }
    val numbers = seen.students.mapNotNull { it.number }
    val numbered = numbers.size == seen.students.size && numbers == numbers.sorted()
    val web = rememberOpenSchoolPage()
    var index by rememberSaveable(seen.id) { mutableIntStateOf(0) }
    PageColumn {
        if (groups.isNotEmpty()) {
            val current = index.coerceAtMost(groups.lastIndex)
            val (subjectId, group) = groups[current]
            val skill = learned.getValue(subjectId).skills.firstOrNull { it.id == group.skillId }
            val choice = group.choice
            val people = seen.students.filter { it.personId in group.personIds }
            SchoolCover(
                choice?.misconception ?: skill?.name.orEmpty(),
                PictureKind.Practice,
                ground = CoverGround.Needed,
                picture = skill?.picture,
                line = nameStudents(people.map { it.name.short }),
                chip = { Pager(current + 1, groups.size) { index = (current + 1) % groups.size } },
                fields = {
                    Text(
                        choice?.let { stringResource(R.string.school_class_they_said, it.question, "“${it.picked}”") }
                            ?: stringResource(R.string.school_class_two_wrong),
                    )
                },
            ) {
                if (seen.subjects.any { it.id == subjectId && it.mayGiveWork }) {
                    CoverButton(stringResource(R.string.school_class_practice)) {
                        web("classes/${seen.id}/give?for=${group.personIds.joinToString(",")}&skill=${group.skillId}&subject=$subjectId")
                    }
                } else if (seen.may.askRoom) {
                    CoverButton(stringResource(R.string.school_class_practice_together)) {
                        navigator.open(RoomPage(seen.id, seen.name, subjectId, skillId = group.skillId))
                    }
                }
            }
        }
        if (seen.students.isEmpty()) {
            KindPicture(PictureKind.LoginCard)
            Text(stringResource(R.string.school_class_no_students))
        }
        FaceGrid {
            for (student in seen.students) {
                val skills = needs[student.personId].orEmpty()
                FaceTile(
                    student.name.initials,
                    if (numbered) "${student.number}  ${student.name.short}" else student.name.short,
                    student.name.full,
                    note = "",
                    isChecked = false,
                    tone = FaceTone.Plain,
                    enabled = true,
                    onPress = { navigator.open(StudentPage(student.personId, student.name.full)) },
                    personId = student.personId,
                    alerts = student.alerts,
                    opens = true,
                    line = if (skills.isEmpty()) null else (listOf(stringResource(R.string.school_class_needs_hand)) + skills).factsLine(),
                )
            }
        }
    }
}
