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
import androidx.compose.runtime.key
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
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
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
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeNotesOutput
import com.zoonk.schools.api.models.SeeNotesOutputNotesInner
import com.zoonk.schools.api.models.SeePersonOutput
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
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.TalkRow
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.readName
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
                ThingHead(stringResource(heading), readout = {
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
                    val learned = learning?.collectShown()?.value?.value
                    val next =
                        learned?.subjects?.firstOrNull { subject ->
                            subject.toLearn.isNotEmpty() && group?.subjects.orEmpty().any { it.key == subject.key && it.mayGiveWork }
                        }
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
                    } else if (group != null && next != null) {
                        val skill = next.toLearn.first()
                        val subject = group.subjects.first { it.key == next.key && it.mayGiveWork }
                        SchoolCover(
                            skill.name,
                            PictureKind.Practice,
                            ground = CoverGround.Needed,
                            line = stringResource(R.string.school_student_learning),
                        ) {
                            CoverButton(stringResource(R.string.school_student_find, student.name.short), inBrowser = true) {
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
                                PictureKind.Lesson,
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
                    WhatDidNotLoad(listOfNotNull(learning, road))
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
    picture: (@Composable () -> Unit)? = null,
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
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    picture?.invoke()
                    SectionHeader(title, Modifier.padding(end = 12.dp))
                }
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
    for (subject in learning.subjects) {
        key(subject.key) {
            Part(
                subject.name.readName(language, learning.languages),
                picture = { SubjectPicture(subject.key, 36.dp, learning.languages) },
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
                    var expanded by rememberSaveable { mutableStateOf(false) }
                    val short = !expanded && subject.toLearn.size > 6
                    DayRows(if (short) subject.toLearn.take(5) else subject.toLearn) { skill ->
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
                            meta =
                                if (taught ==
                                    null
                                ) {
                                    null
                                } else {
                                    ({ Text(stringResource(R.string.school_student_practice), style = MaterialTheme.typography.bodySmall) })
                                },
                        )
                    }
                    if (short) {
                        TextButton({ expanded = true }, edge = ButtonEdge.Start) {
                            Text(stringResource(R.string.school_look_more, subject.toLearn.size - 5))
                        }
                    }
                }
            }
        }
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
