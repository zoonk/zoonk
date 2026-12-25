package com.zoonk.schools.family

import android.content.pm.PackageManager
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.BookTogetherInput
import com.zoonk.schools.api.models.BookTogetherInputOthersInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.ui.DidNotLoad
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
) {
    val resource = app.familyMessages.message(UUID.fromString(deliveryId))
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val model = answerModel(app.familyMessages, deliveryId)
    VisitOf(model.visit)
    when (val shown = state) {
        is LoadState.Loaded -> {
            QuestionView(shown.value, app.familyMessages, model, app.sound, onOpenReport)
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

/** One thing a school asks, answered where it's read. */
@Composable
fun QuestionCard(
    app: SchoolsContainer,
    question: ListQuestionsOutputInner,
    onOpenTalk: (deliveryId: String) -> Unit,
) {
    val model = answerModel(app.familyMessages, question.deliveryId)
    VisitOf(model.visit)
    // What the school does now is on the message's own page.
    ActOn(model.looking) { onOpenTalk(question.deliveryId) }

    // Nobody agrees to words they haven't seen: a long message is answered on its own page.
    val isAnsweredHere = question.choices.size in 1..MOST_HERE && question.words.length <= MOST_WORDS_HERE
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(20.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    question.title,
                    Modifier.fillMaxWidth().semantics { heading() },
                    style = MaterialTheme.typography.titleLarge.writtenIn(question.language),
                )
                if (question.words.isNotEmpty()) {
                    Text(
                        question.words,
                        Modifier.fillMaxWidth(),
                        maxLines = if (isAnsweredHere) Int.MAX_VALUE else 4,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.bodyLarge.writtenIn(question.language),
                    )
                }
            }
            if (isAnsweredHere) {
                AnswerButtons(question.choices, chosen = null, question.language, model.busy, model::choose)
            } else {
                Button(onClick = { onOpenTalk(question.deliveryId) }) {
                    Text(question.answer, style = MaterialTheme.typography.labelLarge.writtenIn(question.language))
                }
            }
            model.problem?.let { InlineFailure(stringResource(it.words())) }
        }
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
fun MeetingsTogether(
    app: SchoolsContainer,
    picks: List<ListMeetingsTogetherOutputInner>,
) {
    val ordered = picks.sortedBy { it.startsAt }
    val first = ordered.firstOrNull() ?: return
    val model = viewModel(key = "together-${first.schoolId}") { TogetherViewModel(app.familyMessages, createSavedStateHandle()) }

    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(16.dp)) {
            val day = showSchoolDay(first.startsAt.toJavaInstant(), first.timeZone, DateStyle.WeekdayDay)
            Text(
                stringResource(R.string.school_family_meet_together, day),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleLarge,
            )
            Column(Modifier.bleed(16.dp).dividedRows()) {
                ordered.forEachIndexed { index, meeting ->
                    if (index > 0) ListDivider()
                    ListRow(
                        headline = { Text(meeting.teacher) },
                        supporting = listRowDescription(meeting.child),
                        meta = {
                            Text(showSchoolTime(meeting.startsAt.toJavaInstant(), meeting.timeZone), style = MaterialTheme.zoonkType.data)
                        },
                    )
                }
            }
            model.problem?.let {
                InlineFailure(
                    stringResource(if (it.reason == "taken") R.string.school_family_meet_all_taken else R.string.school_messages_failed),
                )
            }
            Button(onClick = { model.book(ordered) }, busy = model.busy != null) {
                Text(stringResource(R.string.school_family_meet_book_all))
            }
        }
    }
}
