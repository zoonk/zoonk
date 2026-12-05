package com.zoonk.android.feature.pronunciation

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalContext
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
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextAlign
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
import com.zoonk.android.feature.audio.DisputedVerdict
import com.zoonk.android.feature.audio.HeardStatus
import com.zoonk.android.feature.audio.ListenButton
import com.zoonk.android.feature.audio.MicrophoneOffNote
import com.zoonk.android.feature.audio.RecordButton
import com.zoonk.android.feature.audio.SaidItRight
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.audio.SoundsLike
import com.zoonk.android.feature.audio.SpeakCue
import com.zoonk.android.feature.audio.SpeechFailedNote
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpeechStatusIcon
import com.zoonk.android.feature.audio.SpokenAudio
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.TakeDispute
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.buttonIconSize
import com.zoonk.android.feature.audio.disputeNote
import com.zoonk.android.feature.audio.disputeVerdictFocus
import com.zoonk.android.feature.audio.heardWordLabel
import com.zoonk.android.feature.audio.heardWordStyle
import com.zoonk.android.feature.audio.recordNote
import com.zoonk.android.feature.audio.rememberAnswerSounds
import com.zoonk.android.feature.audio.rememberDisputeFocus
import com.zoonk.android.feature.audio.rememberRecordTap
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.audio.speechActionLabel
import com.zoonk.android.feature.audio.withoutFailure
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.verdict
import com.zoonk.android.feature.story.Earned
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.feature.story.earnedBeats
import com.zoonk.android.feature.story.storyMissions
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AnswerDiffKind
import com.zoonk.android.ui.components.AnswerDiffPart
import com.zoonk.android.ui.components.Button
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
import com.zoonk.android.ui.components.VerdictAnswer
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.components.wrappingTaskAction
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.drawWordBox
import com.zoonk.android.ui.richtext.drawWordLine
import com.zoonk.android.ui.richtext.withWordBoxRoom
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationGradedPiece
import com.zoonk.api.models.PronunciationRoundResult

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
            takes = app.spokenTakes,
        )
    }
}

/**
 * Reads the sentences due now, once: a cached list can be from before the last round's answers, so the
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
    takes: SpokenTakes? = null,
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
            is LoadState.Loaded -> LaunchedEffect(state.value) { model.start(goalId, state.value, store, takes) }
            LoadState.Empty -> LaunchedEffect(Unit) { model.start(goalId, null, store, takes) }
            is LoadState.Failed -> if (state.error == ApiError.NotFound) LaunchedEffect(Unit) { model.start(goalId, null, store, takes) }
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
    ActOn(round.ended) { navigator.closeTask() }
    when (val step = round.step) {
        is RoundStep.Result -> {
            RoundStory(round, step.result, navigator)
        }

        is RoundStep.Sentence -> {
            SentenceStep(round, step, model, speech, navigator, onReportSaveFailure)
        }
    }
}

@Composable
private fun SentenceStep(
    round: PronunciationRound,
    step: RoundStep.Sentence,
    model: PronunciationViewModel,
    speech: SpeechPlayer,
    navigator: AppNavigator,
    onReportSaveFailure: () -> Unit,
) {
    val sentence = round.sentences[step.index]
    // Each sentence has its own sounds, so leaving it stops them.
    val normal = key(sentence.id) { rememberSpokenAudio(speech, round.language) }
    val slow = key(sentence.id) { rememberSpokenAudio(speech, round.language) }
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
    val segments = remember(sentence.id) { sentence.spoken() }
    // The verdict rises when a take earns it, and is still when the screen comes back to it.
    val arrives = remember(sentence.id, step.grade == null) { step.grade == null }
    val note =
        when {
            step.grade != null -> {
                disputeNote(round.dispute)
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
                    noSpeech = stringResource(R.string.pronunciation_no_speech),
                )
            }
        }

    rememberAnswerSounds(step.grade?.isCorrect, sentence.id to round.attempt)

    SpreadScreen {
        TaskScaffold(
            onClose = navigator::closeTask,
            modifier =
                Modifier.taskKeys(onEnter = { if (step.grade != null && !round.pending) model.next() }, onEscape = navigator::closeTask),
            title = { Text(stringResource(R.string.pronunciation_title)) },
            actions = {
                if (step.grade == null && !micUnavailable) {
                    SentenceMenu(enabled = !round.pending && status == VoiceRecorder.Status.Idle, onSkip = model::next)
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
                    SentenceActions(round, step, model, status, tapRecord) {
                        if (listens) SentenceReplayButton(normal, segments, slow)
                    }
                }
            },
            note = note,
            barBand =
                step.grade?.let { grade ->
                    {
                        GradeVerdict(
                            grade,
                            sentence.word,
                            disputed = step.disputed,
                            dispute = round.dispute,
                            onDispute = model::disputeTake,
                            onSendRecording = model::sendTakeRecording,
                        )
                    }
                },
            barTone =
                step.grade?.let {
                    when {
                        step.disputed -> FeedbackTone.Neutral
                        it.isCorrect -> FeedbackTone.Right
                        else -> FeedbackTone.Wrong
                    }
                },
            barArrives = arrives,
        ) { padding ->
            SentencePages(
                Modifier.fillMaxSize().padding(padding),
                meter = { RoundMeter(round) },
                sentence = {
                    key(sentence.id) {
                        SentenceCard(
                            sentence,
                            step.grade?.takeUnless { step.disputed },
                            round.language,
                            normal,
                            slow,
                            segments,
                            navigator,
                            listens = listens,
                        )
                    }
                },
            ) {
                if (step.grade == null && !micUnavailable) {
                    SpeakCue(
                        model.recorder,
                        checking = round.pending,
                        prompt = stringResource(R.string.pronunciation_say_the_sentence).takeIf { round.issue == null },
                    )
                }
            }
        }
    }
}

/**
 * A sentence as a spread, as a practice question: the [meter] and the [sentence] on the page before the split, the
 * learner's [turn] on the page after it, above the docked actions, cueing the take; the bar says how it sounded. The turn's
 * page is the one column's place.
 */
@Composable
private fun SentencePages(
    modifier: Modifier,
    meter: @Composable () -> Unit,
    sentence: @Composable () -> Unit,
    turn: @Composable ColumnScope.() -> Unit,
) {
    // The one column and the sentence's page share their scroll, so the reading place keeps as the book opens or closes.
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
                SentencePage(
                    Modifier.fillMaxSize().then(turnPage),
                    if (fold == null) scroll else turnScroll,
                    if (fold == null) Alignment.CenterHorizontally else Alignment.Start,
                ) {
                    if (fold == null) sentence()
                    turn()
                }
                if (fold != null) {
                    SentencePage(
                        Modifier.width(fold.start).fillMaxHeight().semantics { isTraversalGroup = true },
                        scroll,
                        Alignment.End,
                    ) {
                        sentence()
                    }
                }
            }
        }
    }
}

@Composable
private fun SentencePage(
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
    val total = round.sentences.size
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
private fun SentenceCard(
    sentence: ReviewSentence,
    grade: PronunciationAnswerGrade?,
    language: String,
    normal: SpokenAudio,
    slow: SpokenAudio,
    segments: List<SpokenText>,
    navigator: AppNavigator,
    listens: Boolean,
) {
    // One sound plays at a time, so at most one of them failed.
    val failed =
        when {
            normal.state is SpeechState.Failed -> normal to 1f
            slow.state is SpeechState.Failed -> slow to SpeechPlayer.SLOW_RATE
            else -> null
        }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            SentenceText(grade?.pieces?.map { it.piece() } ?: sentence.pieces.map { SentencePiece(it.text, it.focus) }, language)
            sentence.romanization?.let {
                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }
        }

        sentence.respelling?.let { SoundsLike(sentence.word, it, language) }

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
                icon = R.drawable.ic_snail,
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

        sentence.tip?.takeIf { grade?.isCorrect == false }?.let {
            ItemLine(it, style = MaterialTheme.zoonkType.compact.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
        }
    }
}

private data class SentencePiece(
    val text: String,
    val focus: Boolean,
    val status: HeardStatus? = null,
    val heard: String? = null,
)

private fun PronunciationGradedPiece.piece() =
    SentencePiece(
        text,
        focus = status != null,
        status =
            when (status) {
                PronunciationGradedPiece.Status.CORRECT -> HeardStatus.Correct
                PronunciationGradedPiece.Status.DIFFERENT -> HeardStatus.Different
                PronunciationGradedPiece.Status.MISSED -> HeardStatus.Missed
                PronunciationGradedPiece.Status.UNKNOWN_DEFAULT_OPEN_API, null -> null
            },
        heard = heard,
    )

@Composable
private fun SentenceText(
    pieces: List<SentencePiece>,
    language: String,
) {
    val tones = HeardStatus.entries.associateWith { heardWordStyle(it) }
    val labels = pieces.map { piece -> piece.status?.let { heardWordLabel(piece.text, it, piece.heard) } ?: piece.text }
    val graded = pieces.any { it.status != null }
    val description = labels.joinToString("")
    val marks = remember(pieces) { pieces.marks() }
    val text =
        withWordBoxRoom(
            buildAnnotatedString {
                pieces.forEach { piece ->
                    if (!piece.focus) {
                        append(piece.text)
                    } else {
                        withStyle(SpanStyle(fontWeight = FontWeight.Bold).merge(piece.status?.let(tones::getValue))) { append(piece.text) }
                    }
                }
            },
            marks.map { it.start to it.end },
        )
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val toSay = MaterialTheme.colorScheme.primary.copy(alpha = TO_SAY_TINT)
    val ink = MaterialTheme.colorScheme.onSurface
    val right = MaterialTheme.colorScheme.tertiaryContainer
    val wrong = MaterialTheme.colorScheme.errorContainer
    val wave = MaterialTheme.colorScheme.error

    Text(
        text,
        Modifier
            .semantics {
                heading()
                if (graded) contentDescription = description
            }.drawBehind {
                val laid = layout ?: return@drawBehind
                marks.forEach { (start, end, status) ->
                    val box =
                        when (status) {
                            null -> toSay
                            HeardStatus.Correct -> right
                            HeardStatus.Different, HeardStatus.Missed -> wrong
                        }
                    drawWordBox(laid, start, end, box)
                    when (status) {
                        null -> drawWordLine(laid, start, end, ink)
                        HeardStatus.Different -> drawWordLine(laid, start, end, wave, wavy = true)
                        HeardStatus.Correct, HeardStatus.Missed -> Unit
                    }
                }
            },
        style = MaterialTheme.typography.headlineSmall.copy(localeList = LocaleList(language)),
        onTextLayout = { layout = it },
    )
}

private data class WordMark(
    val start: Int,
    val end: Int,
    val status: HeardStatus?,
)

private fun List<SentencePiece>.marks(): List<WordMark> {
    var end = 0
    return mapNotNull { piece ->
        val start = end
        end += piece.text.length
        if (piece.focus && end > start) WordMark(start, end, piece.status) else null
    }
}

internal fun PronunciationAnswerGrade.firstMiss(): PronunciationGradedPiece? =
    pieces.firstOrNull { it.status != null && it.status != PronunciationGradedPiece.Status.CORRECT }

/**
 * Main's `GradeVerdict`: a take's verdict in the bar, as a lesson's is. On a miss its one line is what we heard, struck,
 * beside the word, or the word alone when we didn't hear it; while the take can be disputed, "I said it right" ends the
 * label's line, and once [disputed] the bar is "Not counted" and its ask for the recording.
 */
@Composable
private fun GradeVerdict(
    grade: PronunciationAnswerGrade,
    word: String,
    disputed: Boolean,
    dispute: TakeDispute?,
    onDispute: () -> Unit,
    onSendRecording: () -> Unit,
) {
    val focus = rememberDisputeFocus(dispute)
    if (disputed) {
        DisputedVerdict(dispute, focus, onSendRecording)
        return
    }
    val verdict = verdict(grade.isCorrect)
    val miss = grade.firstMiss()
    val heard = miss?.heard?.takeIf { it.isNotBlank() }
    VerdictBar(verdict.tone) {
        VerdictHeader(
            verdict.label,
            Modifier.disputeVerdictFocus(dispute, focus),
            action = { SaidItRight(dispute.takeIf { !grade.isCorrect }, focus, onDispute) },
        )
        if (heard != null) {
            VerdictAnswer(
                listOf(
                    AnswerDiffPart(AnswerDiffKind.Wrong, heard),
                    AnswerDiffPart(AnswerDiffKind.Same, " "),
                    AnswerDiffPart(AnswerDiffKind.Right, word),
                ),
                spoken = stringResource(R.string.pronunciation_heard, heard),
            )
        } else if (miss != null) {
            VerdictAnswer(word, missing = true)
        }
    }
}

/** Main's `SentenceReplayButton`: the sentence again from the bar's start, where the thumb is, while the take's verdict shows or before it. */
@Composable
private fun SentenceReplayButton(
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

private fun ReviewSentence.spoken() = listOf(SpokenText(pieces.joinToString("") { it.text }, recording = audioUrl, personal = false))

@Composable
private fun SentenceMenu(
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
private fun SentenceActions(
    round: PronunciationRound,
    step: RoundStep.Sentence,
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
                        modifier = Modifier.wrappingTaskAction(),
                        enabled = !round.pending,
                        contentPadding = ButtonDefaults.ButtonWithIconContentPadding,
                    ) {
                        Icon(painterResource(R.drawable.ic_replay), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
                        Spacer(Modifier.size(ButtonDefaults.IconSpacing))
                        Text(stringResource(R.string.pronunciation_try_again), textAlign = TextAlign.Center)
                    }
                }
                Button(
                    busy = round.pending,
                    onClick = model::next,
                    modifier = width,
                ) {
                    Text(
                        stringResource(
                            when {
                                round.index + 1 < round.sentences.size -> R.string.pronunciation_continue
                                round.countsNothing -> R.string.pronunciation_done
                                else -> R.string.pronunciation_see_how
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
                    Text(
                        stringResource(
                            if (round.index + 1 >= round.sentences.size && round.countsNothing) {
                                R.string.pronunciation_done
                            } else {
                                R.string.pronunciation_skip
                            },
                        ),
                    )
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
        openingSound = SoundCue.Done.takeIf { result != null },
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
        val noWords = round.sentences.isEmpty()

        TaskScaffold(
            onClose = onDone,
            modifier = Modifier.taskKeys(onEnter = main, onEscape = onDone),
            title = { StepsTitle(stringResource(R.string.pronunciation_title), page.after + 1, 0) },
            bottomBar = {
                TaskActionBar {
                    TaskActions { width ->
                        Button(onClick = main, modifier = width) {
                            val label =
                                when {
                                    page.next != null -> R.string.steps_continue
                                    noWords -> R.string.pronunciation_continue_studying
                                    else -> R.string.pronunciation_done
                                }
                            Text(stringResource(label))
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
                            NoWordsToSay(round.nextDay)
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    stringResource(R.string.pronunciation_practice_done),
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

private const val TO_SAY_TINT = 0.1f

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
