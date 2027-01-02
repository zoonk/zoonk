package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.SeeNotesOutput
import com.zoonk.schools.api.models.SeeNotesOutputNotesInner
import com.zoonk.schools.api.models.SeePersonOutput
import com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner.State
import com.zoonk.schools.api.models.SeeStudentFamilyOutputInner
import com.zoonk.schools.api.models.SeeStudentLearningOutput
import com.zoonk.schools.api.models.SeeStudentWorkOutput
import com.zoonk.schools.api.models.StudentSkill
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.classes.paths.PathsPage
import com.zoonk.schools.data.PathsAsked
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
import com.zoonk.schools.ui.relationName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.shownName
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.android.R as ZoonkR

internal fun SeePersonOutput.writeHome(
    personId: String,
    classId: String?,
): NewMessagePage? {
    if (classId == null || student.hears.isNullOrEmpty() || student.classes.none { it.id == classId }) return null
    return NewMessagePage(schoolId, classId, personId)
}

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
    val message = seen?.writeHome(page.personId, schoolClass?.id)

    ResourcePage(
        if (detail == null) schoolClass?.name.orEmpty() else page.name,
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            if (message != null) {
                IconButton({ navigator.open(message) }) {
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
            val work = if (may.seeLearning && (detail == null || detail == DetailOf.Work)) app.paths.work(id) else null
            val days = if (may.seeAttendance && (detail == null || detail == DetailOf.Days)) app.classes.days(id) else null
            val web = rememberOpenSchoolPage()
            val canReach = areas?.get("contacts") == SchoolAreaAction.CHANGE
            val addAdult: (@Composable () -> Unit)? =
                if (canReach) {
                    {
                        CoverButton(
                            stringResource(R.string.school_student_add_adult),
                            inBrowser = true,
                        ) { web("people/$id/family?ask=add") }
                    }
                } else {
                    null
                }
            if (detail != null) {
                val heading =
                    when (detail) {
                        DetailOf.Work -> R.string.school_student_work
                        DetailOf.Days -> R.string.school_student_away
                        DetailOf.Notes -> R.string.school_student_notes_page
                        DetailOf.Family -> R.string.school_student_family
                    }
                var writing by rememberSaveable(id) { mutableStateOf(false) }
                val mayAdd = may.writeNotes && detail == DetailOf.Notes
                ThingHead(stringResource(heading), line = page.name, readout = {
                    if (mayAdd) {
                        OutlinedButton(
                            onClick = {
                                notes.open()
                                writing = true
                            },
                            leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_add) },
                        ) { Text(stringResource(R.string.school_student_add_note)) }
                    }
                })
                if (mayAdd) {
                    SaysNotes(notes, app.snackbars, onSaved = { writing = false })
                    if (writing) {
                        val said = app.classes.notes(id)
                        val state by said.collectShown()
                        val scope = rememberCoroutineScope()
                        val read = state.value
                        if (read != null) {
                            QuickNote(id, page.name, read.kinds, read.hasFamilies, notes, onClose = { writing = false })
                        } else {
                            TitledSheet(stringResource(R.string.school_student_add_note), onDismiss = { writing = false }) {
                                ResourceContent(state, onRetry = { scope.launch { said.refresh() } }) {}
                            }
                        }
                    }
                }
            }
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
                    val need = findNeed(learning?.collectShown()?.value?.value, work?.collectShown()?.value?.value)
                    // Whoever can't change it reads it on the family's card, and the cover is what they can do.
                    val isSilent = student.hears?.isEmpty() == true
                    if (isSilent && canReach) {
                        if (student.hasAdults == false) {
                            NoAdult(addAdult)
                        } else {
                            SchoolCover(
                                stringResource(R.string.school_student_unreached),
                                PictureKind.Message,
                                ground = CoverGround.Needed,
                            ) {
                                CoverButton(
                                    stringResource(R.string.school_student_choose_contacts),
                                    inBrowser = true,
                                ) { web("people/$id/family") }
                            }
                        }
                    } else if (need != null) {
                        SchoolCover(
                            need.skill.name,
                            PictureKind.Practice,
                            picture = need.skill.picture,
                            ground = CoverGround.Needed,
                            line = stringResource(R.string.school_level_needs_hand),
                        ) {
                            CoverButton(stringResource(R.string.school_path_see)) {
                                navigator.open(PathsPage(PathsAsked(need.classId, need.classSubjectId, listOf(id), need.skill.id)))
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
                                line = if (isSilent && !canReach) stringResource(R.string.school_student_silent) else null,
                                isLineNeeded = true,
                            ) { navigator.open(StudentDetail(page, DetailOf.Family)) }
                        }
                        if (group?.may?.seeMarks ==
                            true
                        ) {
                            Door(
                                stringResource(R.string.school_class_grades),
                                PictureKind.Grades,
                                inBrowser = true,
                            ) { web("classes/${group.id}/grades") }
                        }
                        if (group?.may?.seePapers ==
                            true
                        ) {
                            Door(
                                stringResource(R.string.school_student_report),
                                PictureKind.ReportCard,
                                inBrowser = true,
                            ) { web("classes/${group.id}/papers?for=$id") }
                        }
                    }
                }

                DetailOf.Work -> {
                    val road = if (seesWork) app.classes.road(id) else null
                    val skills = learning?.collectShown()?.value?.value
                    val did = work?.collectShown()?.value?.value
                    val writing =
                        road
                            ?.collectShown()
                            ?.value
                            ?.value
                            ?.road
                    if (did != null) StudentPaths(id, did, app, navigator)
                    if (skills != null) StudentSkills(skills) { navigator.open(SkillPage(id, it.id, it.name)) }
                    if (writing != null) Part(stringResource(R.string.school_student_writing)) { WritingRoad(writing, app) }
                    val today = did?.today
                    if (did != null && today != null && did.done.isNotEmpty()) StudentDone(did.done, today.toJavaLocalDate())
                    val parts = listOfNotNull(learning, work, road)
                    val isRead = parts.map { it.collectShown().value.value }.all { it != null }
                    if (isRead && writing == null && did?.paths.isNullOrEmpty() && did?.done.isNullOrEmpty() &&
                        skills?.subjects.orEmpty().all { it.skills.isEmpty() }
                    ) {
                        SchoolCover(
                            stringResource(R.string.school_student_no_work),
                            PictureKind.TheirWork,
                            ground = CoverGround.Unwritten,
                            actions =
                                if (group != null && group.hasLessons && group.may.giveWork) {
                                    {
                                        CoverButton(
                                            stringResource(R.string.school_class_give),
                                            inBrowser = true,
                                        ) { web("classes/${group.id}/give?for=$id") }
                                    }
                                } else {
                                    null
                                },
                        )
                    }
                    WhatDidNotLoad(parts)
                }

                DetailOf.Days -> {
                    Loaded(days) { DaysAtSchool(it, standalone = true) }
                    WhatDidNotLoad(listOfNotNull(days))
                }

                DetailOf.Notes -> {
                    if (may.seeNotes) {
                        val said = app.classes.notes(id)
                        Loaded(said) { read ->
                            if (read.notes.isEmpty()) {
                                SchoolCover(
                                    stringResource(R.string.school_student_no_notes),
                                    PictureKind.Notes,
                                    ground = CoverGround.Unwritten,
                                )
                            } else {
                                DayRows(read.notes) { NoteRow(it, read) }
                            }
                        }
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
                    val talkState = talks?.collectShown()?.value
                    val own = talkState?.value.orEmpty().filter { id in it.childIds }
                    val adults = family?.collectShown()?.value?.value
                    if (adults != null) {
                        Family(adults, student.hears?.isEmpty() != true, addAdult, own, onOpenTalk)
                    }
                    if (talks != null) {
                        if (own.isEmpty() && family == null && (talkState is LoadState.Loaded || talkState == LoadState.Empty)) {
                            SchoolCover(stringResource(R.string.school_messages_none), PictureKind.Message, ground = CoverGround.Unwritten)
                        }
                        val other = own.filter { talk -> talk.audience != null || adults.orEmpty().none { it.adultId == talk.withId } }
                        DaySection(stringResource(R.string.school_messages), other) { talk ->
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
    content: @Composable () -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    SectionHeader(title)
    content()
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

/** One skill a student needs a hand with, where whoever is reading may give them a path for it. */
private class Need(
    val classId: String,
    val classSubjectId: String,
    val skill: StudentSkill,
)

/** What they need a hand with first in a subject whoever is reading gives work in, with no path open there. */
private fun findNeed(
    learning: SeeStudentLearningOutput?,
    work: SeeStudentWorkOutput?,
): Need? {
    val classId = work?.classId ?: return null
    val open = work.paths.filterNot { it.isFinished }.map { it.classSubjectId }
    return learning?.subjects.orEmpty().firstNotNullOfOrNull { subject ->
        val first = subject.skills.firstOrNull()?.takeIf { it.level == StudentSkill.Level.NEEDS_HAND }
        val id = subject.classSubjectId
        if (first != null && id != null && subject.mayGive && id !in open) Need(classId, id, first) else null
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
    addAdult: (@Composable () -> Unit)?,
    talks: List<ListTalksOutputInner>,
    onOpenTalk: (String) -> Unit,
) {
    if (family.isEmpty()) {
        NoAdult(addAdult)
        return
    }
    val pickUp = stringResource(R.string.school_student_can_pick_up)
    if (!isReached) NobodyToWrite(canAdd = addAdult != null)
    Doors {
        for (one in family) {
            val talk = talks.firstOrNull { it.audience == null && it.withId == one.adultId }
            Door(
                one.name.full,
                line = factsLine(relationName(one.relation), pickUp.takeIf { one.mayPickUp }),
                art = { PersonFace(one.adultId, one.name.initials, size = it) },
                onClick = talk?.let { { onOpenTalk(it.id) } },
            )
        }
    }
}

@Composable
private fun NoAdult(addAdult: (@Composable () -> Unit)?) {
    SchoolCover(
        stringResource(R.string.school_student_no_family),
        PictureKind.Home,
        ground = CoverGround.Needed,
        line = if (addAdult == null) stringResource(R.string.school_student_ask_adult) else null,
        actions = addAdult,
    )
}
