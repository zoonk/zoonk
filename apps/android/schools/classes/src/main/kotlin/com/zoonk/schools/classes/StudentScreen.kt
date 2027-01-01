package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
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
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeNotesOutput
import com.zoonk.schools.api.models.SeeNotesOutputNotesInner
import com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner.State
import com.zoonk.schools.api.models.SeeStudentFamilyOutputInner
import com.zoonk.schools.api.models.SeeStudentLearningOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SentMessagePage
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.DaysAtSchool
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.NobodyToWrite
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.TalkRow
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.relationName
import com.zoonk.schools.ui.rememberOpenSchoolPage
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
    detail: DetailOf? = null,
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
        if (detail == null) schoolClass?.name.orEmpty() else page.name,
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            if (writes && schoolClass != null) {
                IconButton({ navigator.open(NewMessagePage(seen.schoolId, schoolClass.id, page.personId)) }) {
                    Icon(painterResource(ZoonkR.drawable.ic_chat_bubble), stringResource(R.string.school_writing_to_family))
                }
            }
        },
        waiting = { PageLoading() },
    ) { shown ->
        PageColumn {
            val student = shown.student
            val id = page.personId
            val may = student.may
            val seesWork = here?.hasLessons == true && areas?.get("work") != null
            val classes = student.classes
            val first = classes.firstOrNull()
            val group =
                first?.takeIf { "classes" in areas.orEmpty() }?.let { one ->
                    val read by remember(one.id) { app.classes.seen(one.id) }.collectShown()
                    read.value
                }
            val learning = if (may.seeLearning && (detail == null || detail == DetailOf.Work)) app.classes.knows(id) else null
            val days = if (may.seeAttendance && (detail == null || detail == DetailOf.Days)) app.classes.days(id) else null
            val web = rememberOpenSchoolPage()
            when (detail) {
                null -> {
                    ThingHead(
                        student.name.full,
                        line = classes.joinToString { it.name }.ifEmpty { null },
                        art = { PersonFace(id, student.name.initials, size = it) },
                    )
                    for (alert in student.alerts) {
                        ListRow(
                            headline = { Text(alert) },
                            leading = { MarkIcon(ZoonkR.drawable.ic_error, tint = MaterialTheme.zoonk.warning) },
                        )
                    }
                    val learned = learning?.collectShown()?.value?.value
                    val next =
                        learned?.subjects?.firstOrNull { subject ->
                            subject.toLearn.isNotEmpty() && group?.subjects.orEmpty().any { it.key == subject.key && it.mayGiveWork }
                        }
                    if (group != null && next != null) {
                        val skill = next.toLearn.first()
                        val subject = group.subjects.first { it.key == next.key && it.mayGiveWork }
                        SchoolCover(
                            skill.name,
                            PictureKind.Practice,
                            ground = CoverGround.Needed,
                            line = stringResource(R.string.school_student_learning),
                        ) {
                            CoverButton(stringResource(R.string.school_student_find, student.name.short)) {
                                web("classes/${group.id}/give?for=$id&skill=${skill.id}&subject=${subject.id}")
                            }
                        }
                    }
                    val away =
                        days
                            ?.collectShown()
                            ?.value
                            ?.value
                            ?.days
                            .orEmpty()
                            .count { it.state == State.AWAY }
                    Doors {
                        if (learning != null || seesWork) {
                            Door(
                                stringResource(R.string.school_student_work),
                                PictureKind.TheirWork,
                            ) { navigator.open(StudentDetail(page, DetailOf.Work)) }
                        }
                        if (may.seeAttendance) {
                            Door(
                                stringResource(R.string.school_student_away),
                                PictureKind.Plan,
                                line = away.takeIf { it > 0 }?.toString(),
                            ) {
                                navigator.open(StudentDetail(page, DetailOf.Days))
                            }
                        }
                        if (may.seeNotes) {
                            Door(stringResource(R.string.school_student_notes_page), PictureKind.Notes) {
                                navigator.open(StudentDetail(page, DetailOf.Notes))
                            }
                        }
                        if (may.seeFamily || student.hears != null) {
                            Door(
                                stringResource(R.string.school_student_family),
                                PictureKind.Home,
                            ) { navigator.open(StudentDetail(page, DetailOf.Family)) }
                        }
                        if (group?.may?.seeMarks ==
                            true
                        ) {
                            Door(stringResource(R.string.school_class_grades), PictureKind.Grades) { web("classes/${group.id}/grades") }
                        }
                        if (group?.may?.seePapers ==
                            true
                        ) {
                            Door(
                                stringResource(R.string.school_student_report),
                                PictureKind.ReportCard,
                            ) { web("classes/${group.id}/papers?for=$id") }
                        }
                    }
                }

                DetailOf.Work -> {
                    ThingHead(stringResource(R.string.school_student_work))
                    val road = if (seesWork) app.classes.road(id) else null
                    val work = learning?.collectShown()?.value?.value
                    val writing =
                        road
                            ?.collectShown()
                            ?.value
                            ?.value
                            ?.road
                    if (work != null) Knows(work, group, id)
                    if (writing != null) Part(stringResource(R.string.school_student_writing)) { WritingRoad(writing, app) }
                    val ready = (learning == null || work != null) && (road == null || road.collectShown().value.value != null)
                    if (ready && work?.subjects.isNullOrEmpty() &&
                        writing == null
                    ) {
                        SchoolCover(
                            stringResource(R.string.school_class_nothing_given),
                            PictureKind.TheirWork,
                            ground = CoverGround.Unwritten,
                        )
                    }
                    WhatDidNotLoad(listOfNotNull(learning, road))
                }

                DetailOf.Days -> {
                    ThingHead(stringResource(R.string.school_student_away))
                    Loaded(days) { read ->
                        if (read.days.none { it.state != State.AHEAD && it.state != State.NOT_TAKEN }) {
                            SchoolCover(stringResource(R.string.school_student_no_days), PictureKind.Plan, ground = CoverGround.Unwritten)
                        } else {
                            DaysAtSchool(read)
                        }
                    }
                    WhatDidNotLoad(listOfNotNull(days))
                }

                DetailOf.Notes -> {
                    if (may.seeNotes) {
                        val said = app.classes.notes(id)
                        Loaded(said) { Notes(it, page, may.writeNotes, app, notes) }
                        WhatDidNotLoad(listOf(said))
                    }
                }

                DetailOf.Family -> {
                    val family = if (may.seeFamily) app.classes.family(id) else null
                    val talks = if (student.hears != null) app.talks.talks else null
                    val schools =
                        LocalPeopleHere.current.current
                            ?.who
                            ?.schools
                            .orEmpty()
                    Loaded(family) { Family(it, isReached = student.hears?.isEmpty() != true) }
                    Loaded(talks) { all ->
                        val own = all.filter { id in it.childIds }
                        if (own.isEmpty() && family == null) Text(stringResource(R.string.school_student_no_messages))
                        DaySection(stringResource(R.string.school_messages), own) { talk ->
                            TalkRow(talk, schools.firstOrNull { it.id == talk.schoolId }, isSeveral = false) {
                                if (talk.audience == null) onOpenTalk(talk.id) else navigator.open(SentMessagePage(talk.id))
                            }
                        }
                    }
                    WhatDidNotLoad(listOfNotNull(family, talks))
                }
            }
        }
    }
}

@Composable
private fun <T : Any> Loaded(
    resource: Resource<T>?,
    content: @Composable (T) -> Unit,
) {
    val state = resource?.collectShown()?.value
    (state as? LoadState.Loaded)?.let { content(it.value) }
}

@Composable
private fun WhatDidNotLoad(parts: List<Resource<*>>) {
    val scope = rememberCoroutineScope()
    val states = parts.map { it.collectShown().value }
    val failed = parts.filterIndexed { index, _ -> states[index] is LoadState.Failed }
    if (states.any { it == LoadState.Loading || it == LoadState.Idle }) PageLoading()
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
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                SectionHeader(title, Modifier.padding(end = 12.dp))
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
private fun Knows(
    learning: SeeStudentLearningOutput,
    group: SeeClassOutput?,
    personId: String,
) {
    val web = rememberOpenSchoolPage()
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
                val taught = group?.subjects?.firstOrNull { it.key == subject.key && it.mayGiveWork }
                DayRows(subject.toLearn) { skill ->
                    ListRow(
                        onClick =
                            if (taught == null) {
                                null
                            } else {
                                { web("classes/${group.id}/give?for=$personId&skill=${skill.id}&subject=${taught.id}") }
                            },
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
    var isWriting by rememberSaveable { mutableStateOf(false) }
    SaysNotes(model, app.snackbars, onSaved = { isWriting = false })
    Part(
        stringResource(R.string.school_student_notes_page),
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
        if (read.notes.isNotEmpty()) {
            DayRows(read.notes) { NoteRow(it, read) }
        } else {
            SchoolCover(stringResource(R.string.school_student_no_notes), PictureKind.Notes, ground = CoverGround.Unwritten)
        }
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
    if (family.isEmpty() && isReached) return Text(stringResource(R.string.school_student_no_family))
    val pickUp = stringResource(R.string.school_student_can_pick_up)
    Part(stringResource(R.string.school_student_family)) {
        if (!isReached) NobodyToWrite(canAdd = false)
        DayRows(family) { one ->
            ListRow(
                headline = { Text(one.name.full) },
                leading = { PersonFace(one.adultId, one.name.initials) },
                supporting = { Text(listOfNotNull(relationName(one.relation), pickUp.takeIf { one.mayPickUp }).joinToString()) },
            )
        }
    }
}
