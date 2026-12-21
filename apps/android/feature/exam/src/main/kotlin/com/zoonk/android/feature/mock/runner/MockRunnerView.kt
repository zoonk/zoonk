package com.zoonk.android.feature.mock.runner

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipState
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.key
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.essay.writingReport
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.mock.mockQuestionPlace
import com.zoonk.android.feature.mock.mockSectionTitle
import com.zoonk.android.feature.mock.mockTitle
import com.zoonk.android.feature.mock.rememberNow
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LocalPickKeys
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MeterTick
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PickKeys
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.pickIndex
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.LocalBarNoteRoom
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.TaskAside
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.passageBeside
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.taskAsideBeside
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.MockExamCurrent
import com.zoonk.api.models.MockExamSectionsInner
import com.zoonk.api.models.WritingPromptOutput
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant

/** Main's `MockRunnerView`: one question at a time with no feedback, Not sure and Next at the thumb, the answer sheet a tap away. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun MockRunnerView(
    app: AppContainer,
    viewModel: MockRunnerViewModel,
    run: MockRun,
    current: MockExamCurrent,
    audio: MockAudio,
    onClose: () -> Unit,
) {
    val question = run.question ?: return
    val pace = rememberMockPace(run, viewModel::timeOnQuestionMs)
    var confirming by rememberSaveable { mutableStateOf(false) }
    var sheetOpen by rememberSaveable { mutableStateOf(false) }
    val handIn = { confirming = true }
    val title = mockTitle(run.view.number)
    val picks = remember { PickKeys() }
    val tip = rememberTooltipState(isPersistent = true)
    val tipSeen = rememberUnsureTipSeen()
    val scope = rememberCoroutineScope()
    val toggleUnsure: () -> Unit = {
        val turningOn = run.drafts[question.itemId]?.unsure != true
        viewModel.toggleUnsure()
        if (turningOn && tipSeen.markFirstTime()) scope.launch { tip.show() }
    }

    LaunchedEffect(question.itemId) { tip.dismiss() }
    val itemStartedAt = rememberItemStart(question.itemId)

    var span by remember { mutableStateOf<PageSpan?>(null) }
    BoxWithConstraints(Modifier.onPageSpan { span = it }) {
        // At a fold the question spreads as a practice question does, so its material and its options face each other;
        // the answer sheet faces the question only on a wide window, as main's aside.
        val fold = if (passageBeside()) null else spreadFold(maxWidth, span)
        TaskScaffold(
            onClose = onClose,
            modifier =
                Modifier
                    .semantics { paneTitle = title }
                    .screenKeys { runnerKey(it, viewModel, run, picks, toggleUnsure) },
            // In the bar at every width, so the clock stays in sight however far the question or the sheet scrolls.
            title = { SectionClock(current.deadline, pace) },
            actions = {
                if (!taskAsideBeside()) {
                    val label = stringResource(R.string.mock_answer_sheet)
                    TextButton(
                        onClick = { sheetOpen = true },
                        modifier = Modifier.semantics { contentDescription = label },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Text(stringResource(R.string.mock_sheet))
                    }
                }
                if (question.essay) {
                    ReportProblemMenu(writingReport(app, "mock-question", UUID.fromString(question.itemId)))
                }
            },
            bottomBar = { RunnerActions(viewModel, run, tip, onUnsure = toggleUnsure, onHandIn = handIn) },
            note = mockStepNote(viewModel, run),
            aside =
                if (fold != null) {
                    null
                } else {
                    TaskAside(
                        title = stringResource(R.string.mock_answer_sheet),
                        footer =
                            if (run.position < run.questions.lastIndex) {
                                { SheetHandIn(run, onClick = handIn) }
                            } else {
                                null
                            },
                    ) {
                        SheetCounts(run)
                        AnswerSheet(run, onPick = viewModel::go)
                    }
                },
        ) { padding ->
            val beside = taskAsideBeside()
            LaunchedEffect(beside) { if (beside) sheetOpen = false }

            // The whole pane scrolls, margins included, with the question held to a readable column.
            val noteRoom = LocalBarNoteRoom.current
            val passage = passageBeside()
            // The one column and the screen's page across a fold share their scroll, so the reading place keeps as the book
            // opens or closes; the turn's page has its own. A new question starts at its top.
            val readScroll = key(question.itemId) { rememberScrollState() }
            val turnScroll = key(question.itemId) { rememberScrollState() }
            val answerScroll = if (passage || fold != null) turnScroll else readScroll
            TrackBarEdge(readScroll)
            TrackBarEdge(turnScroll)
            Row(Modifier.padding(padding).fillMaxSize()) {
                if (passage || fold != null) {
                    Column(
                        (if (fold != null) Modifier.width(fold.start) else Modifier.weight(1f))
                            .fillMaxHeight()
                            .semantics { isTraversalGroup = true },
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        if (fold != null) {
                            RunnerProgress(run, pace, itemStartedAt, onQuestionTimeUp = viewModel::timeOutQuestion, Modifier.taskColumn())
                        }
                        Column(
                            Modifier
                                .weight(1f)
                                .fillMaxWidth()
                                .verticalScroll(readScroll)
                                .taskColumn()
                                .padding(vertical = 8.dp),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            key(question.itemId) {
                                if (fold != null) {
                                    MockQuestionCard(viewModel, run, question, passageBeside = false, StepPart.Screen)
                                } else {
                                    MockSupport(run, question)
                                }
                            }
                        }
                    }
                    if (fold != null) Spacer(Modifier.width(fold.end - fold.start))
                }
                // The learner's turn keeps its place with or without a fold, so a recording and what the learner typed carry on as
                // the book opens or closes; the question's clock starts above the pages it moves between.
                Column(
                    Modifier.weight(1f).fillMaxSize().semantics { isTraversalGroup = true },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (fold == null) {
                        RunnerProgress(run, pace, itemStartedAt, onQuestionTimeUp = viewModel::timeOutQuestion, Modifier.taskColumn())
                    }
                    Box(
                        Modifier
                            .weight(1f)
                            .fillMaxSize()
                            .barNoteViewport(noteRoom)
                            .verticalScroll(answerScroll),
                        contentAlignment = Alignment.TopCenter,
                    ) {
                        Column(
                            Modifier.taskColumn().padding(vertical = if (passage || fold != null) 8.dp else 24.dp),
                            verticalArrangement = Arrangement.spacedBy(24.dp),
                        ) {
                            key(question.question.set?.id) { MockRecording(viewModel, run, question, audio) }
                            key(question.itemId) {
                                CompositionLocalProvider(LocalPickKeys provides picks) {
                                    MockQuestionCard(viewModel, run, question, passage, if (fold != null) StepPart.Turn else StepPart.Whole)
                                }
                            }
                            MovesNote(run.moves)
                            BarNoteInPage(noteRoom)
                        }
                    }
                }
            }
        }
    }

    if (sheetOpen) {
        // Short of the top bar, as on the web, so the clock stays in sight while the learner looks for a question.
        val window =
            with(LocalDensity.current) {
                LocalWindowInfo.current.containerSize.height
                    .toDp()
            }
        ModalBottomSheet(
            onDismissRequest = { sheetOpen = false },
            modifier = Modifier.heightIn(max = window * SHEET_SHARE),
            sheetState = rememberExpandedBottomSheetState(),
        ) {
            Column(Modifier.navigationBarsPadding()) {
                Column(
                    Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(20.dp),
                ) {
                    AnswerSheetHeader(run)
                    AnswerSheet(
                        run,
                        onPick = {
                            viewModel.go(it)
                            sheetOpen = false
                        },
                        withMoves = true,
                    )
                }
                HorizontalDivider(Modifier.padding(top = 16.dp))
                Box(Modifier.padding(horizontal = 24.dp, vertical = 16.dp)) {
                    SheetHandIn(run) {
                        sheetOpen = false
                        handIn()
                    }
                }
            }
        }
    }

    if (confirming) HandInDialog(run, onDismiss = { confirming = false }, onHandIn = { viewModel.submitSection() })
}

@Composable
private fun SheetHandIn(
    run: MockRun,
    onClick: () -> Unit,
) {
    val enabled = !run.pending && (run.position < run.questions.lastIndex || run.moves.canAdvance)
    OutlinedButton(onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
        Text(stringResource(R.string.mock_hand_in))
    }
}

@Composable
private fun AnswerSheetHeader(run: MockRun) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.mock_answer_sheet), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        SheetCounts(run)
    }
}

@Composable
private fun SheetCounts(run: MockRun) {
    Text(
        sheetCounts(run.counts),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.labelMedium.withTabularFigures(),
    )
}

/** Keys as on main, once however long they're held: the arrows move, Enter goes on, U marks not sure, numbers pick. */
private fun runnerKey(
    event: KeyEvent,
    viewModel: MockRunnerViewModel,
    run: MockRun,
    picks: PickKeys,
    onUnsure: () -> Unit,
): Boolean {
    event.key.pickIndex()?.let { return picks.press(it) }
    val last = run.position >= run.questions.lastIndex
    return when (event.key) {
        Key.DirectionRight -> {
            if (run.moves.canAdvance) viewModel.go(run.position + 1)
            true
        }

        Key.DirectionLeft -> {
            viewModel.go(run.position - 1)
            true
        }

        Key.Enter, Key.NumPadEnter -> {
            if (run.question?.essay == true || last || run.pending || !run.moves.canAdvance) return false
            viewModel.go(run.position + 1)
            true
        }

        Key.U -> {
            onUnsure()
            true
        }

        else -> {
            false
        }
    }
}

@Composable
private fun RunnerProgress(
    run: MockRun,
    pace: State<MockPaceReading?>,
    itemStartedAt: Long,
    onQuestionTimeUp: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val question = run.question ?: return
    val counts = run.counts
    val place = run.sectionPlace(question)
    val spokenPlace = questionPlace(place, question)

    val progressLabel = stringResource(R.string.mock_progress_label)

    Column(modifier.fillMaxWidth()) {
        // The pane clips what's drawn above it, so the pace mark's top needs this room.
        Box(Modifier.fillMaxWidth().padding(top = 4.dp)) {
            LinearProgressIndicator(
                progress = { if (counts.total > 0) counts.answered / counts.total.toFloat() else 0f },
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = progressLabel },
                color = MaterialTheme.colorScheme.tertiary,
                trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                drawStopIndicator = {},
            )
            pace.value?.let {
                MeterTick(
                    it.mark,
                    Modifier.matchParentSize(),
                    if (it.speedUp) MaterialTheme.zoonk.warning else MaterialTheme.colorScheme.onSurface,
                )
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(vertical = 8.dp).semantics(mergeDescendants = true) {
                contentDescription =
                    spokenPlace
            },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val meta = MaterialTheme.typography.labelMedium.withTabularFigures()
            Box(Modifier.weight(1f)) { if (question.essay) MockEssayCount(run, question) }
            run.moves.itemSeconds?.let { ItemCountdown(it, itemStartedAt, onTimeUp = onQuestionTimeUp) }
            if (place != null) {
                Text(
                    stringResource(R.string.mock_place, place.number, place.total),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = meta,
                )
            }
        }
    }
}

/** "Question 12 of 45 · Mathematics", for TalkBack. */
@Composable
private fun questionPlace(
    place: SectionPlace?,
    question: MockQuestion,
): String {
    val area = question.question.area
    if (question.essay || place == null) return writtenPlace(question.writing, area)
    return mockQuestionPlace(place.number, place.total, area)
}

@Composable
internal fun writtenPlace(
    writing: WritingPromptOutput?,
    area: String?,
): String {
    val name = writing?.part ?: area ?: stringResource(R.string.mock_written_part)
    val place = writing?.place ?: return name
    return if (place.total > 1) factsLine(name, stringResource(R.string.mock_place, place.number, place.total)) else name
}

/** A timer isn't a live region, so it never reads every second; only a change of pace is announced. */
@Composable
internal fun SectionClock(
    deadline: Instant,
    pace: State<MockPaceReading?>? = null,
) {
    val now by rememberNow(1.seconds)
    val remaining = (deadline - now).inWholeMilliseconds.coerceAtLeast(0)
    val label = stringResource(R.string.mock_time_left_label)
    val text = formatClock(remaining)
    val reading = pace?.value
    val paceLine =
        reading?.let { stringResource(if (it.speedUp) R.string.mock_pace_speed_up else R.string.mock_pace_on_time) }

    Box {
        Column(
            Modifier.clearAndSetSemantics { contentDescription = listOfNotNull("$label $text", paceLine).joinToString(", ") },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text,
                style = MaterialTheme.typography.titleLarge.withTabularFigures(),
            )
            // At large fonts the top bar keeps only the time and a call to speed up; TalkBack still hears the rest.
            if (LocalDensity.current.fontScale < LARGE_FONT_SCALE || reading?.speedUp == true) {
                Text(
                    paceLine ?: stringResource(R.string.mock_time_left_caption),
                    color = if (reading?.speedUp == true) MaterialTheme.zoonk.warningText else MaterialTheme.colorScheme.onSurfaceVariant,
                    style =
                        if (reading?.speedUp == true) {
                            MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium)
                        } else {
                            MaterialTheme.typography.labelSmall
                        },
                )
            }
        }
        Box(
            Modifier.matchParentSize().semantics {
                liveRegion = LiveRegionMode.Polite
                contentDescription = paceLine.orEmpty()
            },
        )
    }
}

/** Read again each second and after every answer, keeping "speed up" until the learner is within a question. */
@Composable
private fun rememberMockPace(
    run: MockRun,
    timeOnQuestionMs: (String) -> Long,
): State<MockPaceReading?> {
    val latest = rememberUpdatedState(run)
    val now = rememberNow(1.seconds)
    return produceState<MockPaceReading?>(null) {
        snapshotFlow { latest.value to now.value }.collect { (run, at) -> value = run.paceAt(at, previous = value, timeOnQuestionMs) }
    }
}

/** Not sure and Next: across the phone's foot, or at the end of the question's column beside the sheet, as main's. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RunnerActions(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    tip: TooltipState,
    onUnsure: () -> Unit,
    onHandIn: () -> Unit,
) {
    val question = run.question
    val unsure = question != null && run.drafts[question.itemId]?.unsure == true
    val last = run.position >= run.questions.lastIndex
    val handingIn = run.busy == MockStep.Submit

    TaskActionBar {
        if (!taskAsideBeside()) QuestionMap(run, onPick = viewModel::go)
        TaskActions { width ->
            UnsureButton(
                on = unsure,
                tip = tip,
                forwardOnly = run.moves.forwardOnly,
                enabled = !run.pending && !run.timeUp,
                onClick = onUnsure,
            )
            MockMainButton(
                text =
                    when {
                        !last -> stringResource(R.string.mock_next)
                        run.isLastSection -> stringResource(R.string.mock_hand_in)
                        else -> stringResource(R.string.mock_hand_in_section)
                    },
                busy = handingIn,
                enabled = !run.pending && run.moves.canAdvance,
                onClick = { if (last) onHandIn() else viewModel.go(run.position + 1) },
                modifier = width,
                // Enter goes on, but handing in stays a deliberate press, and in a written answer Enter is a new line, as on main.
                trailingIcon = if (last || question?.essay == true) null else enterHint(),
            )
        }
    }
}

@Composable
private fun QuestionMap(
    run: MockRun,
    onPick: (Int) -> Unit,
) {
    val count = run.questions.size
    if (count <= 1) return
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val width = maxOf(MAP_TARGET, (maxWidth + MAP_GAP) / count - MAP_GAP)
        val row = rememberLazyListState(initialFirstVisibleItemIndex = run.position)
        LaunchedEffect(run.position, maxWidth) {
            val info = row.layoutInfo
            val visible =
                info.visibleItemsInfo.any {
                    it.index == run.position && it.offset >= info.viewportStartOffset && it.offset + it.size <= info.viewportEndOffset
                }
            if (!visible) row.scrollToItem(run.position)
        }
        LazyRow(state = row, horizontalArrangement = Arrangement.spacedBy(MAP_GAP)) {
            items(count) { index ->
                QuestionCell(run, index, run.questions[index], onPick, Modifier.width(width))
            }
        }
    }
}

@Composable
internal fun MovesNote(moves: SectionMoves) {
    val line =
        when {
            moves.reviewing && moves.changesLeft == null -> stringResource(R.string.mock_moves_review_any)
            moves.reviewing && moves.changesLeft == 0 -> stringResource(R.string.mock_moves_review_none)
            moves.reviewing -> pluralStringResource(R.plurals.mock_moves_review_changes, moves.changesLeft!!, moves.changesLeft)
            moves.forwardOnly && moves.mustAnswer -> stringResource(R.string.mock_moves_forward_must)
            moves.forwardOnly -> stringResource(R.string.mock_moves_forward)
            moves.mustAnswer -> stringResource(R.string.mock_moves_must)
            else -> return
        }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Icon(
            painterResource(if (moves.reviewing) R.drawable.ic_replay else R.drawable.ic_skip_next),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun HandInDialog(
    run: MockRun,
    onDismiss: () -> Unit,
    onHandIn: () -> Unit,
) {
    val counts = run.counts
    val questions =
        when {
            counts.blank > 0 && counts.unsure > 0 -> {
                stringResource(
                    R.string.mock_left_blank_and_unsure,
                    pluralStringResource(R.plurals.mock_left_blank, counts.blank, counts.blank),
                    pluralStringResource(R.plurals.mock_left_unsure, counts.unsure, counts.unsure),
                )
            }

            counts.blank > 0 -> {
                pluralStringResource(R.plurals.mock_left_blank_only, counts.blank, counts.blank)
            }

            counts.unsure > 0 -> {
                pluralStringResource(R.plurals.mock_left_unsure_only, counts.unsure, counts.unsure)
            }

            counts.total > counts.essays -> {
                stringResource(R.string.mock_every_answered)
            }

            else -> {
                ""
            }
        }
    // A written answer is a question: only a written test's own questions go uncounted above.
    val blankEssays = counts.blankEssays
    val essays =
        when {
            blankEssays == 0 -> ""
            counts.total == counts.essays -> pluralStringResource(R.plurals.mock_left_blank_only, blankEssays, blankEssays)
            blankEssays == 1 -> stringResource(R.string.mock_written_question_blank)
            else -> pluralStringResource(R.plurals.mock_written_questions_blank, blankEssays, blankEssays)
        }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (run.isLastSection) R.string.mock_hand_in_mock_title else R.string.mock_hand_in_section_title)) },
        text = {
            Text(
                listOf(questions, essays, stringResource(R.string.mock_hand_in_final)).filter(String::isNotEmpty).joinSentences(),
            )
        },
        confirmButton = {
            TextButton(
                onClick = {
                    onDismiss()
                    onHandIn()
                },
            ) { Text(stringResource(R.string.mock_hand_in)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.mock_keep_answering)) } },
    )
}

/** Every question of the section, its notes and its sections: main's answer sheet. */
@Composable
private fun AnswerSheet(
    run: MockRun,
    onPick: (Int) -> Unit,
    withMoves: Boolean = false,
) {
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val label = stringResource(R.string.mock_questions)
            // Main's `auto-fill minmax(2.75rem, 1fr)`: as many 48dp cells a row as fit, filling it edge to edge.
            BoxWithConstraints(Modifier.semantics { contentDescription = label }) {
                val perRow = ((maxWidth + SHEET_GAP) / (MAP_TARGET + SHEET_GAP)).toInt().coerceAtLeast(1)
                Column(verticalArrangement = Arrangement.spacedBy(SHEET_GAP)) {
                    run.questions.withIndex().chunked(perRow).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(SHEET_GAP)) {
                            row.forEach { (index, question) ->
                                QuestionCell(run, index, question, onPick, Modifier.weight(1f))
                            }
                            repeat(perRow - row.size) { Box(Modifier.weight(1f)) }
                        }
                    }
                }
            }
            if (withMoves) MovesNote(run.moves)
        }
        SheetNotes(run)
        if (run.view.sections.size > 1) SheetSections(run)
    }
}

@Composable
private fun SheetNotes(run: MockRun) {
    val tools = run.currentSection?.tools ?: return
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Icon(
            painterResource(R.drawable.ic_edit_square),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(tools, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

/** The mock's sections with the one running, as on the answer sheet and the break. */
@Composable
internal fun SheetSections(
    run: MockRun,
    titled: Boolean = true,
) {
    val counts = run.counts
    val locale = currentLocale()
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (titled) SectionHeader(stringResource(R.string.mock_sections))
        run.view.sections.forEachIndexed { index, section ->
            val mark =
                when (section.status) {
                    MockExamSectionsInner.Status.CURRENT -> MarkStatus.Next
                    MockExamSectionsInner.Status.DONE -> MarkStatus.Done
                    MockExamSectionsInner.Status.UPCOMING -> MarkStatus.Todo
                    MockExamSectionsInner.Status.UNKNOWN_DEFAULT_OPEN_API -> return@forEachIndexed
                }
            if (index > 0) HorizontalDivider()
            val current = section.status == MockExamSectionsInner.Status.CURRENT
            val total = if (current && run.view.current != null) counts.total.toLong() else section.questions + section.essays
            val answered = formatNumber((if (current) counts.answered else 0).toDouble(), locale)
            val outOf = formatNumber(total.toDouble(), locale)
            val answeredLabel = stringResource(R.string.testout_answered, answered, outOf)
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StatusMark(mark)
                Text(
                    mockSectionTitle(section),
                    Modifier.weight(1f),
                    color =
                        if (current) {
                            MaterialTheme.colorScheme.onSurface
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                    style = MaterialTheme.typography.bodyMedium,
                )
                val done = section.status == MockExamSectionsInner.Status.DONE
                Text(
                    if (done) {
                        stringResource(
                            R.string.mock_handed_in,
                        )
                    } else {
                        stringResource(R.string.mock_section_answered_of, answered, outOf)
                    },
                    if (done) Modifier else Modifier.semantics { contentDescription = answeredLabel },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                )
            }
        }
    }
}

/** "34 answered · 3 not sure", the second only once one is marked. */
@Composable
private fun sheetCounts(counts: SectionCounts): String =
    factsLine(
        pluralStringResource(R.plurals.mock_answered_count, counts.answered, counts.answered),
        counts.unsure.takeIf { it > 0 }?.let { pluralStringResource(R.plurals.mock_unsure_count, it, it) },
    )

private val MAP_GAP = 8.dp
private val MAP_TARGET = 48.dp
private val SHEET_GAP = 8.dp
private const val LARGE_FONT_SCALE = 1.5f
private const val SHEET_SHARE = 0.8f
