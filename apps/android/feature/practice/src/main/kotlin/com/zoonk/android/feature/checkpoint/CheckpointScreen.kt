package com.zoonk.android.feature.checkpoint

import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.recode
import com.zoonk.android.feature.ceremonies.MomentAfterCeremony
import com.zoonk.android.feature.ceremonies.MomentBuddy
import com.zoonk.android.feature.certificates.naming
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.practice.ListeningSet
import com.zoonk.android.feature.practice.RunFrame
import com.zoonk.android.feature.practice.RunHeader
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.runAccount
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerCheck
import com.zoonk.android.feature.questions.AnswerLine
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.ItemText
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionAnswer
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.WorkedSteps
import com.zoonk.android.feature.questions.initialAnswer
import com.zoonk.android.feature.questions.picks
import com.zoonk.android.feature.questions.trueFalseLabel
import com.zoonk.android.feature.session.DayMoment
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.characters.TricksterAct
import com.zoonk.android.ui.characters.TricksterActorState
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.characters.rememberTricksterActorState
import com.zoonk.android.ui.characters.shieldCracks
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.FeedbackPanel
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.FeedbackVerdict
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.MomentReadouts
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.android.ui.scaffold.TaskAside
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.taskAsideBeside
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.Checkpoint
import com.zoonk.api.models.CheckpointPhase
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.LanguageCheckpointCall
import com.zoonk.api.models.StudyBlockCompletionCheckpointAnswersInner
import com.zoonk.api.models.StudyQuestionAnswer
import kotlinx.coroutines.launch
import java.util.UUID

/** `/checkpoint/{blockId}` when it isn't a language call: the duel or the week's challenge. */
@Composable
fun CheckpointScreen(
    route: AppRoute.Checkpoint,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val blockId = remember(route.blockId) { runCatching { UUID.fromString(route.blockId) }.getOrNull() }
    if (blockId == null) {
        TaskNotFound(navigator)
        return
    }
    val viewModel = viewModel(key = "checkpoint:$blockId:${runAccount(app)}") { CheckpointViewModel(blockId, app.checkpoints) }
    val duel by viewModel.duel.collectAsStateWithLifecycle()
    val closed by viewModel.closed.collectAsStateWithLifecycle()

    LaunchedEffect(closed) { if (closed) navigator.closeTask() }
    BackHandler(onBack = viewModel::close)

    when (val shown = duel) {
        null -> {
            CheckpointRead(blockId, route, viewModel, app, navigator)
        }

        else -> {
            if (shown.state.showsResult) {
                MomentAfterCeremony(
                    app,
                    shown.state.completion?.ceremony,
                    shown.state.completion
                        ?.certificates
                        .orEmpty()
                        .map { it.naming },
                    onSeePlus = { navigator.open(AppRoute.Subscription) },
                ) { buddy ->
                    DuelResult(shown, viewModel, app, buddy)
                }
            } else {
                val skip = studyBlockSkip(app, navigator, shown.read.checkpoint.sessionId, select = { it.id == blockId })
                val canSkip = shown.state.verdicts.isEmpty() && !shown.state.pending
                CompositionLocalProvider(LocalStudyBlockSkip provides (if (canSkip) skip else StudyBlockSkipAction())) {
                    DuelPlay(shown, viewModel, app)
                }
            }
        }
    }
}

/** Main's checkpoint page: a challenge not yet open, or Plus's without a call, shows its intro; a mock its own screen. */
@Composable
private fun CheckpointRead(
    blockId: UUID,
    route: AppRoute.Checkpoint,
    viewModel: CheckpointViewModel,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val loaded by viewModel.checkpoint.collectShown()
    val fresh by viewModel.checkpoint.freshState.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    // L9's call screen read this before handing over; a call that needs Plus opens the challenge's intro.
    val call by app.conversations
        .checkpointCall(blockId)
        .state
        .collectAsStateWithLifecycle()
    val plusRequired = (call as? LoadState.Loaded)?.value is LanguageCheckpointCall.LanguageCheckpointCallPlusRequiredValue

    when (val read = loaded) {
        is LoadState.Loaded -> {
            val checkpoint = read.value
            val intro =
                plusRequired || checkpoint.status == Checkpoint.Status.PENDING ||
                    (checkpoint.status == Checkpoint.Status.SKIPPED && checkpoint.endedWithoutQuestions != true)
            val elsewhere =
                when {
                    intro -> checkpoint.planItemId?.let { AppRoute.Challenge(it.toString(), route.sessionId, route.blockId) }
                    checkpoint.mock -> AppRoute.Mock(route.blockId, route.sessionId)
                    else -> null
                }
            when {
                elsewhere != null -> {
                    LaunchedEffect(elsewhere) {
                        navigator.closeTask()
                        navigator.open(elsewhere)
                    }
                    RunLoading(navigator::closeTask)
                }

                intro -> {
                    TaskNotFound(navigator)
                }

                else -> {
                    LaunchedEffect(checkpoint, fresh) { viewModel.begin(checkpoint) }
                    if (fresh is LoadState.Failed) {
                        RunLoadFailed(navigator::closeTask, onRetry = { scope.launch { viewModel.checkpoint.refresh() } })
                    } else {
                        RunLoading(navigator::closeTask)
                    }
                }
            }
        }

        is LoadState.Failed -> {
            if (read.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                RunLoadFailed(navigator::closeTask, onRetry = { scope.launch { viewModel.checkpoint.refresh() } })
            }
        }

        LoadState.Empty -> {
            TaskNotFound(navigator)
        }

        else -> {
            RunLoading(navigator::closeTask)
        }
    }
}

@Composable
private fun eyebrow(checkpoint: Checkpoint): String =
    checkpointName(checkpoint.kind == Checkpoint.Kind.WEEKLY, checkpoint.kind == Checkpoint.Kind.FINAL_BOSS, checkpoint.phase)

/** A challenge's name, as its intro and its duel say it (main's `useChallengeName`). */
@Composable
internal fun checkpointName(
    weekly: Boolean,
    finalBoss: Boolean,
    phase: CheckpointPhase?,
): String =
    when {
        weekly -> stringResource(R.string.checkpoint_weekly)
        finalBoss -> stringResource(R.string.checkpoint_final)
        phase != null -> stringResource(R.string.checkpoint_phase, (phase.index + 1).toString())
        else -> stringResource(R.string.checkpoint_phase_plain)
    }

@Composable
internal fun DuelPlay(
    duel: Duel,
    viewModel: CheckpointViewModel,
    app: AppContainer,
) {
    val saveReport = rememberSaveFailureReport(app, "checkpoint")
    val (read, state) = duel
    val score = state.score(read)
    val question = state.current(read)
    val empty = score.questions == 0
    // Kept across resizing, so a fold or a rotation never plays his reaction again.
    val trickster = rememberTricksterActorState()

    LaunchedEffect(state.feedback) {
        state.feedback?.let { trickster.play(if (it.isCorrect) TricksterAct.Sly else TricksterAct.Smug, it.itemId) }
    }

    // A duel shows a recording's set with its question and never a passage beside it.
    RunFrame(
        title = stringResource(if (read.isBoss) R.string.checkpoint_trickster else R.string.checkpoint_weekly),
        question = null,
        place = read.questions.indexOf(question),
        app = app,
        onClose = viewModel::close,
        mainAction = null,
        report = null,
        progress = { wide ->
            if (!empty) {
                RunHeader {
                    if (read.isBoss &&
                        !wide
                    ) {
                        ShieldBar(read, state, score, question)
                    } else {
                        DuelSegments(read, state, question)
                    }
                }
            }
        },
        actions = { DuelActions(state, score, question, viewModel, onReportSaveFailure = saveReport::open) },
        aside = if (empty) null else ({ DuelAside(read, score, trickster) }),
    ) { part, _, _ ->
        when {
            question != null -> {
                key(question.itemId) { QuestionCard(read, state, score, question, viewModel, part) }
            }

            !part.showsScreen -> {}

            empty -> {
                QuestionsRemoved(eyebrow(read.checkpoint))
            }

            else -> {
                DuelOver(state, score)
            }
        }
    }
}

@Composable
private fun QuestionCard(
    read: CheckpointRead,
    state: DuelState,
    score: DuelScore,
    question: Question,
    viewModel: CheckpointViewModel,
    part: StepPart,
) {
    val feedback = state.feedback?.takeIf { it.itemId == question.itemId }

    if (part.showsScreen) {
        question.set?.takeIf { it.listening != null }?.let { ListeningSet(it) }
        ItemSupport(question)
        if (question.format != QuestionFormat.TrueFalse) QuestionTitle(question.question, graded = feedback != null)
    }
    // A wrong pick never reveals the right one until the end.
    QuestionAnswer(
        question = question,
        words = read.words,
        allowBlank = false,
        check = feedback?.let { AnswerCheck(it.answer, correct = null, isCorrect = it.isCorrect) },
        draft = state.selected,
        enabled = feedback == null && !state.pending,
        onAnswer = viewModel::select,
        onSubmit = viewModel::confirm,
        part = part,
    )
    if (part.showsTurn) feedback?.let { Verdict(it.isCorrect, score.decision, state.reinforcementLessons) }
}

@Composable
private fun Verdict(
    isCorrect: Boolean,
    decision: DuelDecision?,
    lessons: Int,
) {
    FeedbackPanel(
        label = stringResource(R.string.questions_feedback_label),
        modifier =
            Modifier.semantics {
                liveRegion =
                    LiveRegionMode.Polite
            },
    ) {
        FeedbackVerdict(
            text = stringResource(if (isCorrect) R.string.questions_correct else R.string.questions_not_quite),
            tone = if (isCorrect) FeedbackTone.Right else FeedbackTone.Wrong,
        )
        when {
            decision != null -> Text(decisionLine(decision, lessons), style = MaterialTheme.typography.bodyMedium)
            !isCorrect -> Text(stringResource(R.string.checkpoint_why_later), style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun decisionLine(
    decision: DuelDecision,
    lessons: Int,
): String =
    when (decision) {
        DuelDecision.Won -> {
            stringResource(R.string.checkpoint_won_line)
        }

        DuelDecision.Lost -> {
            val retry =
                if (lessons == 0) {
                    stringResource(R.string.checkpoint_retry_tomorrow)
                } else {
                    pluralStringResource(R.plurals.checkpoint_retry_after_lessons, lessons, lessons)
                }
            joinSentences(stringResource(R.string.checkpoint_lost_line), retry)
        }
    }

@Composable
private fun DuelOver(
    state: DuelState,
    score: DuelScore,
) {
    if (score.decision == null && score.answered == 0) return
    Text(
        text = score.decision?.let { decisionLine(it, state.reinforcementLessons) } ?: stringResource(R.string.checkpoint_every_answered),
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        style = MaterialTheme.typography.bodyLarge,
    )
}

@Composable
private fun QuestionsRemoved(eyebrow: String?) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(
            painterResource(R.drawable.ic_playlist_remove),
            contentDescription = null,
            modifier = Modifier.size(24.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        eyebrow?.let { Eyebrow(it) }
        Text(
            stringResource(R.string.checkpoint_removed_title),
            modifier = Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleLarge,
        )
        Text(
            stringResource(R.string.checkpoint_removed_detail),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
    }
}

@Composable
private fun DuelActions(
    state: DuelState,
    score: DuelScore,
    question: Question?,
    viewModel: CheckpointViewModel,
    onReportSaveFailure: () -> Unit,
) {
    if (state.error !=
        null
    ) {
        SaveErrorText(state.saveFailures, onRetry = viewModel::retry.takeIf { !state.pending }, onReport = onReportSaveFailure)
    }
    TaskActions { width ->
        when {
            question == null || state.feedback != null -> {
                Button(
                    busy = state.pending,
                    onClick = viewModel::next,
                    modifier = width,
                ) {
                    Text(stringResource(if (score.done) R.string.checkpoint_see_result else R.string.checkpoint_next))
                }
            }

            else -> {
                val answer = state.selected ?: question.initialAnswer
                Button(
                    busy = state.pending,
                    onClick = { answer?.let(viewModel::confirm) },
                    modifier = width,
                    enabled = answer != null,
                ) { Text(stringResource(R.string.checkpoint_confirm)) }
            }
        }
    }
}

@Composable
private fun DuelSegments(
    read: CheckpointRead,
    state: DuelState,
    question: Question?,
) {
    val removed = state.verdicts.filterKeys { id -> read.questions.none { it.itemId == id } }.values
    val segments =
        removed.map { if (it) TaskSegment.Right else TaskSegment.Wrong } +
            read.questions.map { candidate ->
                state.verdicts[candidate.itemId]?.let { if (it) TaskSegment.Right else TaskSegment.Wrong }
                    ?: if (candidate.itemId == question?.itemId) TaskSegment.Current else TaskSegment.Ahead
            }
    val position = (segments.indexOf(TaskSegment.Current).takeIf { it >= 0 } ?: state.verdicts.size - 1) + 1
    val label = stringResource(R.string.practice_progress, position.coerceIn(1, segments.size), segments.size)

    TaskSegments(segments, contentDescription = label, done = state.verdicts.size)
}

/** On a phone the shield stands in for the question segments: each right answer breaks a plate. */
@Composable
private fun ShieldBar(
    read: CheckpointRead,
    state: DuelState,
    score: DuelScore,
    question: Question?,
) {
    val passMark = read.passMark
    val toGo = passMark - minOf(score.correct, passMark)
    val position = question?.let { score.answered - (if (state.feedback != null) 1 else 0) + 1 } ?: score.answered
    val progress = stringResource(R.string.practice_progress, position.coerceIn(1, score.questions), score.questions)
    Row(
        Modifier.semantics {
            contentDescription = progress
            progressBarRangeInfo = ProgressBarRangeInfo(score.answered.toFloat(), 0f..score.questions.toFloat())
        },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Trickster(Modifier.size(16.dp))
        ShieldPlates(score.correct, passMark, Modifier.weight(1f), plate = 4)
        Text(
            modifier = Modifier.clearAndSetSemantics {},
            text =
                when {
                    toGo == 0 -> stringResource(R.string.checkpoint_broken_all)
                    score.decision == DuelDecision.Lost -> stringResource(R.string.checkpoint_held)
                    else -> pluralStringResource(R.plurals.checkpoint_to_go, toGo, toGo)
                },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
        )
    }
}

@Composable
private fun ShieldPlates(
    broken: Int,
    plates: Int,
    modifier: Modifier = Modifier,
    plate: Int,
) {
    val cracked = minOf(broken, plates)
    val value = pluralStringResource(R.plurals.checkpoint_shield_value, plates, cracked, plates)
    val shield = stringResource(R.string.checkpoint_shield)
    Row(
        modifier.semantics {
            contentDescription = "$shield, $value"
            progressBarRangeInfo = ProgressBarRangeInfo(cracked.toFloat(), 0f..plates.toFloat())
        },
        horizontalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        repeat(plates) { index ->
            Box(
                Modifier
                    .weight(1f)
                    .height(plate.dp)
                    .clip(RoundedCornerShape(2.dp))
                    .background(
                        if (index <
                            cracked
                        ) {
                            MaterialTheme.colorScheme.tertiary
                        } else {
                            MaterialTheme.colorScheme.surfaceContainerHighest
                        },
                    ),
            )
        }
    }
}

@Composable
private fun DuelAside(
    read: CheckpointRead,
    score: DuelScore,
    trickster: TricksterActorState,
) {
    val note = stringResource(if (read.isBoss) R.string.checkpoint_no_hints_boss else R.string.checkpoint_no_hints_weekly)
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(eyebrow(read.checkpoint), modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        if (read.isBoss) {
            Text(
                pluralStringResource(R.plurals.checkpoint_right_to_win, read.passMark, read.passMark),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
    if (read.isBoss) {
        TricksterArt(Modifier.size(104.dp), cracks = shieldCracks(score.correct, read.passMark), state = trickster)
        Text(stringResource(R.string.checkpoint_shield), style = MaterialTheme.typography.titleSmall)
        ShieldPlates(score.correct, read.passMark, Modifier.fillMaxWidth(), plate = 8)
        val broken = minOf(score.correct, read.passMark)
        val toGo = read.passMark - broken
        val left = score.questions - score.answered
        val facts =
            listOfNotNull(
                pluralStringResource(R.plurals.checkpoint_broken, broken, broken),
                pluralStringResource(R.plurals.checkpoint_to_go, toGo, toGo).takeIf { score.decision == null && toGo > 0 },
                (
                    if (left ==
                        0
                    ) {
                        stringResource(R.string.checkpoint_no_questions_left)
                    } else {
                        pluralStringResource(R.plurals.checkpoint_questions_left, left, left)
                    }
                ).takeIf { score.decision == null },
            )
        Text(facts.factsLine(), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
    Text(note, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    if (score.decision != DuelDecision.Lost) Prize(read)
}

@Composable
private fun Prize(read: CheckpointRead) {
    val points =
        formatNumber(
            read.checkpoint.reward.brainPower
                .toDouble(),
            currentLocale(),
        )
    val phase = read.checkpoint.phase?.let { (it.index + 1).toString() }
    DetailRow(
        icon = R.drawable.ic_psychology,
        title = stringResource(if (read.isBoss) R.string.checkpoint_winning else R.string.checkpoint_finishing),
        trailing =
            pointsText(
                if (phase != null && read.checkpoint.reward.phaseComplete) {
                    stringResource(R.string.checkpoint_prize_phase, points, phase)
                } else {
                    stringResource(R.string.checkpoint_prize, points)
                },
                points,
            ),
    )
}

/** Only the points read as Brain Power: "+30 · phase 1 done" colors the "+30". */
@Composable
private fun pointsText(
    text: String,
    points: String,
): AnnotatedString {
    val brain = SpanStyle(color = MaterialTheme.zoonk.brainText)
    return buildAnnotatedString {
        append(text)
        text.indexOf(points).takeIf { it >= 0 }?.let { start ->
            addStyle(brain, if (start > 0 && text[start - 1] == '+') start - 1 else start, start + points.length)
        }
    }
}

@Composable
private fun DetailRow(
    @DrawableRes icon: Int,
    title: String,
    detail: String? = null,
    trailing: AnnotatedString? = null,
) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Icon(
            painterResource(icon),
            contentDescription = null,
            modifier = Modifier.size(20.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.bodyMedium)
            detail?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
        }
        // At most half the row, so a large font wraps the value instead of squeezing the title.
        trailing?.let {
            Box(Modifier.weight(1f), contentAlignment = Alignment.TopEnd) {
                Text(
                    it,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = layoutEnd(),
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
    }
}

private data class Outcome(
    val correct: Int,
    val total: Int,
    val passed: Boolean,
)

private fun Duel.outcome(): Outcome? =
    state.completion?.checkpoint?.let { Outcome(it.correct.toInt(), it.total.toInt(), it.passed) }
        ?: read.checkpoint.result?.let { Outcome(it.correct.toInt(), it.total.toInt(), it.passed) }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun DuelResult(
    duel: Duel,
    viewModel: CheckpointViewModel,
    app: AppContainer,
    buddy: MomentBuddy,
) {
    ResultScreen {
        val checkpoint = duel.read.checkpoint
        val outcome = duel.outcome()
        val won = outcome != null && (!duel.read.isBoss || outcome.passed)
        val rows = resultRows(duel, won)
        val answers =
            duel.state.completion
                ?.checkpoint
                ?.answers
                .orEmpty()
        var reviewing by rememberSaveable { mutableStateOf(false) }
        var span by remember { mutableStateOf<PageSpan?>(null) }

        BoxWithConstraints(Modifier.onPageSpan { span = it }) {
            // An open book splits the result into its own two pages, with no rail beside it.
            val folded = pageFold(maxWidth, span) != null

            TaskScaffold(
                onClose = viewModel::close,
                bottomBar = {
                    TaskActionBar {
                        TaskActions { width ->
                            if (answers.isNotEmpty() && !taskAsideBeside()) {
                                OutlinedButton(onClick = { reviewing = true }) { Text(stringResource(R.string.checkpoint_review)) }
                            }
                            Button(onClick = viewModel::close, modifier = width) { Text(stringResource(R.string.practice_continue)) }
                        }
                    }
                },
                // As main's, the challenge's name titles the details beside the result, not the bar over it.
                aside =
                    outcome?.takeIf { !rows.isEmpty && !folded }?.let {
                        TaskAside(
                            title = eyebrow(checkpoint),
                        ) { ResultDetails(duel, rows, won) }
                    },
            ) { padding ->
                val wide = taskAsideBeside()
                ResultPages(
                    modifier = Modifier.padding(padding),
                    withMoment = duel.state.completion != null,
                    columnModifier = Modifier.taskColumn(),
                    done = {
                        if (outcome == null) {
                            QuestionsRemoved(eyebrow = null)
                        } else {
                            // A result opened again shows how it ended, still: the moment played when it was won or lost.
                            if (duel.read.isBoss) {
                                CelebrationScope(
                                    play = duel.state.completion != null,
                                ) {
                                    TricksterArt(
                                        Modifier.size(104.dp),
                                        beaten = won,
                                        won = !won,
                                        reacts = true,
                                        cracks = shieldCracks(outcome.correct, duel.read.passMark),
                                    )
                                }
                            }
                            Text(
                                text =
                                    stringResource(
                                        when {
                                            !duel.read.isBoss -> R.string.checkpoint_weekly_done
                                            won -> R.string.checkpoint_beat
                                            else -> R.string.checkpoint_not_this_time
                                        },
                                    ),
                                modifier = Modifier.semantics { heading() },
                                style = MaterialTheme.typography.headlineSmall,
                            )
                            val passMark =
                                duel.state.completion
                                    ?.checkpoint
                                    ?.passMark
                                    ?.toInt()
                            MomentReadouts(
                                brainPower = earnedBrainPower(duel, won),
                                score = MomentScore(outcome.total, outcome.correct),
                                facts =
                                    listOfNotNull(
                                        passMark?.takeIf { !won }?.let {
                                            pluralStringResource(R.plurals.checkpoint_needed_to_win, it, it)
                                        },
                                    ),
                            )
                            duel.state.completion?.let { DayMoment(it, buddy.look, buddy.name) }
                        }
                    },
                    next = {
                        if (outcome != null && !wide && !rows.isEmpty) ResultDetails(duel, rows, won)
                        if (outcome != null && wide && answers.isNotEmpty()) Review(duel, answers, app)
                    },
                )
            }
        }

        if (reviewing) {
            ModalBottomSheet(onDismissRequest = { reviewing = false }) {
                Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 32.dp)) {
                    Review(duel, answers, app, titleStyle = MaterialTheme.typography.titleLarge)
                }
            }
        }
    }
}

@Composable
private fun ResultDetails(
    duel: Duel,
    rows: ResultRows,
    won: Boolean,
) {
    if (won) WonDetails(rows, duel.read.checkpoint.phase) else NotWonDetails(rows, duel.state.reinforcementLessons)
}

@Composable
private fun phaseLabel(phase: CheckpointPhase): String =
    phase.name.ifEmpty { stringResource(R.string.checkpoint_phase_name, phase.index + 1) }

@Composable
private fun Section(
    title: String,
    titleStyle: TextStyle? = null,
    content: @Composable () -> Unit,
) {
    Column(Modifier.fillMaxWidth()) {
        if (titleStyle == null) {
            SectionHeader(title)
        } else {
            Text(title, modifier = Modifier.semantics { heading() }, style = titleStyle)
        }
        content()
    }
}

@Composable
private fun WonDetails(
    rows: ResultRows,
    phase: CheckpointPhase?,
) {
    if (rows.phaseComplete || rows.badge) {
        Section(stringResource(R.string.checkpoint_rewards)) {
            if (rows.phaseComplete) {
                DetailRow(
                    R.drawable.ic_flag,
                    phase?.let { stringResource(R.string.checkpoint_phase_complete, (it.index + 1).toString()) }
                        ?: stringResource(R.string.checkpoint_phase_complete_plain),
                )
            }
            if (rows.badge) DetailRow(R.drawable.ic_search_check, stringResource(R.string.checkpoint_badge))
        }
    }
    rows.nextPhase?.let { next ->
        Section(stringResource(R.string.checkpoint_next_phase)) { DetailRow(R.drawable.ic_arrow_forward, phaseLabel(next)) }
    }
}

@Composable
private fun NotWonDetails(
    rows: ResultRows,
    lessons: Int,
) {
    Section(stringResource(R.string.checkpoint_whats_next)) {
        when (rows.retry) {
            Checkpoint.Retry.UNKNOWN_DEFAULT_OPEN_API -> {}

            Checkpoint.Retry.PASSED -> {
                DetailRow(
                    R.drawable.ic_check,
                    stringResource(R.string.checkpoint_passed_later),
                    stringResource(R.string.checkpoint_phase_done),
                )
            }

            Checkpoint.Retry.TOMORROW, Checkpoint.Retry.OPEN -> {
                DetailRow(
                    R.drawable.ic_replay,
                    stringResource(
                        if (rows.retry ==
                            Checkpoint.Retry.TOMORROW
                        ) {
                            R.string.checkpoint_new_try_tomorrow
                        } else {
                            R.string.checkpoint_new_try_next
                        },
                    ),
                    if (lessons == 0) {
                        stringResource(R.string.checkpoint_nothing_lost)
                    } else {
                        pluralStringResource(R.plurals.checkpoint_after_lessons, lessons, lessons)
                    },
                )
            }

            null -> {}
        }
        rows.nextPhase?.let { DetailRow(R.drawable.ic_arrow_forward, stringResource(R.string.checkpoint_next_phase_open, phaseLabel(it))) }
    }
}

/** Why each answer was right or wrong, the traps included, now that the duel is over. */
@Composable
private fun Review(
    duel: Duel,
    answers: List<StudyBlockCompletionCheckpointAnswersInner>,
    app: AppContainer,
    titleStyle: TextStyle? = null,
) {
    Section(stringResource(R.string.checkpoint_answers), titleStyle) {
        answers.forEachIndexed { index, answer ->
            val question = duel.read.questions.firstOrNull { it.itemId == answer.itemId.toString() } ?: return@forEachIndexed
            if (index > 0) HorizontalDivider()
            ReviewItem(duel, question, answer, app)
        }
    }
}

@Composable
private fun ReviewItem(
    duel: Duel,
    question: Question,
    answer: StudyBlockCompletionCheckpointAnswersInner,
    app: AppContainer,
) {
    val correct = answer.correctAnswer.toAnswer()
    val given = duel.state.given[question.itemId]
    Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(
                painterResource(if (answer.isCorrect) R.drawable.ic_check else R.drawable.ic_close),
                contentDescription = stringResource(if (answer.isCorrect) R.string.questions_correct else R.string.questions_not_quite),
                modifier = Modifier.size(20.dp),
                tint = if (answer.isCorrect) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.error,
            )
            ItemText(
                question.question,
                Modifier.weight(1f),
                style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium),
            )
            val line =
                with(LocalDensity.current) {
                    MaterialTheme.typography.bodyLarge.lineHeight
                        .toDp()
                }
            Box(Modifier.onQuestionLine(line)) {
                ReportProblemMenu(app, FeedbackTarget("checkpoint-review", FeedbackSubmissionContext.ContentKind.ITEM, answer.itemId))
            }
        }
        Column(Modifier.padding(start = 32.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (question.format == QuestionFormat.MultipleChoice || question.format == QuestionFormat.TrueFalse) {
                ReviewedOptions(
                    labels = reviewLabels(question, duel.read.words),
                    right = correct?.asChoice().picks,
                    // An answer given before the screen opened again isn't known: a miss then shows only the right option.
                    picked = (given ?: correct?.takeIf { answer.isCorrect })?.asChoice().picks,
                )
            } else {
                AnswerLine(
                    R.string.questions_right_answer,
                    correct,
                    question,
                    duel.read.words,
                    MaterialTheme.typography.bodyMedium,
                    mutedLabel = true,
                )
            }
            answer.explanation?.let { ItemText(it, style = MaterialTheme.typography.bodyMedium) }
            if (!answer.isCorrect) WorkedSteps(answer.workedSteps)
        }
    }
}

/**
 * Centers the 48 dp menu button on the question's first [line], taking only that line's height so the answer keeps its
 * gap, and ends its dots, not its touch area, on the column's edge.
 */
private fun Modifier.onQuestionLine(line: Dp): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        val height = line.roundToPx()
        val inset = ICON_BUTTON_INSET.roundToPx()
        layout(placeable.width - inset, height) { placeable.placeRelative(0, (height - placeable.height) / 2) }
    }

private val ICON_BUTTON_INSET = 12.dp

/** A statement's verdict reviews as main's two answer rows, without the statement's card under its own title. */
@Composable
private fun reviewLabels(
    question: Question,
    words: TrueFalseWords,
): List<String> =
    if (question.format == QuestionFormat.TrueFalse) {
        listOf(trueFalseLabel(true, words), trueFalseLabel(false, words))
    } else {
        question.options.orEmpty()
    }

/**
 * Main's reviewed options: the right ones and the learner's picks, each keyed by its ✓ or ✗. They're shown after the
 * fact, so nothing is pressed or picked here, and a screen reader hears which was the learner's.
 */
@Composable
private fun ReviewedOptions(
    labels: List<String>,
    right: List<Int>,
    picked: List<Int>,
) {
    val yours = stringResource(R.string.answer_tag_your_answer)

    AnswerOptionGroup {
        labels.forEachIndexed { index, label ->
            val isRight = index in right
            val isPicked = index in picked
            if (!isRight && !isPicked) return@forEachIndexed

            AnswerOption(
                marker = index + 1,
                picked = isPicked,
                result = if (isRight) AnswerResult.Right else AnswerResult.Wrong,
                onClick = {},
                modifier = if (isPicked) Modifier.semantics { stateDescription = yours } else Modifier,
                role = null,
                glyph = painterResource(if (isRight) R.drawable.ic_check else R.drawable.ic_close),
            ) { ItemLine(label) }
        }
    }
}

private fun Answer.asChoice(): Answer = if (this is Answer.TrueFalse) Answer.Choice(if (isTrue) 0 else 1) else this

private fun StudyQuestionAnswer.toAnswer(): Answer? = runCatching { recode<StudyQuestionAnswer, Answer>() }.getOrNull()
