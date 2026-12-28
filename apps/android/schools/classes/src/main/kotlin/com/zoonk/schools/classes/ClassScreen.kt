package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassLearningOutput
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeClassOutputStudentsInner
import com.zoonk.schools.api.models.SeeClassOutputTaughtInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.ColumnList
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.StudentName
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.schoolSubject
import java.time.LocalDate
import java.time.ZoneId
import com.zoonk.android.R as ZoonkR

/** A class and its students in the school's own order, with only what a teacher acts on under a name. */
@Composable
internal fun ClassScreen(
    page: ClassPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val resource = remember(page.classId) { app.classes.seen(page.classId) }
    val state by resource.collectShown()
    val seen = state.value
    val timeZone =
        LocalPeopleHere.current.current
            ?.who
            ?.schools
            ?.firstOrNull { it.id == seen?.schoolId }
            ?.timeZone

    ResourcePage(
        page.name,
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            if (seen?.may?.writeFamilies == true) {
                IconButton(onClick = { navigator.open(NewMessagePage(seen.schoolId, page.classId)) }) {
                    Icon(painterResource(ZoonkR.drawable.ic_chat_bubble), stringResource(R.string.school_writing_to_families))
                }
            }
            if (seen?.may?.seeAttendance == true) {
                TextButton(
                    // Names its day, since what this phone read of the class may be yesterday's.
                    onClick = { navigator.open(AttendancePage(page.classId, timeZone?.let { LocalDate.now(ZoneId.of(it)).toString() })) },
                    edge = ButtonEdge.End,
                    leadingIcon = { Icon(painterResource(R.drawable.ic_assignment), contentDescription = null) },
                ) { Text(stringResource(R.string.school_today_attendance)) }
            }
        },
    ) { shown -> Seen(shown, page, app, navigator) }
}

@Composable
private fun Seen(
    seen: SeeClassOutput,
    page: ClassPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val language = currentLocale().language
    val learned = rememberLearned(seen, app)
    val needs = remember(learned) { nameNeeds(learned.values) }
    // One at a time, whichever of their subjects it's in.
    val stuck =
        learned.entries.filter { it.value.group != null }.maxByOrNull {
            it.value.group!!
                .personIds.size
        }
    val students = pluralStringResource(R.plurals.school_classes_students, seen.students.size, seen.students.size)
    val mine = seen.taught.filter { it.isMine }.map { it.name.readName(language, seen.languages) }
    // Whoever keeps the class came for who teaches it, and anybody else for a colleague, once there is one.
    val named =
        seen.taught
            .filter { it.teachers != null }
            .takeIf { all -> all.any { !it.isMine } }
            .orEmpty()

    // Where the school keeps the list by number, it's in their order. Beside a list by name they'd say nothing.
    val numbers = seen.students.map { it.number ?: 0 }
    val isNumbered = seen.students.none { it.number == null } && numbers == numbers.sorted()

    ColumnList(PAGE_WIDTH) {
        item("title", contentType = "title") {
            Column(Modifier.padding(bottom = 20.dp), Arrangement.spacedBy(20.dp)) {
                PageHeader(seen.name, factsLine(nameTaught(mine), students.takeIf { seen.students.isNotEmpty() }).ifEmpty { null })
                ClassActions(seen, onAsk = { navigator.open(RoomPage(page.classId, page.name, page.subjectId)) })
                if (seen.may.giveWork) TestsToRead(seen, page, app, navigator)
                stuck?.let { (subjectId, learning) ->
                    Stuck(learning, subjectId, seen, onAsk = { skillId ->
                        navigator.open(RoomPage(page.classId, page.name, subjectId, skillId = skillId))
                    })
                }
                if (seen.may.changeClass) Taught(named, seen.languages)
                if (seen.students.isEmpty()) {
                    Text(
                        stringResource(R.string.school_class_no_students),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }
            }
        }
        itemsIndexed(seen.students, key = { _, student -> student.personId }, contentType = { _, _ -> "student" }) { index, student ->
            Column(Modifier.bleed(16.dp)) {
                if (index > 0) ListDivider()
                Student(
                    student,
                    student.number.takeIf { isNumbered },
                    needs[student.personId].orEmpty(),
                    onOpen = { navigator.open(StudentPage(student.personId, student.name.full)) },
                )
            }
        }
        if (!seen.may.changeClass && named.isNotEmpty()) {
            item("taught", contentType = "taught") { Box(Modifier.padding(top = 32.dp)) { Taught(named, seen.languages) } }
        }
    }
}

/** How the class is doing in each subject this person sees, by the subject, once each is read. */
@Composable
private fun rememberLearned(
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

/** Past this, two buttons side by side break their words. */
private const val LARGE_TEXT = 1.3f

/** What a teacher does with the class most. An empty one has nobody to give anything to. */
@Composable
private fun ClassActions(
    seen: SeeClassOutput,
    onAsk: () -> Unit,
) {
    val openSchoolPage = rememberOpenSchoolPage()
    val gives = seen.may.giveWork && seen.students.isNotEmpty()
    if (!seen.may.askRoom && !gives) return
    val perRow = if (LocalDensity.current.fontScale > LARGE_TEXT) 1 else 2
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        maxItemsInEachRow = perRow,
    ) {
        if (seen.may.askRoom) {
            OutlinedButton(
                onAsk,
                Modifier.weight(1f),
                leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_back_hand) },
                size = ButtonSize.Large,
            ) {
                Text(stringResource(R.string.school_room_ask))
            }
        }
        if (gives) {
            OutlinedButton(
                { openSchoolPage("classes/${seen.id}/give") },
                Modifier.weight(1f),
                trailingIcon = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) },
                size = ButtonSize.Large,
            ) { Text(stringResource(if (seen.hasLessons) R.string.school_class_give else R.string.school_class_new_test)) }
        }
    }
}

/** Who teaches what: the subjects that name somebody. */
@Composable
private fun Taught(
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

/** Who made the same mistake, what they answered, and what to do about it. */
@Composable
private fun Stuck(
    learning: SeeClassLearningOutput,
    classSubjectId: String,
    seen: SeeClassOutput,
    onAsk: (skillId: String) -> Unit,
) {
    val group = learning.group ?: return
    val choice = group.choice
    val skill =
        learning.skills
            .firstOrNull { it.id == group.skillId }
            ?.name
            .orEmpty()
    val openSchoolPage = rememberOpenSchoolPage()
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(16.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    nameStudents(seen.students.filter { it.personId in group.personIds }.map { it.name.short }),
                    style = MaterialTheme.typography.titleMedium,
                )
                Text(choice?.misconception ?: skill, style = MaterialTheme.typography.bodyMedium)
                Text(
                    choice?.let { stringResource(R.string.school_class_they_said, it.question, "“${it.picked}”") }
                        ?: stringResource(R.string.school_class_two_wrong),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (seen.subjects.any { it.id == classSubjectId && it.mayGiveWork }) {
                val practice = "classes/${seen.id}/give?for=${group.personIds.joinToString(
                    ",",
                )}&skill=${group.skillId}&subject=$classSubjectId"
                Button(
                    { openSchoolPage(practice) },
                    Modifier.fillMaxWidth(),
                    trailingIcon = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) },
                    size = ButtonSize.Large,
                ) { Text(stringResource(R.string.school_class_give_practice)) }
            } else if (seen.may.askRoom) {
                // Whoever stands in for their teacher gives nothing to take home, and can ask it again in class.
                Button({ onAsk(group.skillId) }, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                    Text(stringResource(R.string.school_class_practice_together))
                }
            }
        }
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
private fun Student(
    student: SeeClassOutputStudentsInner,
    number: Long?,
    needs: List<String>,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { StudentName(student.name.full, number) },
        onClick = onOpen,
        leading = { Face(student.name.initials) },
        leadingIsGlyph = false,
        supporting =
            if (student.alerts.isEmpty() && needs.isEmpty()) {
                null
            } else {
                {
                    // Under the name, past the number.
                    Column(Modifier.padding(start = if (number == null) 0.dp else 24.dp * glyphScale())) {
                        student.alerts.forEach { Alert(it) }
                        if (needs.isNotEmpty()) Text((listOf(stringResource(R.string.school_class_needs_hand)) + needs).factsLine())
                    }
                }
            },
    )
}

/** What everyone with them must know. */
@Composable
private fun Alert(words: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        MarkIcon(ZoonkR.drawable.ic_error, size = 14.dp, tint = MaterialTheme.zoonk.warning)
        Text(words)
    }
}
