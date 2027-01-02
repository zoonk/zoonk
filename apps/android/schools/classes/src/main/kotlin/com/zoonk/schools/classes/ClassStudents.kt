package com.zoonk.schools.classes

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
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ClassNeed
import com.zoonk.schools.api.models.SeeClassLearningOutput
import com.zoonk.schools.api.models.SeeClassLearningOutputGroupsInner
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeClassOutputTaughtInner
import com.zoonk.schools.api.models.SeeClassPathsOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.classes.paths.PathsPage
import com.zoonk.schools.data.PathsAsked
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
import com.zoonk.schools.ui.PathShare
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
private const val MOST_NAMED = 6

/** Which students something is about, by what they're called in their class: "Breno, Diogo, Elisa, and 4 others". */
@Composable
internal fun nameStudents(
    names: List<String>,
    most: Int = MOST_NAMED,
): String {
    val more = names.size - most
    val rest = if (more > 0) listOf(pluralStringResource(R.plurals.school_class_more_students, more, more)) else emptyList()
    return formatList(names.take(most) + rest, currentLocale())
}

/** Who needs a hand and how far along everybody's path is. Nothing for whoever doesn't see what students learn. */
@Composable
internal fun rememberPaths(
    seen: SeeClassOutput,
    app: SchoolsContainer,
): SeeClassPathsOutput? {
    if (!seen.hasLessons || !seen.may.seeLearning) return null
    val state by remember(seen.id) { app.paths.ofClass(seen.id) }.collectShown()
    return state.value
}

/** Students who are stuck on the same thing in one subject. */
private class StuckGroup(
    val subjectId: String,
    val group: SeeClassLearningOutputGroupsInner,
    val skill: String,
)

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
    val paths = rememberPaths(seen, app)
    val groups =
        learned.entries
            .flatMap { (id, learning) ->
                learning.groups.map { group ->
                    StuckGroup(
                        id,
                        group,
                        learning.skills
                            .find { it.id == group.skillId }
                            ?.name
                            .orEmpty(),
                    )
                }
            }.sortedByDescending { it.group.personIds.size }
    val students = seen.people()
    PageColumn {
        StuckCovers(seen, paths?.needs.orEmpty(), groups, students, navigator)
        val numbers = seen.students.mapNotNull { it.number }
        val numbered = numbers.size == students.size && numbers == numbers.sorted()
        StudentFaces(
            students,
            if (numbered) numbers else emptyList(),
            paths?.paths.orEmpty().associate { it.personId to PathShare(it.done, it.of, it.stillNeeds) },
            paths
                ?.needs
                .orEmpty()
                .flatMap { it.personIds }
                .toSet(),
        ) { navigator.open(StudentPage(it.id, it.name)) }
    }
}

/** Past this nobody gets to the end of them, and the largest come first. */
private const val MOST_COVERS = 3
private const val MOST_NEEDING = 3
private const val MOST_STUCK = 4

/**
 * Who needs something from their teacher, one thing at a time: the students with no path yet first, then each mistake several made
 * alike. Going to the next does nothing about this one.
 */
@Composable
private fun StuckCovers(
    seen: SeeClassOutput,
    /** Empty for whoever may not give them a path. */
    needs: List<ClassNeed>,
    groups: List<StuckGroup>,
    students: List<SchoolPerson>,
    navigator: SchoolNavigator,
) {
    var index by rememberSaveable(seen.id) { mutableIntStateOf(0) }
    val own = if (needs.isEmpty()) 0 else 1
    // A path is what helps somebody who only needs a hand, so a group is what they all got wrong the same way.
    val shown = groups.filter { it.group.choice != null || !seen.may.giveWork }.take(MOST_COVERS - own)
    val of = shown.size + own
    if (of == 0) return
    val current = index % of
    val pager: @Composable () -> Unit = { Pager(current + 1, of) { index = (current + 1) % of } }
    val stuck = shown.getOrNull(current - own)
    if (stuck == null) {
        NeedsCover(seen.id, needs, students, navigator, pager)
    } else {
        key(stuck.subjectId, stuck.group.skillId) { StuckCover(seen, stuck, students, navigator, pager) }
    }
}

/** Who needs a hand and has no path yet, and the paths they'd be given. */
@Composable
private fun NeedsCover(
    classId: String,
    needs: List<ClassNeed>,
    students: List<SchoolPerson>,
    navigator: SchoolNavigator,
    pager: @Composable () -> Unit,
) {
    val ids = needs.flatMap { it.personIds }.toSet()
    val who = students.filter { it.id in ids }
    var listed by rememberSaveable { mutableStateOf(false) }
    SchoolCover(
        nameStudents(who.map { it.short }, MOST_NEEDING),
        PictureKind.Goal,
        line = pluralStringResource(R.plurals.school_path_skills_needed, needs.size, needs.size),
        onLine = { listed = true },
        ground = CoverGround.Needed,
        art = { FacesPicture(who, it, onCover = true) },
        chip = pager,
    ) {
        CoverButton(stringResource(R.string.school_path_see_all)) { navigator.open(PathsPage(PathsAsked(classId))) }
    }
    if (listed) {
        TitledSheet(stringResource(R.string.school_path_need_a_hand), onDismiss = { listed = false }) {
            DayRows(needs) { need ->
                ListRow(
                    headline = { Text(need.name) },
                    onClick = {
                        listed = false
                        navigator.open(PathsPage(PathsAsked(classId, skillId = need.skillId)))
                    },
                    meta = {
                        val count = need.personIds.size
                        Text(
                            pluralStringResource(R.plurals.school_classes_students, count, count),
                            style = MaterialTheme.typography.bodySmall,
                        )
                    },
                )
            }
        }
    }
}

/** What some of them are stuck on. Where they all said the same wrong thing, a press shows what they were asked. */
@Composable
private fun StuckCover(
    seen: SeeClassOutput,
    stuck: StuckGroup,
    students: List<SchoolPerson>,
    navigator: SchoolNavigator,
    pager: @Composable () -> Unit,
) {
    val web = rememberOpenSchoolPage()
    val group = stuck.group
    val choice = group.choice
    val people = students.filter { it.id in group.personIds }
    var answer by rememberSaveable { mutableStateOf(false) }
    val help: (@Composable () -> Unit)? =
        when {
            seen.may.giveWork -> {
                {
                    CoverButton(stringResource(R.string.school_class_teach_again), inBrowser = true) {
                        val ids = group.personIds.joinToString(",")
                        web("classes/${seen.id}/plan/skill?subject=${stuck.subjectId}&skill=${group.skillId}&for=$ids")
                    }
                }
            }

            // Whoever stands in for their teacher gives nothing to take home, and can ask it again in class.
            seen.may.askRoom -> {
                {
                    CoverButton(stringResource(R.string.school_class_practice_together)) {
                        navigator.open(RoomPage(seen.id, seen.name, stuck.subjectId, skillId = group.skillId))
                    }
                }
            }

            else -> {
                null
            }
        }
    SchoolCover(
        nameStudents(people.map { it.short }, MOST_STUCK),
        PictureKind.Practice,
        line = stringResource(R.string.school_class_stuck, stuck.skill),
        onLine = if (choice == null) null else ({ answer = true }),
        ground = CoverGround.Needed,
        art = { FacesPicture(people, it, onCover = true) },
        chip = pager,
        actions = help,
    )
    if (choice != null && answer) {
        TitledSheet(choice.question, onDismiss = { answer = false }) {
            Text(stringResource(R.string.school_class_they_said), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(choice.picked, style = MaterialTheme.typography.headlineSmall)
            choice.misconception?.let { Text(it, Modifier.padding(top = 12.dp)) }
        }
    }
}

@Composable
internal fun EmptyClass(seen: SeeClassOutput) {
    val web = rememberOpenSchoolPage()
    val canAdd = seen.may.changeClass && LocalPeopleHere.current.schoolOf(seen.schoolId)?.keepsRecords == true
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
