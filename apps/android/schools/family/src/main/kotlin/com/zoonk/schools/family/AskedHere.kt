package com.zoonk.schools.family

import android.content.pm.PackageManager
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.BookTogetherInput
import com.zoonk.schools.api.models.BookTogetherInputOthersInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.FamilyDay
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.Pager
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.showSchoolDay
import com.zoonk.schools.ui.showSchoolTime
import com.zoonk.schools.ui.writtenIn
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.toJavaInstant

/** More than this and the answers read better on the message's own page. */
private const val MOST_HERE = 3
private const val MOST_WORDS_HERE = 240

/** What asks for an answer, or came from the school itself, is read and answered in full inside its talk. */
private val ASKS = setOf("absence", "choice", "file", "meeting", "report", "signature", "year", "yesNo")

/** Shown the same way, with nothing to write back under it. */
private val ONLY_READ = setOf("meeting", "report", "year")

fun isAsked(kind: String): Boolean = kind in ASKS

fun takesOwnWords(kind: String): Boolean = kind in ASKS && kind !in ONLY_READ

@Composable
internal fun answerModel(
    messages: FamilyMessages,
    deliveryId: String,
): AnswerViewModel {
    val context = LocalContext.current
    val hasMicrophone = context.packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE)
    val recorder = AnswerViewModel.recorderFor(context)
    return viewModel(key = "answer-$deliveryId") {
        AnswerViewModel(
            messages,
            UUID.fromString(deliveryId),
            createSavedStateHandle(),
            recorder = { if (hasMicrophone) recorder(it) else null },
        )
    }
}

/** A question of the school's in full, inside its talk. */
@Composable
fun AskedQuestion(
    app: SchoolsContainer,
    deliveryId: String,
    onOpenReport: (childId: UUID) -> Unit,
    onNext: (() -> Unit)?,
) {
    val resource = app.familyMessages.message(UUID.fromString(deliveryId))
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val model = answerModel(app.familyMessages, deliveryId)
    VisitOf(model.visit)
    when (val shown = state) {
        is LoadState.Loaded -> {
            QuestionView(shown.value, app.familyMessages, model, app.sound, onOpenReport, underName = true, onNext = onNext)
        }

        is LoadState.Failed -> {
            DidNotLoad(onRetry = { scope.launch { resource.refresh() } })
        }

        LoadState.Empty -> {}

        LoadState.Idle, LoadState.Loading -> {
            PageLoading(Modifier.padding(vertical = 48.dp))
        }
    }
}

private class FamilyReplies : ViewModel() {
    private val answered = mutableStateMapOf<String, Pair<Int, ListQuestionsOutputInner>>()
    val visit = Visit { answered.clear() }

    fun keep(
        index: Int,
        question: ListQuestionsOutputInner,
    ) {
        answered[question.deliveryId] = index to question
    }

    fun pages(asked: List<ListQuestionsOutputInner>): List<ListQuestionsOutputInner> {
        val questions = asked.toMutableList()
        val firstReply = asked.takeWhile { it.kind == "absence" }.size
        answered.values.sortedBy { it.first }.forEach { (index, question) ->
            if (questions.none { it.deliveryId == question.deliveryId }) {
                questions.add(index.coerceIn(firstReply, questions.size), question)
            }
        }
        return questions
    }
}

@Composable
fun FamilyQuestions(
    app: SchoolsContainer,
    day: FamilyDay,
    onOpenTalk: (String) -> Unit,
) {
    val urgent = day.asked.firstOrNull { it.kind == "absence" }?.deliveryId
    var at by rememberSaveable(urgent) { mutableStateOf(0) }
    val groups =
        day.together
            .groupBy { it.schoolId }
            .values
            .toList()
    val replies = viewModel { FamilyReplies() }
    VisitOf(replies.visit)
    val questions = replies.pages(day.asked)
    val count = questions.size + groups.size
    if (count == 0) return
    val index = at.coerceAtMost(count - 1)
    val question = questions.getOrNull(index)
    val pager: @Composable () -> Unit = { Pager(index + 1, count) { at = (index + 1) % count } }
    if (question == null) {
        MeetingsTogether(app, groups[index - questions.size], onOpenTalk, pager)
    } else {
        key(question.deliveryId) {
            QuestionCard(app, question, onOpenTalk, pager) {
                replies.keep(index, question)
            }
        }
    }
}

internal fun asksInWords(
    kind: String,
    words: String,
) = kind in setOf("choice", "file", "signature", "tells", "yesNo") && words.length in 1..110

@Composable
private fun QuestionCard(
    app: SchoolsContainer,
    question: ListQuestionsOutputInner,
    onOpenTalk: (String) -> Unit,
    pager: @Composable () -> Unit,
    keep: () -> Unit,
) {
    val model = answerModel(app.familyMessages, question.deliveryId)
    VisitOf(model.visit)
    ActOn(model.looking) { onOpenTalk(question.deliveryId) }
    val here = question.choices.size in 1..MOST_HERE && question.words.length <= MOST_WORDS_HERE
    val school =
        LocalPeopleHere.current.current
            ?.who
            ?.schools
            ?.find { it.id == question.schoolId }
    val from = question.from
    val child = question.children.singleOrNull()
    val who =
        when {
            from == null -> {
                school?.name.orEmpty()
            }

            child == null -> {
                from.name
            }

            else -> {
                val read by app.family.teachers(UUID.fromString(child.id)).collectShown()
                val teacher = (read as? LoadState.Loaded)?.value?.any { it.id == from.id } == true
                stringResource(if (teacher) R.string.school_family_teacher else R.string.school_family_asker, from.name, child.name)
            }
        }
    val words = asksInWords(question.kind, question.words)
    val title = if (words) question.words else question.title
    val more = if (words) "" else question.words
    QuestionPanel(question.kind == "absence") {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Row(
                Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp)
                    .then(if (from == null) Modifier else Modifier.clickable(role = Role.Button) { onOpenTalk(question.deliveryId) }),
                Arrangement.spacedBy(12.dp),
                Alignment.CenterVertically,
            ) {
                if (from != null) {
                    PersonFace(from.id, from.initials)
                } else if (school != null) {
                    SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = 40.dp)
                }
                Text(who, Modifier.weight(1f, fill = false), style = MaterialTheme.typography.titleMedium)
                if (from != null) ListRowChevron()
            }
            ReadAloudButton(
                app.sound,
                question.language,
                listOf(who, title, more) + if (here) question.choices.map { it.label } else emptyList(),
            )
        }
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall.writtenIn(question.language))
        if (more.isNotEmpty()) Text(more, style = MaterialTheme.zoonkType.lessonText.writtenIn(question.language))
        val said = question.choices.find { it.key == model.chosen }
        if (said != null) {
            Row(
                Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
                Arrangement.spacedBy(8.dp),
                Alignment.CenterVertically,
            ) {
                DoneMark()
                Text(
                    stringResource(R.string.school_family_answered, said.label),
                    Modifier.weight(1f),
                    style = MaterialTheme.typography.titleMedium,
                )
                TextButton(onClick = model::changeAnswer) { Text(stringResource(R.string.school_family_change_answer)) }
            }
        } else if (here) {
            AnswerButtons(question.choices, null, question.language, model.busy) {
                keep()
                model.choose(it)
            }
        } else {
            OutlinedButton({ onOpenTalk(question.deliveryId) }, Modifier.fillMaxWidth(), colors = answerColors()) {
                Text(question.answer, style = MaterialTheme.typography.labelLarge.writtenIn(question.language))
            }
        }
        model.problem?.let { InlineFailure(stringResource(it.words())) }
        Row(Modifier.fillMaxWidth(), Arrangement.End) { pager() }
    }
}

private class TogetherViewModel(
    private val messages: FamilyMessages,
    handle: SavedStateHandle,
) : ChangeViewModel(handle) {
    fun book(picks: List<ListMeetingsTogetherOutputInner>) {
        val first = picks.first()
        val meetings =
            BookTogetherInput(
                deliveryId = UUID.fromString(first.deliveryId),
                others = picks.drop(1).map { BookTogetherInputOthersInner(UUID.fromString(it.deliveryId), UUID.fromString(it.slotId)) },
                slotId = UUID.fromString(first.slotId),
            )
        change("book", meetings) { messages.bookTogether(meetings, it) }
    }
}

/** Every teacher who wants to talk, one after the other on one trip, booked with one tap. */
@Composable
private fun MeetingsTogether(
    app: SchoolsContainer,
    picks: List<ListMeetingsTogetherOutputInner>,
    onOpenTalk: (String) -> Unit,
    pager: @Composable () -> Unit,
) {
    val ordered = picks.sortedBy { it.startsAt }
    val first = ordered.firstOrNull() ?: return
    val model = viewModel(key = "together-${first.schoolId}") { TogetherViewModel(app.familyMessages, createSavedStateHandle()) }

    QuestionPanel(needed = false) {
        val day = showSchoolDay(first.startsAt.toJavaInstant(), first.timeZone, DateStyle.WeekdayDay)
        Text(
            pluralStringResource(R.plurals.school_family_meet_together, ordered.size, ordered.size, day),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleLarge,
        )
        DayRows(ordered) { meeting ->
            ListRow(
                headline = { Text(stringResource(R.string.school_family_asker, meeting.teacher, meeting.child)) },
                supporting = { MeetingPlace(meeting.how, meeting.place) },
                meta = {
                    Text(showSchoolTime(meeting.startsAt.toJavaInstant(), meeting.timeZone), style = MaterialTheme.zoonkType.data)
                },
            )
        }
        model.problem?.let {
            InlineFailure(
                stringResource(if (it.reason == "taken") R.string.school_family_meet_all_taken else R.string.school_messages_failed),
            )
        }
        OutlinedButton({ model.book(ordered) }, Modifier.fillMaxWidth(), busy = model.busy != null, colors = answerColors()) {
            Text(stringResource(R.string.school_family_meet_book_all))
        }
        OutlinedButton({ onOpenTalk(first.deliveryId) }, Modifier.fillMaxWidth(), enabled = model.busy == null, colors = answerColors()) {
            Text(stringResource(R.string.school_family_meet_choose))
        }
        Box(Modifier.fillMaxWidth(), Alignment.CenterEnd) { pager() }
    }
}
