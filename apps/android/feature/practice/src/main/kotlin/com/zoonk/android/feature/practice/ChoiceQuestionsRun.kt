package com.zoonk.android.feature.practice

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.placementtest.TestStop
import com.zoonk.android.feature.placementtest.TestWaysOut
import com.zoonk.android.feature.placementtest.rememberWaysOut
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.ItemSet
import com.zoonk.android.feature.questions.ItemSetText
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.ListeningStimulus
import com.zoonk.android.feature.questions.NotSureButton
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionAnswer
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.SetPlace
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.FeedbackSubmissionContext
import java.util.UUID

enum class UndoState { Idle, Pending, Done, Failed }

/** The line over a result's bar when undoing didn't save. */
@Composable
internal fun UndoFailed(state: UndoState) {
    if (state != UndoState.Failed) return
    Text(
        stringResource(R.string.practice_undo_failed),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** Undo, before the result's main action in its row. */
@Composable
internal fun UndoButton(
    state: UndoState,
    onUndo: () -> Unit,
) {
    OutlinedButton(busy = state == UndoState.Pending, onClick = onUndo, leadingIcon = { ButtonIcon(R.drawable.ic_undo) }) {
        Text(stringResource(R.string.practice_undo))
    }
}

/**
 * Main's `ChoiceQuestionsRun`: one question at a time with no feedback until the end. "I don't know
 * yet" is an answer too. [onAnswer] takes each one as it's given and the host saves it while the next
 * shows; [answered] counts them. [onRetry] sends again what failed. Behind ✕, [stop] offers to end the
 * test with the answers given, beside leaving. [hint] shows over each question, unless [aside] shows
 * beside it on a wide window; a question's recording plays above it, kept apart by [askedIn].
 */
@Composable
internal fun ChoiceQuestionsRun(
    title: String,
    questions: List<Question>,
    answered: Int,
    words: TrueFalseWords,
    app: AppContainer,
    screen: String,
    askedIn: String,
    pending: Boolean,
    failures: Int,
    onAnswer: (Question, Answer) -> Unit,
    onRetry: () -> Unit,
    onClose: () -> Unit,
    stop: TestStop? = null,
    hint: (Question) -> String? = { null },
    aside: (@Composable ColumnScope.() -> Unit)? = null,
) {
    val saveReport = rememberSaveFailureReport(app, screen)
    val waysOut = rememberWaysOut()
    val total = questions.size
    // The last question stays while the answers are sent, with its Finish, or Try again when that failed.
    val shown = minOf(answered, questions.size - 1)
    val sent = answered >= total
    val question = questions.getOrNull(shown)
    var saved by rememberDraft()
    val pick = saved.answerFor(shown, question)
    val locked = pending || failures > 0 || sent
    // A stop can close a resumed test before another answer. Its pending save belongs to the main button.
    var sender by rememberSaveable { mutableStateOf(AnswerSender.Check) }
    val replacingAction = pending && (failures > 0 || !sent)

    fun send(
        by: AnswerSender,
        action: () -> Unit,
    ) {
        sender = by
        action()
    }

    val next: (() -> Unit)? =
        when {
            question != null && pick != null && !locked -> ({ send(AnswerSender.Check) { onAnswer(question, pick) } })
            else -> null
        }
    val stopping = stop?.takeIf { answered in 1 until total }

    TestWaysOut(stopping, waysOut, leave = onClose)

    RunFrame(
        title = title,
        question = question,
        place = shown,
        app = app,
        onClose = { if (stopping != null) waysOut.value = true else onClose() },
        mainAction = next,
        report = question?.let { FeedbackTarget(screen, FeedbackSubmissionContext.ContentKind.ITEM, UUID.fromString(it.itemId)) },
        progress = { if (total > 0) RunMeter(answered, total, answeredSegments(answered, total)) },
        actions =
            if (question == null) {
                null
            } else {
                {
                    if (failures > 0 && !pending) SaveErrorText(failures, onRetry, onReport = saveReport::open)
                    TaskActions { width ->
                        NotSureButton(
                            onClick = {
                                send(AnswerSender.NotSure) {
                                    saved = Draft(shown, question.itemId, null)
                                    onAnswer(question, Answer.DontKnow)
                                }
                            },
                            modifier = if (replacingAction && sender == AnswerSender.NotSure) Modifier.focusOnShow() else Modifier,
                            enabled = !locked,
                            busy = pending && sender == AnswerSender.NotSure,
                            focusableWhenDisabled = pending,
                            dontKnowYet = true,
                        )
                        Button(
                            busy = pending && sender == AnswerSender.Check,
                            onClick = { next?.invoke() },
                            modifier = if (replacingAction && sender == AnswerSender.Check) width.focusOnShow() else width,
                            enabled = next != null,
                            focusableWhenDisabled = pending,
                        ) {
                            Text(
                                stringResource(
                                    if (shown + 1 >= total) R.string.practice_finish else R.string.practice_next,
                                ),
                            )
                        }
                    }
                }
            },
        aside = aside,
    ) { part, inlineSet, asideShown ->
        if (question == null) return@RunFrame
        key(shown) {
            if (part.showsScreen) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        text = hint(question)?.takeUnless { asideShown }.orEmpty(),
                        modifier = Modifier.weight(1f).alignByBaseline(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Text(
                        text = stringResource(R.string.practice_count, shown + 1, total),
                        modifier = Modifier.alignByBaseline(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                    )
                }
                question.set?.let { set ->
                    if (set.listening != null) {
                        ListeningSet(set, "$askedIn:${question.itemId}", app)
                    } else if (inlineSet) {
                        ItemSetText(set)
                    }
                }
                ItemSupport(question)
                if (question.format != QuestionFormat.TrueFalse) QuestionTitle(question.question)
            }
            QuestionAnswer(
                question = question,
                words = words,
                allowBlank = false,
                check = null,
                draft = pick,
                enabled = !locked,
                onAnswer = { answer -> saved = Draft(shown, question.itemId, answer) },
                onSubmit = { answer -> if (!locked) send(AnswerSender.Check) { onAnswer(question, answer) } },
                part = part,
                focusAnswer = !locked,
            )
        }
    }
}

private fun answeredSegments(
    answered: Int,
    total: Int,
): List<TaskSegment> =
    List(total) {
        when {
            it < answered -> TaskSegment.Read
            it == answered -> TaskSegment.Current
            else -> TaskSegment.Ahead
        }
    }

/** A question's recording, with its place among the set's questions. */
@Composable
private fun ListeningSet(
    set: ItemSet,
    playsKey: String,
    app: AppContainer,
) {
    val listening = set.listening ?: return
    val session = app.sessions.current ?: return
    SetPlace(set)
    ListeningStimulus(
        listening = listening,
        playsKey = "$playsKey:${set.id}",
        session = session,
        speech = app.speech,
        plays = app.listeningPlays,
    )
}
