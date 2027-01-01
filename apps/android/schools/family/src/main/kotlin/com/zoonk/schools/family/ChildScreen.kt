package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.clearText
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnnounceAbsenceOutput
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.SeeNotesOutputNotesInner
import com.zoonk.schools.api.models.SeeShownWritingOutput
import com.zoonk.schools.api.models.SeeTeachersOutputInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.TalksStore
import com.zoonk.schools.ui.ComingDays
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.LastWhen
import com.zoonk.schools.ui.LastWords
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.StagePhoto
import com.zoonk.schools.ui.TodayMark
import com.zoonk.schools.ui.cursorHere
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.showDays
import com.zoonk.schools.ui.shownName
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.util.UUID
import com.zoonk.android.R as ZoonkR

private const val MAX_WORDS = 2000

/** Where a tap on a child's page leads. */
class FromChild(
    val onOpenReport: () -> Unit,
    val onOpenFamily: () -> Unit,
    val onOpenTalk: (deliveryId: String) -> Unit,
    val onSaidAway: (AnnounceAbsenceOutput.Next) -> Unit,
)

/** A family's page about one child. What Today already knew of them is drawn at once, and the rest comes in under it. */
@Composable
internal fun ChildScreen(
    child: ListChildrenOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    onBack: () -> Unit,
    parts: @Composable () -> Unit,
) {
    ChildPage(child.name, onBack) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
            PersonFace(child.id, child.initials, size = 48.dp * glyphScale())
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                StepTitle(child.name, Modifier.pageTitle())
                TodayMark(child.today, school?.timeZone ?: "UTC")
            }
        }
        parts()
    }
}

/** What a parent comes to know of one child: the days, the marks, who to write to and what the school has of them. */
@Composable
internal fun ChildParts(
    app: SchoolsContainer,
    child: ListChildrenOutputInner,
    timeZone: String,
    away: Boolean,
    /** The questions the page asks already, over all this. */
    asked: Set<String>,
    /** A family's Today has its own button to say they're away. */
    isOnToday: Boolean,
    model: ChildViewModel,
    from: FromChild,
) {
    var isSayingAway by rememberSaveable { mutableStateOf(away) }
    var writing by rememberSaveable { mutableStateOf(false) }
    var coming by rememberSaveable { mutableStateOf(false) }

    VisitOf(model.visit)
    ActOn(model.saidAway) {
        isSayingAway = false
        from.onSaidAway(it)
    }
    // Once the school year has no class left, there's no day to be away from.
    val nextClassDay = child.nextClassDay?.toJavaLocalDate()
    val today = child.today.day.toJavaLocalDate()
    val nextDay =
        if (nextClassDay != null) {
            stringResource(R.string.school_family_for_day, formatDate(nextClassDay, currentLocale(), DateStyle.Weekday, today))
        } else {
            stringResource(R.string.school_family_coming_up)
        }
    SaidAway(child, model)
    Doors {
        if (nextClassDay != null && !isOnToday) {
            Door(stringResource(R.string.school_family_name_away, child.name), PictureKind.Sick) {
                model.forgetProblem()
                isSayingAway = true
            }
        }
        Door(stringResource(R.string.school_family_report, child.name), PictureKind.Grades, onClick = from.onOpenReport)
        Door(stringResource(R.string.school_family_write_school), PictureKind.Message) { writing = true }
        if (child.coming.isNotEmpty()) Door(nextDay, PictureKind.GiveWork) { coming = true }
    }
    ListRow(
        headline = { Text(stringResource(R.string.school_family_yours)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = from.onOpenFamily,
        leading = { KindPicture(PictureKind.Home, 48.dp) },
        chevron = true,
    )
    if (coming) ReadSheet(nextDay, { coming = false }) { ComingDays(child) }
    if (writing) {
        WriteToSchool(app, child, timeZone, asked, model, from.onOpenTalk) { writing = false }
    }
    if (isSayingAway && nextClassDay != null) {
        SayAwaySheet(
            model,
            child.name,
            nextClassDay,
            today,
            child.classDays.map { it.toJavaLocalDate() },
            onClose = { isSayingAway = false },
        )
    }
}

@Composable
fun FamilyWrite(
    app: SchoolsContainer,
    children: List<ListChildrenOutputInner>,
    onOpenTalk: (String) -> Unit,
) {
    if (children.isEmpty()) return
    var writing by rememberSaveable { mutableStateOf(false) }
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    OutlinedButton(
        onClick = {
            picked = children.singleOrNull()?.id
            writing = true
        },
        leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_edit) },
    ) { Text(stringResource(R.string.school_writing_write)) }
    if (!writing) return
    val child = children.firstOrNull { it.id == picked }
    if (child == null) {
        ReadSheet(stringResource(R.string.school_family_about), { writing = false }) {
            Doors {
                children.forEach { one ->
                    Door(one.name, art = { PersonFace(one.id, one.initials, size = it) }) { picked = one.id }
                }
            }
        }
        return
    }
    val model = viewModel(key = child.id) { ChildViewModel(app.family, UUID.fromString(child.id), createSavedStateHandle()) }
    VisitOf(model.visit)
    WriteToSchool(app, child, schoolOf(child)?.timeZone ?: "UTC", emptySet(), model, onOpenTalk) { writing = false }
}

@Composable
private fun WriteToSchool(
    app: SchoolsContainer,
    child: ListChildrenOutputInner,
    timeZone: String,
    asked: Set<String>,
    model: ChildViewModel,
    onOpenTalk: (String) -> Unit,
    close: () -> Unit,
) {
    val resource = app.family.teachers(UUID.fromString(child.id))
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    var writingTo by rememberSaveable(child.id) { mutableStateOf<String?>(null) }
    ActOn(model.written) {
        model.words.clearText()
        close()
        onOpenTalk(it.toString())
    }
    val teachers = state.value.orEmpty()
    val teacher = teachers.firstOrNull { it.id == writingTo }
    if (teacher != null) {
        WriteSheet(model, teacher, onClose = { writingTo = null })
        return
    }
    ReadSheet(stringResource(R.string.school_family_who_write), close) {
        when (state) {
            is LoadState.Failed -> {
                DidNotLoad(onRetry = { scope.launch { resource.refresh() } })
            }

            LoadState.Idle, LoadState.Loading -> {
                Skeleton(Modifier.fillMaxWidth().height(120.dp))
            }

            else -> {
                WhoToWrite(app.talks, teachers, child, timeZone, asked, {
                    close()
                    onOpenTalk(it)
                }) {
                    model.forgetProblem()
                    writingTo = it.id
                }
            }
        }
    }
}

@Composable
internal fun ReadSheet(
    title: String,
    close: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    FamilySheet(title, null, false, true, null, {}, close, content)
}

/** Everyone at this child's school the family already talks with, then each teacher they didn't write to yet. */
@Composable
private fun WhoToWrite(
    store: TalksStore,
    teachers: List<SeeTeachersOutputInner>,
    child: ListChildrenOutputInner,
    timeZone: String,
    asked: Set<String>,
    onOpenTalk: (String) -> Unit,
    onWrite: (SeeTeachersOutputInner) -> Unit,
) {
    val state by store.talks.collectShown()
    // The rows come together, so none moves under a finger.
    if (state == LoadState.Idle || state == LoadState.Loading) return
    val language = currentLocale().language
    val written =
        state.value
            .orEmpty()
            .filter { child.id in it.childIds && it.withId != null && it.id !in asked }
            .distinctBy { it.withId }
    val writtenIds = written.map { it.withId }.toSet()
    val rows: List<@Composable () -> Unit> =
        written.map<_, @Composable () -> Unit> { talk ->
            {
                val subject = teachers.firstOrNull { it.id == talk.withId }?.subject?.readName(language, child.languages)
                ListRow(
                    headline = { Text(factsLine(talk.name, subject), maxLines = 2, overflow = TextOverflow.Ellipsis) },
                    onClick = { onOpenTalk(talk.id) },
                    leading = { PersonFace(talk.withId ?: talk.id, talk.initials.orEmpty()) },
                    supporting = { LastWords(talk) },
                    trailing = { LastWhen(talk, timeZone) },
                    chevron = true,
                )
            }
        } +
            teachers.filter { it.id !in writtenIds }.map { teacher ->
                {
                    ListRow(
                        headline = { Text(teacher.name) },
                        onClick = { onWrite(teacher) },
                        leading = { PersonFace(teacher.id, teacher.initials) },
                        supporting = listRowDescription(teacher.subject?.readName(language, child.languages)),
                    )
                }
            }
    if (rows.isEmpty()) {
        Text(stringResource(R.string.school_nothing_yet))
    } else {
        DayRows(rows) { it() }
    }
}

/** The days a family said their child won't come or comes later, until they pass or the family takes them back. */
@Composable
private fun SaidAway(
    child: ListChildrenOutputInner,
    model: ChildViewModel,
) {
    if (child.saidAway.isEmpty()) return
    DayRows(child.saidAway) { said ->
        val days =
            showDays(said.startsOn.toJavaLocalDate(), said.endsOn.toJavaLocalDate(), child.today.day.toJavaLocalDate(), currentLocale())
        ListRow(
            headline = { Text(days) },
            leading = { DoneMark() },
            supporting =
                listRowDescription(
                    stringResource(if (said.comesLater) R.string.school_family_away_later else R.string.school_family_away_known),
                ),
            trailing =
                if (said.canTakeBack) {
                    {
                        TextButton(onClick = { model.takeBack(said) }, enabled = model.busy == null, edge = ButtonEdge.End) {
                            Text(stringResource(R.string.school_family_undo))
                        }
                    }
                } else {
                    null
                },
        )
    }
    if (model.problem?.change == ChildViewModel.TAKE_BACK) InlineFailure(stringResource(R.string.school_messages_failed))
}

@Composable
internal fun Notes(
    notes: List<SeeNotesOutputNotesInner>,
    today: LocalDate,
) = Section(stringResource(R.string.school_student_notes), notes) { note ->
    ListRow(
        headline = { Text(note.words ?: note.kind.shownName()) },
        supporting = listRowDescription(listOf(note.kind.shownName().takeIf { note.words != null }, note.writtenBy).factsLine()),
        meta = { NoteDay(note.day.toJavaLocalDate(), today) },
    )
}

/** The page they wrote and what they can do now, in plain words. */
@Composable
internal fun Writing(
    writing: SeeShownWritingOutput,
    languages: List<String>,
    output: AudioOutput,
    photoUrl: (UUID, String) -> String,
) {
    val language = currentLocale().language
    val words = writing.about.readName(language, languages)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(R.string.school_student_writing))
        writing.photo?.let { StagePhoto(photoUrl(it.workId, it.name)) }
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(words, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            ReadAloudButton(output, language, listOf(words))
        }
    }
}

@Composable
private fun NoteDay(
    day: LocalDate,
    today: LocalDate,
) = Text(
    formatDate(day, currentLocale(), today = today),
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    style = MaterialTheme.zoonkType.data,
)

/** A titled list, or nothing. */
@Composable
internal fun <T> Section(
    title: String,
    items: List<T>,
    after: (@Composable () -> Unit)? = null,
    row: @Composable (T) -> Unit,
) {
    if (items.isEmpty() && after == null) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(title)
        Column(Modifier.bleed(16.dp).dividedRows()) {
            items.forEachIndexed { index, item ->
                if (index > 0) ListDivider()
                row(item)
            }
            after?.let {
                if (items.isNotEmpty()) ListDivider()
                it()
            }
        }
    }
}

/** A word to one of the child's teachers, in the family's own language. */
@Composable
private fun WriteSheet(
    model: ChildViewModel,
    teacher: SeeTeachersOutputInner,
    onClose: () -> Unit,
) {
    val label = stringResource(R.string.school_messages_words)
    FamilySheet(
        title = teacher.name,
        action = stringResource(R.string.school_messages_send),
        busy = model.busy != null,
        canSend = model.words.text.isNotBlank(),
        problem = model.problem?.let { stringResource(R.string.school_messages_failed) },
        onSend = { model.write(UUID.fromString(teacher.id)) },
        onClose = onClose,
    ) {
        OutlinedTextField(
            state = model.words,
            modifier = Modifier.fillMaxWidth().cursorHere().semantics { contentDescription = label },
            readOnly = model.busy != null,
            maxLength = MAX_WORDS,
            lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 4, maxHeightInLines = 8),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        )
        Text(
            stringResource(R.string.school_messages_kept),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}
