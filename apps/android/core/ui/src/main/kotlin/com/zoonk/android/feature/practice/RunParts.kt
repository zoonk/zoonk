package com.zoonk.android.feature.practice

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.questions.ItemSet
import com.zoonk.android.feature.questions.ListeningQuestions
import com.zoonk.android.feature.questions.ListeningStimulus
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.SetPlace
import com.zoonk.android.feature.questions.TranscriptLine
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.trueFalseLabel
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SavingProgressTitle
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.spaceAfterSentence
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType

private fun String.scoreFact() = replace(' ', '\u00A0')

@Composable
fun SwipeScore(
    tally: NetTally,
    words: TrueFalseWords,
) {
    val right = pluralStringResource(R.plurals.practice_net_right, tally.right, tally.right).scoreFact()
    val wrong = pluralStringResource(R.plurals.practice_net_wrong, tally.wrong, tally.wrong).scoreFact()
    val net = stringResource(R.string.practice_net, tally.right - tally.wrong).scoreFact()

    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        val score = stringResource(R.string.practice_net_tally, right, wrong, net)
        val scope = if (tally.mixed) "${trueFalseLabel(true, words)}/${trueFalseLabel(false, words)}" else null
        val text = factsLine(scope, score)
        val emphasis = SpanStyle(color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Medium)
        Text(
            text =
                buildAnnotatedString {
                    append(text)
                    text.lastIndexOf(net).takeIf { it >= 0 }?.let { addStyle(emphasis, it, it + net.length) }
                },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.data.withTabularFigures(),
        )
        if (tally.first) {
            Text(
                text = stringResource(R.string.exam_rule_net_cancels),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/**
 * A run's result in place of its questions: "Saving your progress" holds the title's place while
 * [saving], since only the server says it's done, then the title and [content], the numbers and the
 * day's moment. Where the screen splits ([ResultPages]) all of it takes the page before the split,
 * and the way on the page after.
 */
@Composable
private fun RunDone(
    title: String,
    saving: Boolean,
    detail: String?,
    error: String?,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    ResultPages(
        modifier = modifier,
        withMoment = !saving,
        columnModifier = Modifier.taskColumn(),
        done = {
            Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (saving) SavingProgressTitle() else StepTitle(title)
                detail?.takeUnless { saving }?.let {
                    Text(text = it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
                }
                error?.takeUnless { saving }?.let {
                    Text(text = it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyLarge)
                }
            }
            if (!saving) content()
        },
        next = {},
    )
}

/**
 * A screen of a run with one decision (an intro, a wait, a note), its way on in [bottomBar]: across
 * an unfolded book's fold it keeps to the page before it, the way on under what it acts on.
 */
@Composable
fun RunPage(
    onClose: () -> Unit,
    title: @Composable () -> Unit = {},
    bottomBar: (@Composable () -> Unit)? = null,
    headerActions: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    TaskScaffold(
        onClose = onClose,
        title = title,
        actions = { headerActions?.invoke() },
        bottomBar = bottomBar,
        lonePage = true,
    ) { padding ->
        RunColumn(Modifier.padding(padding), content = content)
    }
}

@Composable
fun RunColumn(
    modifier: Modifier,
    scroll: ScrollState = rememberScrollState(),
    content: @Composable ColumnScope.() -> Unit,
) {
    TrackBarEdge(scroll)
    BeforeFold(modifier) { beforeFold ->
        Column(
            beforeFold
                .fillMaxSize()
                .verticalScroll(scroll)
                .padding(vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(Modifier.taskColumn(), verticalArrangement = Arrangement.spacedBy(24.dp), content = content)
        }
    }
}

@Composable
fun RunIntro(
    title: String,
    detail: String? = null,
    titleFocus: FocusRequester? = null,
) {
    val titleModifier = titleFocus?.let { Modifier.focusRequester(it).focusable() } ?: Modifier
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        StepTitle(text = title, modifier = titleModifier)
        detail?.let { Text(text = it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge) }
    }
}

@Composable
fun RunFinished(
    title: String,
    action: String,
    saving: Boolean,
    onClose: () -> Unit,
    detail: String? = null,
    headerTitle: String? = null,
    actions: (@Composable () -> Unit)? = null,
    /** Why the run isn't over yet (its end didn't get through), under the title as main's save error. */
    error: String? = null,
    content: @Composable () -> Unit,
) {
    ResultScreen {
        TaskScaffold(
            onClose = onClose,
            title = { headerTitle?.let { LessonTitle(it) } },
            bottomBar = {
                TaskActionBar {
                    if (actions != null) {
                        actions()
                    } else {
                        TaskActions { width ->
                            Button(
                                busy = saving,
                                onClick = onClose,
                                modifier = if (saving) width.focusOnShow() else width,
                            ) { Text(action) }
                        }
                    }
                }
            },
        ) { padding -> RunDone(title, saving, detail, error, modifier = Modifier.padding(padding), content = content) }
    }
}

@Composable
fun RunLoading(onClose: () -> Unit) {
    TaskScaffold(onClose = onClose) { padding -> PageLoading(Modifier.padding(padding)) }
}

@Composable
fun RunLoadFailed(
    onClose: () -> Unit,
    onRetry: () -> Unit,
) {
    TaskScaffold(onClose = onClose) { padding -> LoadFailedMessage(onRetry, Modifier.padding(padding)) }
}

/**
 * Main's `SetRecording`: a recording its set's questions are about, played before they're answered. [askedIn] keeps its plays
 * apart from those of another task that asks it, and [transcript] shows what it said once it may. A caller that goes on to the
 * set's next question keys it by the set, so it keeps playing while the learner answers along, as in the exam.
 */
@Composable
fun ListeningSet(
    set: ItemSet,
    askedIn: String,
    app: AppContainer,
    practice: Boolean = false,
    questions: ListeningQuestions? = null,
    transcript: List<TranscriptLine>? = null,
    placed: Boolean = true,
) {
    val listening = set.listening ?: return
    val session = app.sessions.current ?: return
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (placed) SetPlace(set)
        ListeningStimulus(
            listening = if (transcript == null) listening else listening.copy(transcript = transcript),
            playsKey = "$askedIn:${set.id}",
            session = session,
            speech = app.speech,
            plays = app.listeningPlays,
            practice = practice,
            questions = questions,
        )
    }
}

/** The questions a run asks about [question]'s recording, to read before it plays. */
fun listeningQuestions(
    questions: List<Question>,
    question: Question,
): ListeningQuestions {
    val onRecording = questions.filter { it.set?.id == question.set?.id }
    return ListeningQuestions(onRecording.indexOfFirst { it.itemId == question.itemId }, onRecording.map { it.question })
}

/** [onRetry] sends the same answer again: the only way to resend an "I don't know" or a time-up answer. */
@Composable
fun SaveErrorText(
    failures: Int,
    onRetry: (() -> Unit)? = null,
    onReport: () -> Unit,
    firstFailureMessage: String = stringResource(R.string.player_not_saved),
    onReconnect: (() -> Unit)? = onRetry,
    retryLabel: String = stringResource(R.string.practice_try_again),
    liveRegion: LiveRegionMode = LiveRegionMode.Polite,
    textStyle: TextStyle = MaterialTheme.typography.bodyMedium,
) {
    val offline = rememberOffline(onReconnect)
    Column {
        val message =
            when {
                offline -> stringResource(R.string.generation_connection_lost)
                failures > 1 -> stringResource(R.string.practice_save_error_repeat)
                else -> firstFailureMessage
            }
        Text(
            text =
                buildAnnotatedString {
                    append(message)
                    if (onRetry != null) {
                        append(spaceAfterSentence(message))
                        append(statusLink(retryLabel, onRetry))
                    }
                },
            modifier =
                (if (onRetry != null) Modifier.focusOnShow(failures) else Modifier)
                    .semantics { this.liveRegion = liveRegion },
            color = MaterialTheme.colorScheme.error,
            style = textStyle,
        )
        if (!offline && failures > 1) {
            TextButton(
                onClick = onReport,
                edge = ButtonEdge.Start,
                leadingIcon = { ButtonIcon(R.drawable.ic_flag) },
            ) {
                Text(stringResource(R.string.feedback_report_problem))
            }
        }
    }
}
