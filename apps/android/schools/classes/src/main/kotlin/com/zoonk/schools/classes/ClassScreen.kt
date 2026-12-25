package com.zoonk.schools.classes

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassLearningOutput
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeClassOutputStudentsInner
import com.zoonk.schools.api.models.SkillState
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.ColumnList
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.readName
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import com.zoonk.android.R as ZoonkR

/** Whom the note being written is about. */
private data class About(
    val personId: String,
    val name: String,
)

/** A class and its students, with what everyone must know about each and how they're doing. */
@Composable
internal fun ClassScreen(
    page: ClassPage,
    app: SchoolsContainer,
    notes: NoteViewModel,
    navigator: SchoolNavigator,
) {
    val resource = remember(page.classId) { app.classes.seen(page.classId) }
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val seen = state.value
    var aboutId by rememberSaveable { mutableStateOf<String?>(null) }
    val timeZone =
        LocalPeopleHere.current.current
            ?.who
            ?.schools
            ?.firstOrNull { it.id == seen?.schoolId }
            ?.timeZone

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(page.name) },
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
        columnWidth = PAGE_WIDTH,
    ) { bars ->
        Box(Modifier.padding(bars)) {
            when (val shown = state) {
                is LoadState.Loaded -> {
                    Seen(
                        shown.value,
                        page,
                        app,
                        tests = { if (shown.value.may.giveWork) TestsToRead(page, app, navigator) },
                        onAsk = { subjectId -> navigator.open(RoomPage(page.classId, page.name, subjectId)) },
                        onNote = { aboutId = it },
                        onOpen = { navigator.open(StudentPage(it.personId, it.name.full)) },
                    )
                }

                is LoadState.Failed -> {
                    if (shown.error == ApiError.NotFound) {
                        NotFoundMessage(onGoHome = { navigator.back() })
                    } else {
                        LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                    }
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }

    SaysNotes(notes, app.snackbars, onSaved = { aboutId = null })
    val about = seen?.students?.firstOrNull { it.personId == aboutId }?.let { About(it.personId, it.name.full) }
    if (about != null) {
        key(about.personId) {
            QuickNote(about.personId, about.name, seen.noteKinds, notes, onClose = {
                aboutId = null
                notes.open()
            })
        }
    }
}

@Composable
private fun Seen(
    seen: SeeClassOutput,
    page: ClassPage,
    app: SchoolsContainer,
    tests: @Composable () -> Unit,
    onAsk: (classSubjectId: String?) -> Unit,
    onNote: (personId: String) -> Unit,
    onOpen: (SeeClassOutputStudentsInner) -> Unit,
) {
    val worked = seen.subjects.filter { it.hasWork }
    var pickedId by rememberSaveable { mutableStateOf(page.subjectId) }
    val subject = (worked.firstOrNull { it.id == pickedId } ?: worked.firstOrNull())?.takeIf { seen.may.seeLearning }
    val learning =
        subject?.let {
            key(it.id) {
                val read = remember { app.classes.learning(it.id) }
                val state by read.collectShown()
                state.value
            }
        }
    val stuck = learning?.group?.personIds.orEmpty()
    val students = remember(seen, stuck) { seen.students.sortedBy { it.personId !in stuck } }

    ColumnList(PAGE_WIDTH) {
        item("title", contentType = "title") {
            Column(Modifier.padding(bottom = 20.dp), Arrangement.spacedBy(20.dp)) {
                PageTitleRow(seen.name, verticalAlignment = Alignment.CenterVertically) {
                    if (seen.may.askRoom) {
                        OutlinedButton(onClick = { onAsk(pickedId) }, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_back_hand) }) {
                            Text(stringResource(R.string.school_room_ask))
                        }
                    }
                }
                tests()
                if (worked.size > 1 && subject != null) {
                    val language = currentLocale().language
                    val tabs = worked.map { FilterTab(it.id, it.name.readName(language, seen.languages), 0, it.id == subject.id) }
                    FilterChips(tabs, stringResource(R.string.school_class_subjects), onSelect = { pickedId = it })
                }
                learning?.group?.let { Stuck(learning, seen.students.filter { one -> one.personId in it.personIds }) }
                if (students.isEmpty()) {
                    Text(
                        stringResource(R.string.school_class_no_students),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }
            }
        }
        itemsIndexed(students, key = { _, student -> student.personId }, contentType = { _, _ -> "student" }) { index, student ->
            Column(Modifier.bleed(16.dp)) {
                if (index > 0) ListDivider()
                Student(
                    student,
                    learning?.students?.get(student.personId).orEmpty(),
                    onNote = if (seen.noteKinds.isEmpty()) null else ({ onNote(student.personId) }),
                    onOpen = { onOpen(student) },
                )
            }
        }
    }
}

/** Who needs a hand with the same thing, and what they answered. */
@Composable
private fun Stuck(
    learning: SeeClassLearningOutput,
    people: List<SeeClassOutputStudentsInner>,
) {
    val group = learning.group ?: return
    val choice = group.choice
    val skill =
        learning.skills
            .firstOrNull { it.id == group.skillId }
            ?.name
            .orEmpty()
    val names = people.joinToString { it.name.short }
    OutlinedCard {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(12.dp)) {
            Row(Modifier.clearAndSetSemantics { contentDescription = names }, Arrangement.spacedBy((-8).dp)) {
                people.take(MOST_FACES).forEach { Face(it.name.initials) }
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(choice?.misconception ?: skill, style = MaterialTheme.typography.titleMedium)
                Text(
                    choice?.let { stringResource(R.string.school_class_they_said, it.question, "“${it.picked}”") }
                        ?: stringResource(R.string.school_class_two_wrong),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

private const val MOST_FACES = 6

@Composable
private fun Student(
    student: SeeClassOutputStudentsInner,
    states: List<SkillState>,
    onNote: (() -> Unit)?,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { Text(student.name.full) },
        onClick = onOpen,
        leading = { if (onNote == null) Face(student.name.initials) else NoteFace(student, onNote) },
        leadingIsGlyph = false,
        supporting =
            if (student.alerts.isEmpty()) {
                null
            } else {
                { Column { student.alerts.forEach { Alert(it) } } }
            },
        meta = if (states.isEmpty()) null else ({ SkillCells(states) }),
    )
}

/** A student's face, which writes a note about them. */
@Composable
private fun NoteFace(
    student: SeeClassOutputStudentsInner,
    onNote: () -> Unit,
) {
    val label = stringResource(R.string.school_note_about, student.name.full)
    Box(
        Modifier
            // The room around it to tap goes past the page's edge, so the face itself starts on it.
            .offset(x = (FACE - TAP) / 2)
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onNote)
            .size(TAP)
            .semantics { contentDescription = label },
        Alignment.Center,
    ) {
        Face(student.name.initials, size = FACE)
        Surface(Modifier.align(Alignment.BottomEnd).offset((-4).dp, (-4).dp), CircleShape, MaterialTheme.colorScheme.surface) {
            Icon(
                painterResource(ZoonkR.drawable.ic_edit),
                contentDescription = null,
                Modifier.padding(2.dp).size(12.dp),
                MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

private val FACE = 36.dp
private val TAP = 48.dp

/** What everyone with them must know. */
@Composable
internal fun Alert(words: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        MarkIcon(ZoonkR.drawable.ic_error, size = 14.dp, tint = MaterialTheme.zoonk.warning)
        Text(words)
    }
}

/** A unit's skills for one student: full, half or empty, so nothing depends on color. */
@Composable
private fun SkillCells(states: List<SkillState>) {
    val said =
        pluralStringResource(
            R.plurals.school_class_knows,
            states.size,
            states.count { it == SkillState.FULL },
            states.size,
            states.count { it == SkillState.HALF },
        )
    val width: Dp = if (states.size > MOST_WIDE) 7.dp else 12.dp
    val height = 16.dp * glyphScale()
    val shape = RoundedCornerShape(2.dp)
    Row(Modifier.clearAndSetSemantics { contentDescription = said }, Arrangement.spacedBy(2.dp)) {
        states.forEach { state ->
            Surface(Modifier.size(width, height), shape, MaterialTheme.colorScheme.surfaceContainerHighest) {
                val share =
                    when (state) {
                        SkillState.FULL -> 1f
                        SkillState.HALF -> 0.5f
                        else -> 0f
                    }
                Box(contentAlignment = Alignment.BottomCenter) {
                    Surface(Modifier.size(width, height * share), color = MaterialTheme.colorScheme.tertiary) {}
                }
            }
        }
    }
}

/** More than this take narrower cells, so a name keeps its room on a phone. */
private const val MOST_WIDE = 8
