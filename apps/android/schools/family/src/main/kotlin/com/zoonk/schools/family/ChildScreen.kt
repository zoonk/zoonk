package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.verticalScroll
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
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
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
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnnounceAbsenceOutput
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.OpenReportOutput
import com.zoonk.schools.api.models.SeeNotesOutputNotesInner
import com.zoonk.schools.api.models.SeeShownWritingOutput
import com.zoonk.schools.api.models.SeeTeachersOutputInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.TalksStore
import com.zoonk.schools.ui.ComingDays
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.DaysAtSchool
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.LastWhen
import com.zoonk.schools.ui.LastWords
import com.zoonk.schools.ui.SchoolLine
import com.zoonk.schools.ui.StagePhoto
import com.zoonk.schools.ui.TodayMark
import com.zoonk.schools.ui.cursorHere
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.showDays
import com.zoonk.schools.ui.shown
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
    PageScaffold(onBack = onBack, title = { Text(child.name) }, columnWidth = FAMILY_WIDTH) { padding ->
        Column(
            Modifier
                .padding(padding)
                .verticalScroll(rememberBarScrollState())
                .centeredColumn(FAMILY_WIDTH)
                .padding(pagePadding()),
            Arrangement.spacedBy(36.dp),
        ) {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
                Face(child.initials, size = 48.dp * glyphScale())
                Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                    StepTitle(child.name, Modifier.pageTitle())
                    SchoolLine(school?.shown, child.className)
                }
                TodayMark(child.today, school?.timeZone ?: "UTC")
            }
            if (child.coming.isNotEmpty()) ComingDays(child)
            parts()
        }
    }
}

/** What a parent comes to know of one child: the days, the marks, who to write to and what the school has of them. */
@Composable
internal fun ChildParts(
    app: SchoolsContainer,
    child: ListChildrenOutputInner,
    timeZone: String,
    /** The questions the page asks already, over all this. */
    asked: Set<String>,
    model: ChildViewModel,
    from: FromChild,
) {
    val resource = app.family.child(UUID.fromString(child.id))
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val details = (state as? LoadState.Loaded)?.value
    var isSayingAway by rememberSaveable { mutableStateOf(false) }
    var writingTo by rememberSaveable { mutableStateOf<String?>(null) }

    VisitOf(model.visit)
    ActOn(model.saidAway) {
        isSayingAway = false
        from.onSaidAway(it)
    }
    ActOn(model.written) {
        writingTo = null
        model.words.clearText()
        from.onOpenTalk(it.toString())
    }

    // Once the school year has no class left, there's no day to be away from.
    val nextClassDay = child.nextClassDay?.toJavaLocalDate()
    val ahead: @Composable ColumnScope.() -> Unit = {
        if (nextClassDay != null) {
            OutlinedButton(
                onClick = {
                    model.forgetProblem()
                    isSayingAway = true
                },
                Modifier.fillMaxWidth(),
                leadingIcon = { ButtonIcon(R.drawable.ic_event_busy) },
                size = ButtonSize.Large,
            ) { Text(stringResource(R.string.school_family_away)) }
        }
        SaidAway(child, model)
    }
    DaysAtSchool(details?.days, ahead.takeIf { nextClassDay != null || child.saidAway.isNotEmpty() })
    when {
        details != null -> {
            details.report?.let { ChildMarks(it, child.name, from.onOpenReport) }
            details.writing?.let { Writing(it, child.languages, app.sound) { workId, name -> app.workFileUrl(workId.toString(), name) } }
            Notes(details.notes, child.today.day.toJavaLocalDate())
            WhoToWrite(app.talks, details.teachers, child, timeZone, asked, from.onOpenTalk) {
                model.forgetProblem()
                writingTo = it.id
            }
        }

        state is LoadState.Failed -> {
            DidNotLoad(onRetry = { scope.launch { resource.refresh() } })
        }

        else -> {
            Skeleton(Modifier.fillMaxWidth().height(120.dp))
        }
    }
    // Last, so nothing that loads pushes it from under a finger.
    if (details != null || state is LoadState.Failed) {
        ListRow(
            headline = { Text(stringResource(R.string.school_family_yours)) },
            Modifier.bleed(16.dp),
            onClick = from.onOpenFamily,
            leading = { MarkIcon(ZoonkR.drawable.ic_group, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        )
    }

    if (isSayingAway && nextClassDay != null) {
        SayAwaySheet(model, child.name, nextClassDay, child.today.day.toJavaLocalDate(), onClose = { isSayingAway = false })
    }
    val teacher = details?.teachers?.firstOrNull { it.id == writingTo }
    if (teacher != null) WriteSheet(model, teacher, onClose = { writingTo = null })
}

/** The newest term's marks, and a press away what each teacher wrote and the paper. */
@Composable
private fun ChildMarks(
    report: OpenReportOutput,
    name: String,
    onOpenReport: () -> Unit,
) {
    val more: @Composable () -> Unit = {
        ListRow(
            headline = { Text(stringResource(R.string.school_family_report, name)) },
            onClick = onOpenReport,
            leading = { MarkIcon(ZoonkR.drawable.ic_bar_chart, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        )
    }
    val term = report.terms.firstOrNull()
    if (term == null) Column(Modifier.bleed(16.dp)) { more() } else TermMarks(report, term, saysPass = true, more)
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
                    leading = { Face(talk.initials.orEmpty()) },
                    leadingIsGlyph = false,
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
                        leading = { Face(teacher.initials) },
                        leadingIsGlyph = false,
                        supporting = listRowDescription(teacher.subject?.readName(language, child.languages)),
                    )
                }
            }
    DaySection(stringResource(R.string.school_messages), rows) { it() }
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
private fun Notes(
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
private fun Writing(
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
