package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.SeeNotesOutput
import com.zoonk.schools.api.models.SeeNotesOutputNotesInner
import com.zoonk.schools.api.models.SeePersonOutputStudent
import com.zoonk.schools.api.models.SeeStudentFamilyOutputInner
import com.zoonk.schools.api.models.SeeStudentLearningOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SentMessagePage
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.DaysAtSchool
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.NobodyToWrite
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.TalkRow
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.relationName
import com.zoonk.schools.ui.shownName
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.android.R as ZoonkR

/** How one student is doing, each part only for whoever may see it. What everyone must know comes first, and the family last. */
@Composable
internal fun StudentScreen(
    page: StudentPage,
    app: SchoolsContainer,
    notes: NoteViewModel,
    navigator: SchoolNavigator,
    onOpenTalk: (deliveryId: String) -> Unit,
) {
    val resource = remember(page.personId) { app.classes.person(page.personId) }
    val state by resource.collectShown()
    val seen = state.value
    val schoolClass = seen?.student?.classes?.firstOrNull()
    val here =
        LocalPeopleHere.current.current
            ?.who
            ?.schools
            ?.firstOrNull { it.id == seen?.schoolId }
    val areas = here?.areas
    // Only where somebody gets it. Without that, the family's part of the page says what's missing.
    val writes = !seen?.student?.hears.isNullOrEmpty()

    ResourcePage(
        page.name,
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            if (writes && schoolClass != null) {
                TextButton(
                    onClick = { navigator.open(NewMessagePage(seen.schoolId, schoolClass.id, page.personId)) },
                    edge = ButtonEdge.End,
                    leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_chat_bubble) },
                ) { Text(stringResource(R.string.school_writing_to_family)) }
            }
        },
        waiting = {
            // Who it is needs no answer: the list they came from had it.
            Column(Modifier.centeredColumn(PAGE_WIDTH).padding(pagePadding())) { Name(page.name, initialsOf(page.name), classes = null) }
            PageLoading()
        },
    ) { shown ->
        PageColumn {
            Name(
                page.name,
                shown.student.name.initials,
                shown.student.classes
                    .joinToString { it.name }
                    .ifEmpty { null },
            )
            Parts(page, shown.student, app, notes, seesWork = here?.hasLessons == true && areas?.get("work") != null) {
                if (it.audience == null) onOpenTalk(it.id) else navigator.open(SentMessagePage(it.id))
            }
        }
    }
}

@Composable
private fun Name(
    name: String,
    initials: String,
    classes: String?,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Face(initials, size = 48.dp * glyphScale())
        Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
            Text(name, Modifier.pageTitle(), style = MaterialTheme.typography.headlineMedium)
            classes?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
        }
    }
}

@Composable
private fun Parts(
    page: StudentPage,
    student: SeePersonOutputStudent,
    app: SchoolsContainer,
    notes: NoteViewModel,
    /** Their teachers and whoever leads the school, where there are lessons to do. */
    seesWork: Boolean,
    onOpenTalk: (ListTalksOutputInner) -> Unit,
) {
    val id = page.personId
    val may = student.may
    val schools =
        LocalPeopleHere.current.current
            ?.who
            ?.schools
            .orEmpty()
    if (student.alerts.isNotEmpty()) {
        Part(stringResource(R.string.school_student_good_to_know)) {
            DayRows(student.alerts) { alert ->
                ListRow(
                    headline = { Text(alert) },
                    leading = { MarkIcon(ZoonkR.drawable.ic_error, tint = MaterialTheme.zoonk.warning) },
                )
            }
        }
    }
    val learning = remember(id, may) { app.classes.knows(id).takeIf { may.seeLearning } }
    val road = remember(id, seesWork) { app.classes.road(id).takeIf { seesWork } }
    val days = remember(id, may) { app.classes.days(id).takeIf { may.seeAttendance } }
    val said = remember(id, may) { app.classes.notes(id).takeIf { may.seeNotes } }
    val family = remember(id, may) { app.classes.family(id).takeIf { may.seeFamily } }
    // What whoever is reading already wrote with their family.
    val talks = remember(student.hears) { app.talks.talks.takeIf { student.hears != null } }
    Loaded(learning) { Knows(it) }
    Loaded(road) { shown -> shown.road?.let { Part(stringResource(R.string.school_student_writing)) { WritingRoad(it, app) } } }
    Loaded(days) { DaysAtSchool(it) }
    Loaded(talks) { all ->
        DaySection(stringResource(R.string.school_messages), all.filter { id in it.childIds }) { talk ->
            TalkRow(talk, schools.firstOrNull { it.id == talk.schoolId }, isSeveral = false) { onOpenTalk(talk) }
        }
    }
    Loaded(said) { Notes(it, page, may.writeNotes, app, notes) }
    Loaded(family) { Family(it, isReached = student.hears?.isEmpty() != true) }
    WhatDidNotLoad(listOfNotNull(learning, road, days, talks, said, family))
}

/** One part of the page, there once it's read. */
@Composable
private fun <T : Any> Loaded(
    resource: Resource<T>?,
    content: @Composable (T) -> Unit,
) {
    val state = resource?.collectShown()?.value
    (state as? LoadState.Loaded)?.let { content(it.value) }
}

/** Said once, however many parts couldn't be read, so a page with less on it never passes for the whole one. */
@Composable
private fun WhatDidNotLoad(parts: List<Resource<*>>) {
    val scope = rememberCoroutineScope()
    val failed =
        parts.filter { part ->
            val state by part.state.collectAsStateWithLifecycle()
            state is LoadState.Failed
        }
    if (failed.isNotEmpty()) DidNotLoad(onRetry = { failed.forEach { scope.launch { it.refresh() } } }, R.string.school_student_part_failed)
}

@Composable
private fun Part(
    title: String,
    trailing: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (trailing == null) {
            SectionHeader(title)
        } else {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                SectionHeader(title)
                trailing()
            }
        }
        content()
    }
}

@Composable
private fun Detail(
    words: String,
    said: String = words,
) = Text(
    words,
    Modifier.semantics { contentDescription = said },
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    style = MaterialTheme.zoonkType.data,
)

/** By subject, how many of the skills they met they know, and the ones they don't know yet by name. */
@Composable
private fun Knows(learning: SeeStudentLearningOutput) {
    val language = currentLocale().language
    learning.subjects.forEach { subject ->
        Part(
            subject.name.readName(language, learning.languages),
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (subject.known == subject.met) DoneMark(Modifier.size(14.dp))
                    Text(
                        stringResource(R.string.school_student_knows, subject.known.toInt(), subject.met.toInt()),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            },
        ) {
            if (subject.toLearn.isNotEmpty()) {
                val still = stringResource(R.string.school_student_still_learning)
                DayRows(subject.toLearn) { skill ->
                    ListRow(
                        headline = {
                            ItemLine(
                                skill.name,
                                Modifier.semantics { contentDescription = "$still ${skill.name}" },
                                MaterialTheme.typography.bodyLarge,
                            )
                        },
                        leading = { MarkIcon(ZoonkR.drawable.ic_circle_dashed, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                    )
                }
            }
        }
    }
}

/** What happened and what was said, newest first. */
@Composable
private fun Notes(
    read: SeeNotesOutput,
    page: StudentPage,
    canWrite: Boolean,
    app: SchoolsContainer,
    model: NoteViewModel,
) {
    if (!canWrite && read.notes.isEmpty()) return
    var isWriting by rememberSaveable { mutableStateOf(false) }
    SaysNotes(model, app.snackbars, onSaved = { isWriting = false })
    Part(
        stringResource(R.string.school_student_notes),
        trailing =
            if (canWrite) {
                {
                    TextButton(
                        onClick = { isWriting = true },
                        edge = ButtonEdge.End,
                        leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_add) },
                    ) { Text(stringResource(R.string.school_student_add_note)) }
                }
            } else {
                null
            },
    ) {
        if (read.notes.isNotEmpty()) DayRows(read.notes) { NoteRow(it, read) }
    }
    if (isWriting) {
        QuickNote(page.personId, page.name, read.kinds, read.hasFamilies, model, onClose = {
            isWriting = false
            model.open()
        })
    }
}

@Composable
private fun NoteRow(
    note: SeeNotesOutputNotesInner,
    read: SeeNotesOutput,
) {
    val kind = note.kind.shownName()
    ListRow(
        headline = { Text(note.words ?: kind) },
        supporting =
            factsLine(kind.takeIf { note.words != null }, note.writtenBy).takeIf(String::isNotEmpty)?.let { { Text(it) } },
        trailing = {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (note.familySees) {
                    val said = stringResource(R.string.school_note_family_reads)
                    MarkIcon(
                        ZoonkR.drawable.ic_group,
                        Modifier.semantics { contentDescription = said },
                        size = 16.dp,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Detail(formatDate(note.day.toJavaLocalDate(), currentLocale(), DateStyle.Day, read.today.toJavaLocalDate()))
            }
        },
    )
}

/** Who takes care of them, who may pick them up, and whether anybody gets what's written about them. */
@Composable
private fun Family(
    family: List<SeeStudentFamilyOutputInner>,
    isReached: Boolean,
) {
    if (family.isEmpty() && isReached) return
    val pickUp = stringResource(R.string.school_student_can_pick_up)
    Part(stringResource(R.string.school_student_family)) {
        if (!isReached) NobodyToWrite(canAdd = false)
        DayRows(family) { one ->
            ListRow(
                headline = { Text(one.name.full) },
                leading = { Face(one.name.initials) },
                leadingIsGlyph = false,
                supporting = { Text(listOfNotNull(relationName(one.relation), pickUp.takeIf { one.mayPickUp }).joinToString()) },
            )
        }
    }
}
