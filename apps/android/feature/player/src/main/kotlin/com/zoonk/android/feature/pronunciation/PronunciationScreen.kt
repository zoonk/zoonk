package com.zoonk.android.feature.pronunciation

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.ListenButton
import com.zoonk.android.feature.audio.MicrophoneOffNote
import com.zoonk.android.feature.audio.RecordButton
import com.zoonk.android.feature.audio.SpeakCue
import com.zoonk.android.feature.audio.SpeechFailedNote
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpeechStatusIcon
import com.zoonk.android.feature.audio.SpokenAudio
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.buttonIconSize
import com.zoonk.android.feature.audio.recordNote
import com.zoonk.android.feature.audio.rememberRecordTap
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.audio.speechActionLabel
import com.zoonk.android.feature.audio.withoutFailure
import com.zoonk.android.feature.ceremonies.MomentCeremony
import com.zoonk.android.feature.ceremonies.SessionCeremony
import com.zoonk.android.feature.ceremonies.momentBuddy
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.verdict
import com.zoonk.android.feature.session.DayMoment
import com.zoonk.android.feature.session.ReachedFacts
import com.zoonk.android.feature.session.missionMomentFacts
import com.zoonk.android.feature.story.Earned
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.feature.story.earnedBeats
import com.zoonk.android.feature.story.storyMissions
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AnswerDiffKind
import com.zoonk.android.ui.components.AnswerDiffPart
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MomentReadouts
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StepsTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.VerdictAnswer
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationRoundResult

/** `/pronunciation` (main's `PronunciationReviewScreen`): the active goal's words due to say again, or [AppRoute.Pronunciation.goalId]'s. */
@Composable
fun PronunciationScreen(
    route: AppRoute.Pronunciation,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val saveReport = rememberSaveFailureReport(app, "pronunciation")
    val summary by app.learnerSummary.summary.collectShown()
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val owner = (session as? SessionState.SignedIn)?.session?.localId
    val goalId = route.goalId ?: (summary as? LoadState.Loaded)?.value?.activeGoalId?.toString()

    if (owner == null || goalId == null) {
        TaskScaffold(onClose = navigator::closeTask, title = { Text(stringResource(R.string.pronunciation_title)) }) { padding ->
            PageLoading(Modifier.padding(padding))
        }
        return
    }

    key(owner, goalId) {
        PronunciationTask(
            goalId,
            owner,
            app.pronunciation,
            app.speech,
            navigator,
            buddy = summary.value?.buddy,
            onReportSaveFailure = saveReport::open,
        )
    }
}

/**
 * Reads the words due now, once: a cached list can be from before the last round's answers, so the
 * round starts only from a read that succeeded, and what grading changes after that is the next round's.
 */
@Composable
internal fun PronunciationTask(
    goalId: String,
    owner: String,
    store: PronunciationStore,
    speech: SpeechPlayer,
    navigator: AppNavigator,
    buddy: LearnerSummaryBuddy?,
    onReportSaveFailure: () -> Unit = {},
) {
    val context = LocalContext.current
    val model = viewModel(key = "pronunciation:$owner:$goalId") { PronunciationViewModel(context) }
    val round = model.round

    if (round != null) {
        PronunciationRoundScreen(round, model, speech, navigator, buddy, onReportSaveFailure)
        return
    }

    val resource = remember(goalId) { store.reviews(goalId) }
    val load by resource.collectShown()
    var attempt by remember(resource) { mutableIntStateOf(0) }
    var fresh by remember(resource) { mutableStateOf<Boolean?>(null) }
    LaunchedEffect(resource, attempt) {
        fresh = null
        // A failed read keeps the cached list without a new revision.
        val before = resource.revision
        resource.refresh()
        fresh = resource.revision != before
    }

    if (fresh == true) {
        when (val state = load) {
            is LoadState.Loaded -> LaunchedEffect(state.value) { model.start(goalId, state.value, store) }
            LoadState.Empty -> LaunchedEffect(Unit) { model.start(goalId, null, store) }
            is LoadState.Failed -> if (state.error == ApiError.NotFound) LaunchedEffect(Unit) { model.start(goalId, null, store) }
            LoadState.Idle, LoadState.Loading -> Unit
        }
    }

    TaskScaffold(onClose = navigator::closeTask, title = { Text(stringResource(R.string.pronunciation_title)) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
            if (fresh == false) LoadFailedMessage(onRetry = { attempt++ }) else PageLoading()
        }
    }
}

@Composable
internal fun PronunciationRoundScreen(
    round: PronunciationRound,
    model: PronunciationViewModel,
    speech: SpeechPlayer,
    navigator: AppNavigator,
    buddy: LearnerSummaryBuddy?,
    onReportSaveFailure: () -> Unit = {},
) {
    VisitOf(round.visit)
    when (val step = round.step) {
        is RoundStep.Result -> {
            RoundStory(round, step.result, navigator)
        }

        is RoundStep.Word -> {
            WordStep(round, step, model, speech, navigator, onReportSaveFailure)
        }
    }
}

@Composable
private fun WordStep(
    round: PronunciationRound,
    step: RoundStep.Word,
    model: PronunciationViewModel,
    speech: SpeechPlayer,
    navigator: AppNavigator,
    onReportSaveFailure: () -> Unit,
) {
    val word = round.words[step.index]
    // Each word has its own sounds, so leaving it stops them.
    val normal = key(word.id) { rememberSpokenAudio(speech, round.language) }
    val slow = key(word.id) { rememberSpokenAudio(speech, round.language) }
    val status by model.recorder.state.collectAsStateWithLifecycle()
    val micUnavailable = model.microphoneOff || status == VoiceRecorder.Status.Unavailable
    val listens = status != VoiceRecorder.Status.Acquiring && status !is VoiceRecorder.Status.Recording
    val tapRecord =
        rememberRecordTap(
            recorder = model.recorder,
            onAllowed = { model.microphoneOff = false },
            onRefused = model::refused,
            record = {
                normal.cancel()
                slow.cancel()
                model.record()
            },
        )
    val haptics = LocalHapticFeedback.current
    val segments = remember(word.id) { word.spoken() }
    // The verdict rises when a take earns it, and is still when the screen comes back to it.
    val arrives = remember(word.id, step.grade == null) { step.grade == null }
    val note =
        when {
            step.grade != null -> {
                null
            }

            model.microphoneOff -> {
                ({ MicrophoneOffNote(stringResource(R.string.pronunciation_microphone_off)) })
            }

            else -> {
                recordNote(
                    status,
                    checking = round.pending,
                    issue = round.issue,
                    navigator = navigator,
                    unavailable = stringResource(R.string.pronunciation_microphone_unavailable),
                )
            }
        }

    LaunchedEffect(step.grade) {
        val grade = step.grade ?: return@LaunchedEffect
        haptics.performHapticFeedback(if (grade.isCorrect) HapticFeedbackType.Confirm else HapticFeedbackType.Reject)
    }

    SpreadScreen {
        TaskScaffold(
            onClose = navigator::closeTask,
            modifier =
                Modifier.taskKeys(onEnter = { if (step.grade != null && !round.pending) model.next() }, onEscape = navigator::closeTask),
            title = { Text(stringResource(R.string.pronunciation_title)) },
            actions = {
                if (step.grade == null && !micUnavailable) {
                    WordMenu(enabled = !round.pending && status == VoiceRecorder.Status.Idle, onSkip = model::next)
                }
            },
            bottomBar = {
                TaskActionBar {
                    if (round.finishFailures > 0 && !round.pending) {
                        SaveErrorText(
                            failures = round.finishFailures,
                            firstFailureMessage = stringResource(R.string.pronunciation_save_failed),
                            onRetry = model::finish,
                            retryLabel = stringResource(R.string.pronunciation_save_retry),
                            onReport = onReportSaveFailure,
                        )
                    }
                    WordActions(round, step, model, status, tapRecord) {
                        if (listens) WordReplayButton(normal, segments, slow)
                    }
                }
            },
            note = note,
            barBand = step.grade?.let { grade -> { GradeVerdict(grade, word.word) } },
            barTone = step.grade?.let { if (it.isCorrect) FeedbackTone.Right else FeedbackTone.Wrong },
            barArrives = arrives,
        ) { padding ->
            WordPages(
                Modifier.fillMaxSize().padding(padding),
                meter = { RoundMeter(round) },
                word = { key(word.id) { WordCard(word, round.language, normal, slow, navigator, listens = listens) } },
            ) {
                if (step.grade == null && !micUnavailable) SpeakCue(model.recorder, checking = round.pending)
            }
        }
    }
}

/**
 * A word as a spread, as a practice question: the [meter] and the [word] on the page before the split, the learner's
 * [turn] on the page after it, above the docked actions, cueing the take; the bar says how it sounded. The turn's page is
 * the one column's place.
 */
@Composable
private fun WordPages(
    modifier: Modifier,
    meter: @Composable () -> Unit,
    word: @Composable () -> Unit,
    turn: @Composable ColumnScope.() -> Unit,
) {
    // The one column and the word's page share their scroll, so the reading place keeps as the book opens or closes.
    val scroll = rememberScrollState()
    val turnScroll = rememberScrollState()
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(modifier.onPageSpan { span = it }) {
        val fold = spreadFold(maxWidth, span)

        Column(Modifier.fillMaxSize()) {
            Box(
                (if (fold == null) Modifier.fillMaxWidth() else Modifier.width(fold.start))
                    .wrapContentWidth(if (fold == null) Alignment.CenterHorizontally else Alignment.End)
                    .taskColumn()
                    .padding(top = 8.dp, bottom = 16.dp),
            ) { meter() }
            Box(Modifier.weight(1f).fillMaxWidth()) {
                val turnPage = if (fold == null) Modifier else Modifier.padding(start = fold.end).semantics { isTraversalGroup = true }
                WordPage(
                    Modifier.fillMaxSize().then(turnPage),
                    if (fold == null) scroll else turnScroll,
                    if (fold == null) Alignment.CenterHorizontally else Alignment.Start,
                ) {
                    if (fold == null) word()
                    turn()
                }
                if (fold != null) {
                    WordPage(
                        Modifier.width(fold.start).fillMaxHeight().semantics { isTraversalGroup = true },
                        scroll,
                        Alignment.End,
                    ) {
                        word()
                    }
                }
            }
        }
    }
}

@Composable
private fun WordPage(
    modifier: Modifier,
    scroll: ScrollState,
    align: Alignment.Horizontal,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier
            .verticalScroll(scroll)
            .padding(bottom = 16.dp)
            .wrapContentWidth(align)
            .taskColumn(),
        verticalArrangement = Arrangement.spacedBy(20.dp),
        content = content,
    )
}

@Composable
private fun RoundMeter(round: PronunciationRound) {
    val locale = currentLocale()
    val total = round.words.size
    val label =
        stringResource(
            R.string.pronunciation_position,
            formatNumber((round.index + 1).toDouble(), locale),
            formatNumber(total.toDouble(), locale),
        )

    Column(
        Modifier.semantics(mergeDescendants = true) {
            contentDescription = label
            progressBarRangeInfo = ProgressBarRangeInfo(round.outcomes.size.toFloat(), 0f..total.toFloat())
        },
    ) {
        TaskSegments(round.segments)
    }
}

@Composable
private fun WordCard(
    word: ReviewWord,
    language: String,
    normal: SpokenAudio,
    slow: SpokenAudio,
    navigator: AppNavigator,
    listens: Boolean,
) {
    val segments = word.spoken()
    // One sound plays at a time, so at most one of them failed.
    val failed =
        when {
            normal.state is SpeechState.Failed -> normal to 1f
            slow.state is SpeechState.Failed -> slow to SpeechPlayer.SLOW_RATE
            else -> null
        }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                word.word,
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.displaySmall.copy(localeList = LocaleList(language)),
                fontWeight = FontWeight.SemiBold,
            )
            word.romanization?.let {
                Text(
                    it,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyLarge,
                )
            }
            word.respelling?.let { SayItLike(it) }
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ListenButton(
                normal,
                segments,
                stringResource(R.string.pronunciation_listen),
                state = normal.state.withoutFailure(),
                enabled = listens,
            )
            ListenButton(
                slow,
                segments,
                stringResource(R.string.pronunciation_listen_slowly),
                state = slow.state.withoutFailure(),
                rate = SpeechPlayer.SLOW_RATE,
                icon = R.drawable.ic_slow_motion_video,
                enabled = listens,
            )
        }

        failed?.takeIf { listens }?.let { (audio, rate) ->
            SpeechFailedNote(
                language = language,
                limit = (audio.state as? SpeechState.Failed)?.limit,
                onRetry = { audio.speak(segments, rate) },
                navigator = navigator,
            )
        }

        word.tip?.let {
            ItemLine(it, style = MaterialTheme.typography.bodySmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
        }
    }
}

@Composable
private fun SayItLike(respelling: String) {
    val sentence = stringResource(R.string.pronunciation_say_it_like, respelling)
    val start = sentence.indexOf(respelling)
    Text(
        buildAnnotatedString {
            append(sentence.substring(0, start.coerceAtLeast(0)))
            withStyle(
                SpanStyle(color = MaterialTheme.colorScheme.onSurface, fontFamily = GeistMono, fontWeight = FontWeight.Medium),
            ) {
                append(if (start >= 0) respelling else "")
            }
            append(if (start >= 0) sentence.substring(start + respelling.length) else sentence)
        },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** Main's `GradeVerdict`: a take's verdict in the bar, as a lesson's is; on a miss its one line is what we heard, struck, beside the word. */
@Composable
private fun GradeVerdict(
    grade: PronunciationAnswerGrade,
    word: String,
) {
    val verdict = verdict(grade.isCorrect)
    VerdictBar(verdict.tone) {
        VerdictHeader(verdict.label)
        grade.transcript.takeIf { !grade.isCorrect && it.isNotBlank() }?.let { heard ->
            VerdictAnswer(
                listOf(
                    AnswerDiffPart(AnswerDiffKind.Wrong, heard),
                    AnswerDiffPart(AnswerDiffKind.Same, " "),
                    AnswerDiffPart(AnswerDiffKind.Right, word),
                ),
                spoken = stringResource(R.string.pronunciation_heard, heard),
            )
        }
    }
}

/** Main's `WordReplayButton`: the word again from the bar's start, where the thumb is, while the take's verdict shows or before it. */
@Composable
private fun WordReplayButton(
    normal: SpokenAudio,
    segments: List<SpokenText>,
    slow: SpokenAudio,
) {
    val state = normal.state.withoutFailure()
    val label = speechActionLabel(state, stringResource(R.string.pronunciation_hear_again))
    OutlinedIconButton(
        onClick = {
            slow.cancel()
            if (normal.isBusy) normal.cancel() else normal.speak(segments)
        },
        modifier = Modifier.semantics { contentDescription = label },
    ) {
        SpeechStatusIcon(state) {
            Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
        }
    }
}

private fun ReviewWord.spoken() = listOf(SpokenText(word, recording = audioUrl, personal = false))

@Composable
private fun WordMenu(
    enabled: Boolean,
    onSkip: () -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.pronunciation_options))
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            DropdownMenuItem(
                text = { Text(stringResource(R.string.pronunciation_skip)) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_skip_next), contentDescription = null) },
                enabled = enabled,
                onClick = {
                    open = false
                    onSkip()
                },
            )
        }
    }
}

@Composable
private fun WordActions(
    round: PronunciationRound,
    step: RoundStep.Word,
    model: PronunciationViewModel,
    status: VoiceRecorder.Status,
    tapRecord: () -> Unit,
    replay: @Composable () -> Unit,
) {
    val grade = step.grade
    when {
        grade != null -> {
            TaskActions { width ->
                replay()
                if (!grade.isCorrect) {
                    OutlinedButton(
                        onClick = round::tryAgain,
                        enabled = !round.pending,
                        contentPadding = ButtonDefaults.ButtonWithIconContentPadding,
                    ) {
                        Icon(painterResource(R.drawable.ic_replay), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
                        Spacer(Modifier.size(ButtonDefaults.IconSpacing))
                        Text(stringResource(R.string.pronunciation_try_again))
                    }
                }
                Button(
                    busy = round.pending,
                    onClick = model::next,
                    modifier = width,
                ) {
                    Text(
                        stringResource(
                            if (round.index + 1 ==
                                round.words.size
                            ) {
                                R.string.pronunciation_see_how
                            } else {
                                R.string.pronunciation_continue
                            },
                        ),
                    )
                }
            }
        }

        model.microphoneOff || status == VoiceRecorder.Status.Unavailable -> {
            TaskActions { width ->
                Button(
                    busy = round.pending,
                    onClick = model::next,
                    modifier = width,
                ) {
                    Text(stringResource(R.string.pronunciation_skip))
                }
            }
        }

        else -> {
            TaskActions { width ->
                replay()
                RecordButton(
                    status = status,
                    onStart = tapRecord,
                    onStop = model.recorder::stop,
                    modifier = width,
                    busy = round.pending,
                )
            }
        }
    }
}

@Composable
private fun RoundStory(
    round: PronunciationRound,
    result: PronunciationRoundResult?,
    navigator: AppNavigator,
) {
    val earned =
        remember(result) {
            result
                ?.let {
                    earnedBeats(
                        Earned(
                            id = "pronunciation",
                            ceremony = it.ceremony,
                            certificates = it.certificates,
                            level = it.reached.level,
                            energy = it.reached.energy,
                            missions = it.missionMoment?.storyMissions("pronunciation"),
                        ),
                    )
                }.orEmpty()
        }
    Story(
        beats = earned,
        live = true,
        onClose = navigator::closeTask,
        navigate = navigator::open,
        onDone = navigator::closeTask,
        lastActions = { main ->
            Button(onClick = navigator::closeTask, modifier = main) { Text(stringResource(R.string.pronunciation_done)) }
        },
        opening = { page -> RoundEnd(round, result, page, navigator::closeTask) },
    )
}

@Composable
private fun RoundEnd(
    round: PronunciationRound,
    result: PronunciationRoundResult?,
    page: StoryOpening,
    onDone: () -> Unit,
) {
    val main = { page.next?.invoke(1) ?: onDone() }
    ResultScreen {
        val noWords = round.words.isEmpty()
        val title = if (result == null) R.string.pronunciation_nothing_said else R.string.pronunciation_practice_done

        TaskScaffold(
            onClose = onDone,
            modifier = Modifier.taskKeys(onEnter = main, onEscape = onDone),
            title = { StepsTitle(stringResource(R.string.pronunciation_title), page.after + 1, 0) },
            bottomBar = {
                TaskActionBar {
                    TaskActions { width ->
                        Button(onClick = main, modifier = width) {
                            Text(stringResource(if (page.next != null) R.string.steps_continue else R.string.pronunciation_done))
                        }
                    }
                }
            },
        ) { padding ->
            ResultPages(
                modifier = Modifier.padding(padding),
                withMoment = false,
                columnModifier = Modifier.taskColumn(),
                done = {
                    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(20.dp)) {
                        if (noWords) {
                            Text(
                                stringResource(R.string.pronunciation_no_words),
                                Modifier.semantics { heading() },
                                style = MaterialTheme.typography.headlineSmall,
                            )
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    stringResource(title),
                                    Modifier.semantics { heading() },
                                    style = MaterialTheme.typography.headlineSmall,
                                )
                            }
                            result?.let {
                                MomentReadouts(it.brainPower, score = MomentScore(it.total.toInt(), it.correct.toInt(), spoken = true))
                            }
                        }
                    }
                },
                next = {},
            )
        }
    }
}

/** Enter presses the screen's main action and Escape leaves, as in the lesson player. */
@Composable
private fun Modifier.taskKeys(
    onEnter: () -> Unit,
    onEscape: () -> Unit,
): Modifier {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    return focusRequester(focus).focusable().onKeyEvent { event ->
        if (event.type != KeyEventType.KeyDown) return@onKeyEvent false
        when (event.key) {
            Key.Enter, Key.NumPadEnter -> {
                onEnter()
                true
            }

            Key.Escape -> {
                onEscape()
                true
            }

            else -> {
                false
            }
        }
    }
}
