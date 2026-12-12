package com.zoonk.android.feature.practice

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.feature.audio.rememberAnswerSounds
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemItem
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.player.steps.LocalStepViewHeight
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerCheck
import com.zoonk.android.feature.questions.CheckedQuestion
import com.zoonk.android.feature.questions.Drill
import com.zoonk.android.feature.questions.DrillAnswerNotes
import com.zoonk.android.feature.questions.DrillIdeas
import com.zoonk.android.feature.questions.DrillLessonLink
import com.zoonk.android.feature.questions.DrillNote
import com.zoonk.android.feature.questions.DrillStartButton
import com.zoonk.android.feature.questions.ItemSetText
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.NotSureButton
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionAnswer
import com.zoonk.android.feature.questions.QuestionExplain
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.QuestionVerdict
import com.zoonk.android.feature.questions.QuestionVerdictEnd
import com.zoonk.android.feature.questions.QuotedSource
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.hasDrillAnswerNotes
import com.zoonk.android.feature.questions.initialAnswer
import com.zoonk.android.feature.questions.isLongText
import com.zoonk.android.feature.questions.questionExplains
import com.zoonk.android.feature.questions.verdict
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.tutor.ScreenHelp
import com.zoonk.android.feature.tutor.TutorAccess
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.tutor.lessonTutorSuggestions
import com.zoonk.android.feature.tutor.rememberTutorAccess
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.LocalAnswerArrives
import com.zoonk.android.ui.components.LocalAnswerPick
import com.zoonk.android.ui.components.LocalPickKeys
import com.zoonk.android.ui.components.LocalRevealPage
import com.zoonk.android.ui.components.LocalTaskBarKeys
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.PickKeys
import com.zoonk.android.ui.components.RevealPage
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TaskBarKeys
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.VerdictExplainActions
import com.zoonk.android.ui.components.VerdictExplainSheet
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.pressesNumberKey
import com.zoonk.android.ui.components.rememberMoveFocus
import com.zoonk.android.ui.components.revealPage
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.PageFold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskAside
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.android.ui.scaffold.taskAsideBeside
import com.zoonk.api.ApiJson
import com.zoonk.api.models.FeedbackSubmissionContext
import kotlinx.serialization.Serializable
import java.util.UUID

interface RunControls {
    /** The last answer didn't go through and can be sent again as it was. */
    val canRetry: Boolean

    fun startDrill()

    fun submit(
        question: Question,
        answer: Answer,
        sender: AnswerSender = AnswerSender.Check,
    )

    fun retry()

    /** Continue: after a verdict, or after [RunPhase.AlreadyAnswered] in a session's block. */
    fun next(questions: List<Question>)
}

/**
 * A keyboard's Enter runs [mainAction] and Escape closes, as in the lesson player; Enter presses a Record in [actions] instead,
 * P its sound ([TaskBarKeys]), and a number key picks what the question shows ([PickKeys]), or else does what [onNumberKey]
 * says. On a wide window
 * a question's passage shows beside it, or else [aside]. Across an unfolded book's fold the run is a
 * spread: the question with its passage ([StepPart.Screen]), then [aside], on the page before the
 * fold, the learner's turn ([StepPart.Turn]) on the page after it. A new [place] starts at its top.
 * A [spokenTitle] is only for TalkBack, for a run whose screen already shows who it's against (main's spoken `TaskHeaderTitle`).
 */
@Composable
internal fun RunFrame(
    title: String,
    question: Question?,
    place: Int,
    app: AppContainer,
    onClose: () -> Unit,
    mainAction: (() -> Unit)?,
    report: FeedbackTarget?,
    progress: @Composable (asideShown: Boolean) -> Unit,
    actions: (@Composable (asideShown: Boolean) -> Unit)?,
    closeLabel: String? = null,
    aside: (@Composable ColumnScope.() -> Unit)? = null,
    asideTitle: String? = null,
    note: (@Composable () -> Unit)? = null,
    onNumberKey: ((Int) -> Boolean)? = null,
    verdict: RunVerdict? = null,
    spokenTitle: Boolean = false,
    duel: Boolean = false,
    content: @Composable ColumnScope.(part: StepPart, inlineSet: Boolean, asideShown: Boolean) -> Unit,
) {
    val focus = remember { FocusRequester() }
    val barKeys = remember { TaskBarKeys() }
    val pickKeys = remember { PickKeys() }
    val set = question?.set?.takeIf { it.listening == null }
    val hasAside = set == null && aside != null
    // The one column and the screen's page across a fold share their scroll, so a reading place keeps as the book opens
    // or closes; the turn's page has its own.
    val scroll = rememberScrollState()
    val turnScroll = rememberScrollState()
    var span by remember { mutableStateOf<PageSpan?>(null) }
    // A new question starts at its top; the same one recreated (the book folding, a rotation) stays where it was.
    var scrolledTo by rememberSaveable { mutableStateOf<Int?>(null) }

    LaunchedEffect(place) {
        if (scrolledTo != place) {
            scroll.scrollTo(0)
            turnScroll.scrollTo(0)
            scrolledTo = place
        }
    }

    val feedback = report?.let { rememberReportProblem(app, it) }
    val skip = LocalStudyBlockSkip.current
    val pickSound = rememberAnswerSounds(verdict?.isCorrect, place, duel)

    SpreadScreen {
        BoxWithConstraints(Modifier.onPageSpan { span = it }) {
            val fold = spreadFold(maxWidth, span)

            LaunchedEffect(Unit) { focus.requestFocus() }

            TaskScaffold(
                onClose = onClose,
                modifier =
                    Modifier.focusRequester(focus).focusable().onKeyEvent { event ->
                        when {
                            event.type != KeyEventType.KeyDown -> {
                                false
                            }

                            event.key == Key.Enter || event.key == Key.NumPadEnter -> {
                                // A held Enter acts once, as main's shortcuts do, so it never stops the take it started.
                                event.nativeKeyEvent.repeatCount > 0 || barKeys.press(TaskBarKey.Main) || mainAction?.invoke() != null
                            }

                            event.key == Key.P -> {
                                event.nativeKeyEvent.repeatCount == 0 && barKeys.press(TaskBarKey.Sound)
                            }

                            event.key == Key.Escape -> {
                                true.also { onClose() }
                            }

                            else -> {
                                event.pressesNumberKey { pickKeys.press(it) || onNumberKey?.invoke(it) == true }
                            }
                        }
                    },
                title = { LessonTitle(title, if (spokenTitle) Modifier.drawWithContent {} else Modifier) },
                actions = { TaskBlockMenu(skip, other = feedback?.let { sheet -> { close -> ReportProblemItem(sheet, close) } }) },
                closeLabel = closeLabel,
                bottomBar =
                    actions?.let {
                        {
                            TaskActionBar {
                                CompositionLocalProvider(LocalTaskBarKeys provides barKeys) { it(asideShown(hasAside, fold)) }
                            }
                        }
                    },
                note = note,
                barBand =
                    verdict?.let { shown ->
                        { CompositionLocalProvider(LocalRunAsideShown provides asideShown(hasAside, fold)) { shown.band() } }
                    },
                barTone = verdict?.tone,
                barArrives = verdict?.arrives == true,
                // A passage takes the rail over the run's own pane, as main's aside; across a fold both go on the page before it.
                aside =
                    when {
                        fold != null -> null
                        set != null -> TaskAside(half = isLongText(set.text)) { ItemSetText(set, inAside = true) }
                        else -> aside?.let { TaskAside(title = asideTitle, content = it) }
                    },
            ) { padding ->
                val inlineSet = set == null || fold != null || !taskAsideBeside()
                val shown = asideShown(hasAside, fold)

                CompositionLocalProvider(
                    LocalPickKeys provides pickKeys,
                    LocalAnswerArrives provides (verdict?.arrives == true),
                    LocalAnswerPick provides pickSound,
                ) {
                    Column(Modifier.padding(padding).fillMaxSize()) {
                        Box(if (fold == null) Modifier else Modifier.width(fold.start)) { progress(shown) }
                        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
                            // The turn's page is the one column's place, so its unsent work stays as the book opens or closes.
                            val turnPage =
                                if (fold == null) Modifier else Modifier.padding(start = fold.end).semantics { isTraversalGroup = true }
                            val viewHeight = if (fold == null) maxHeight - PAGE_PADDING * 2 else null
                            CompositionLocalProvider(LocalStepViewHeight provides viewHeight) {
                                ScrollingPage(
                                    Modifier.fillMaxSize().then(turnPage),
                                    if (fold == null) scroll else turnScroll,
                                    if (fold == null) Alignment.CenterHorizontally else Alignment.Start,
                                ) { content(if (fold == null) StepPart.Whole else StepPart.Turn, inlineSet, shown) }
                            }

                            if (fold != null) {
                                ScrollingPage(
                                    Modifier.width(fold.start).fillMaxHeight().semantics { isTraversalGroup = true },
                                    scroll,
                                    Alignment.End,
                                ) {
                                    content(StepPart.Screen, inlineSet, shown)
                                    if (shown) {
                                        HorizontalDivider()
                                        asideTitle?.let { SectionLabel(it) }
                                        aside?.invoke(this)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * After a check the run's bar is the verdict: its [band] over the buttons, in its [tone], rising when a press just earned it.
 * [isCorrect] is null for a check with no verdict, such as "I'm not sure", which plays no sound.
 */
@Immutable
internal data class RunVerdict(
    val tone: FeedbackTone,
    val arrives: Boolean,
    val isCorrect: Boolean?,
    val band: @Composable () -> Unit,
)

/** Whether the run's aside shows (beside it, or on the page before a fold), for a verdict that leaves to it what it shows. */
internal val LocalRunAsideShown = compositionLocalOf { false }

/** Whether a run's own [hasAside] shows: beside the run, or across a fold on the page before it. */
@Composable
private fun asideShown(
    hasAside: Boolean,
    fold: PageFold?,
) = hasAside && (fold != null || taskAsideBeside())

/**
 * A page of the run; a page of a spread [align]s its column toward the split, so on a very wide window the pages still
 * meet there. A verdict on it scrolls into sight by main's rule, leaving no sliver of the question at its top.
 */
@Composable
private fun ScrollingPage(
    modifier: Modifier,
    scroll: ScrollState,
    align: Alignment.Horizontal,
    content: @Composable ColumnScope.() -> Unit,
) {
    val page = remember(scroll) { RevealPage(scroll) }
    CompositionLocalProvider(LocalRevealPage provides page) {
        Column(modifier.revealPage(page).verticalScroll(scroll).padding(vertical = PAGE_PADDING), horizontalAlignment = align) {
            Column(Modifier.taskColumn(), verticalArrangement = Arrangement.spacedBy(PAGE_SPACING), content = content)
            Spacer(Modifier.height(with(LocalDensity.current) { page.extraRoom.toDp() }))
        }
    }
}

/** The space above and below a run's page. */
internal val PAGE_PADDING = 8.dp

/** The gap between a run's parts on its page. */
internal val PAGE_SPACING = 16.dp

@Composable
internal fun RunSegments(
    questions: List<Question>,
    run: QuestionRun,
) {
    if (questions.isEmpty()) return
    RunMeter(index = run.index, total = questions.size, segments(questions, run))
}

@Composable
internal fun RunMeter(
    index: Int,
    total: Int,
    segments: List<TaskSegment>,
    done: Int = index,
) {
    val current = minOf(index + 1, total)
    val label = stringResource(R.string.practice_progress, current, total)
    RunHeader {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (total > 40) {
                Meter(done.toFloat() / total, Modifier.weight(1f), height = 4.dp, contentDescription = label)
            } else {
                TaskSegments(segments, Modifier.weight(1f), contentDescription = label, done = done)
            }
            Text(
                "$current / $total",
                modifier = Modifier.clearAndSetSemantics {},
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** A run's progress over its question, on the question's edges. */
@Composable
internal fun RunHeader(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        Box(Modifier.taskColumn().padding(bottom = 8.dp).then(modifier)) { content() }
    }
}

/** [part] says what of the question this page draws: the question, or the learner's turn and feedback. */
@Composable
internal fun RunQuestion(
    questions: List<Question>,
    run: QuestionRun,
    question: Question,
    controls: RunControls,
    words: TrueFalseWords,
    app: AppContainer,
    navigator: AppNavigator,
    part: StepPart,
    inlineSet: Boolean,
    draft: Answer?,
    onDraft: (Answer?) -> Unit,
    netScored: Boolean = false,
) {
    val drill = question.drill
    val checked = run.phase as? RunPhase.Checked
    val openLesson: (String) -> Unit = { lessonId -> navigator.open(AppRoute.Lesson(lessonId)) }
    val previous = questions.getOrNull(run.index - 1)

    if (drill != null && run.stage == DrillStage.Ideas) {
        val count = questions.count { it.mistakeId == question.mistakeId }
        IdeasPage(drill, count, asks = runTutorScope(question, run, blockId = null) != null, part, app, navigator)
        return
    }

    if (part.showsScreen) {
        if (netScored) SwipeScore(netTally(questions, run))

        if (drill != null && !drill.isIdeaFirst && previous?.mistakeId != question.mistakeId) {
            DrillNote(drill, openLesson)
        }
    }
    if (part.showsScreen) {
        question.citation?.takeIf { question.quoted }?.let { QuotedSource(it) }

        question.set?.let { set ->
            if (set.listening != null) {
                ListeningSet(set)
            } else if (inlineSet) {
                ItemSetText(set, continued = previous?.set?.id == set.id)
            }
        }

        ItemSupport(question)
    }

    if (part.showsScreen && question.format != QuestionFormat.TrueFalse) QuestionTitle(question.question, graded = checked != null)

    QuestionAnswer(
        question = question,
        words = words,
        allowBlank = netScored,
        check = checked?.let { AnswerCheck(it.answer, it.feedback.correctAnswer, it.feedback.isCorrect) },
        draft = draft,
        enabled = run.canAnswer,
        onAnswer = onDraft,
        onSubmit = { controls.submit(question, it) },
        part = part,
    )
}

/** A run's checked question, for its bar's verdict. */
internal fun QuestionRun.checked(
    question: Question?,
    words: TrueFalseWords,
): CheckedQuestion? {
    val checked = phase as? RunPhase.Checked ?: return null
    return CheckedQuestion(question ?: return null, checked.answer, checked.feedback, words)
}

/**
 * After a check a run's bar is the question's verdict (main's `BlockBar`): the band, and Explain over the run for the rest,
 * with its way back, [onContinue] and the buddy's [ask] at its foot. A drill's notes go to Explain. The verdict a press just
 * earned rises; the same one recreated (a fold, a rotation) is still.
 */
@Composable
internal fun questionRunVerdict(
    checked: CheckedQuestion?,
    index: Int,
    onContinue: () -> Unit,
    ask: (@Composable () -> Unit)?,
    end: (@Composable RowScope.() -> Unit)? = null,
    notes: (@Composable () -> Unit)? = null,
): RunVerdict? {
    var explaining by rememberSaveable { mutableStateOf<Int?>(null) }
    var shown by rememberSaveable { mutableStateOf<Int?>(null) }
    val row = remember { FocusRequester() }
    checked ?: return null
    val arrives = remember(index) { shown != index }
    SideEffect { shown = index }
    val drill = checked.question.drill
    val notSure = checked.answer == Answer.DontKnow
    val drillNotes = hasDrillAnswerNotes(drill, notSure, checked.feedback.trap)
    val explains = questionExplains(checked, notes = drillNotes || notes != null)

    if (explains && explaining == index) {
        val close: () -> Unit = {
            explaining = null
            row.requestFocus()
        }
        VerdictExplainSheet(
            onDismiss = close,
            actions = {
                VerdictExplainActions(onBack = close, ask = ask) { width ->
                    Button(
                        onClick = {
                            explaining = null
                            onContinue()
                        },
                        modifier = width,
                    ) { Text(stringResource(R.string.practice_continue)) }
                }
            },
        ) {
            QuestionExplain(checked) {
                if (drillNotes) DrillAnswerNotes(drill, notSure = notSure, trap = checked.feedback.trap)
                notes?.invoke()
            }
        }
    }

    val graded = !checked.feedback.blank && checked.answer != Answer.DontKnow
    return RunVerdict(checked.verdict().tone, arrives, checked.feedback.isCorrect.takeIf { graded }) {
        QuestionVerdict(
            checked,
            onExplain = if (explains) ({ explaining = index }) else null,
            explainFocus = row,
            end = end ?: { QuestionVerdictEnd(checked.feedback) },
        )
    }
}

/** What Enter does on a question: Continue, start the drill, or check the pick. */
internal fun answerAction(
    questions: List<Question>,
    question: Question?,
    run: QuestionRun,
    draft: Answer?,
    controls: RunControls,
): (() -> Unit)? =
    when {
        run.phase is RunPhase.Checked || run.phase == RunPhase.AlreadyAnswered -> ({ controls.next(questions) })
        question == null -> null
        run.stage == DrillStage.Ideas -> controls::startDrill
        run.canAnswer && draft != null -> ({ controls.submit(question, draft) })
        else -> null
    }

@Composable
internal fun AnswerActions(
    questions: List<Question>,
    question: Question,
    run: QuestionRun,
    draft: Answer?,
    controls: RunControls,
    ask: @Composable () -> Unit,
    openLesson: (lessonId: String) -> Unit,
    onReportSaveFailure: () -> Unit,
) {
    val phase = run.phase
    val answeredElsewhere = phase == RunPhase.AlreadyAnswered
    val done = phase is RunPhase.Checked || answeredElsewhere

    if (!done && run.stage == DrillStage.Ideas) {
        TaskActions(ask = ask) { width ->
            question.drill?.let { DrillLessonLink(it, openLesson) }
            DrillStartButton(onStart = controls::startDrill, modifier = width)
        }
        return
    }

    val sender = (phase as? RunPhase.Checking)?.sender
    key(run.index) {
        val main = remember { FocusRequester() }
        val moveFocus = rememberMoveFocus()
        var notSureSent by rememberSaveable { mutableStateOf(false) }
        // A learning match sends itself with its last pair, so its verdict, like "I don't know yet"'s, takes focus to Continue.
        LaunchedEffect(done) { if (done && (notSureSent || question.key != null)) moveFocus(main) }

        if (phase ==
            RunPhase.AnswerFailed
        ) {
            SaveErrorText(run.saveFailures, onRetry = controls::retry.takeIf { controls.canRetry }, onReport = onReportSaveFailure)
        }
        if (answeredElsewhere) AlreadyAnsweredText()
        TaskActions(ask = ask.takeIf { !answeredElsewhere }) { width ->
            val offer = notSureOffer(question.drill, question.format == QuestionFormat.Typed || question.key != null)
            if (!done && offer != null) {
                NotSureButton(
                    onClick = {
                        notSureSent = true
                        controls.submit(question, Answer.DontKnow, AnswerSender.NotSure)
                    },
                    enabled = run.canAnswer,
                    busy = sender == AnswerSender.NotSure,
                    focusableWhenDisabled = sender != null,
                    dontKnowYet = offer == NotSure.DontKnowYet,
                )
            }
            // One button through Check and Continue, so focus stays on it as it changes.
            Button(
                busy = sender == AnswerSender.Check,
                onClick = {
                    when {
                        done -> controls.next(questions)
                        else -> draft?.let { controls.submit(question, it) }
                    }
                },
                modifier = width.focusMoveTarget(main),
                enabled = done || (run.canAnswer && draft != null),
                trailingIcon = enterHint(),
                focusableWhenDisabled = sender != null,
            ) {
                // A learning match checks each pair and sends its last one by itself, so it has nothing to check by hand.
                Text(
                    stringResource(
                        if (done || question.key != null) R.string.practice_continue else R.string.practice_check,
                    ),
                )
            }
        }
    }
}

@Composable
private fun AlreadyAnsweredText() {
    Text(
        stringResource(R.string.practice_already_answered),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
internal fun RunAskButton(
    question: Question,
    run: QuestionRun,
    blockId: String?,
    app: AppContainer,
    navigator: AppNavigator,
) {
    when (val scope = runTutorScope(question, run, blockId)) {
        null -> Unit
        is TutorScope.Lesson -> question.drill?.lesson?.let { IdeasAskButton(it, app, navigator) }
        else -> TutorAskButton(scope, app, navigator, quote = question.question)
    }
}

internal fun runTutorScope(
    question: Question,
    run: QuestionRun,
    blockId: String?,
): TutorScope? {
    val checked = run.phase as? RunPhase.Checked
    return when {
        run.stage == DrillStage.Ideas -> question.drill?.ideasTutorScope
        !question.tutorAvailable -> null
        else -> TutorScope.Item(question.itemId, blockId, answered = checked != null, mistakeId = question.mistakeId)
    }
}

internal val Drill.ideasTutorScope: TutorScope.Lesson?
    get() = lesson?.tutorScope

private val Drill.Lesson.tutorScope get() = TutorScope.Lesson(id)

@Composable
internal fun IdeasPage(
    drill: Drill,
    count: Int,
    asks: Boolean,
    part: StepPart,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val lesson = drill.lesson
    if (part.showsScreen) DrillIdeas(drill, count)
    if (part == StepPart.Turn && asks && lesson != null && canAskBeside(app)) {
        ScreenHelp(lesson.tutorScope, app, navigator, lessonTutorSuggestions(), quote = lesson.title)
    }
}

@Composable
internal fun IdeasAskButton(
    lesson: Drill.Lesson,
    app: AppContainer,
    navigator: AppNavigator,
) {
    if (spreadShows() && canAskBeside(app)) return
    TutorAskButton(lesson.tutorScope, app, navigator, lessonSuggestions = lessonTutorSuggestions(), quote = lesson.title)
}

/** As beside a lesson's explanation, help beside the screen offers only what the learner can send: a guest keeps the Ask. */
@Composable
private fun canAskBeside(app: AppContainer) = rememberTutorAccess(app) == TutorAccess.Ask

internal fun runReportTarget(
    screen: String,
    question: Question?,
    run: QuestionRun,
): FeedbackTarget? {
    if (question == null || run.stage == DrillStage.Ideas) return null
    return FeedbackTarget(screen, FeedbackSubmissionContext.ContentKind.ITEM, UUID.fromString(question.itemId))
}

/**
 * The pick before Check, kept with its step and item: a pick restored after the process was gone
 * never answers another question, nor the same item asked again under another mistake.
 */
@Serializable
internal data class Draft(
    val step: Int,
    val itemId: String,
    val answer: Answer?,
)

internal fun Draft?.answerFor(
    step: Int,
    question: Question?,
): Answer? = this?.takeIf { it.step == step && it.itemId == question?.itemId }?.answer ?: question?.initialAnswer

/** A run belongs to the account that started it: another account signing in gets its own. */
@Composable
internal fun runAccount(app: AppContainer): String? {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    return (session as? SessionState.SignedIn)?.session?.localId
}

@Composable
internal fun rememberDraft(): MutableState<Draft?> = rememberSaveable(stateSaver = DraftSaver) { mutableStateOf(null) }

private val DraftSaver =
    Saver<Draft?, String>(
        save = { it?.let { draft -> ApiJson.encodeToString(Draft.serializer(), draft) } ?: "" },
        restore = { it.takeIf(String::isNotEmpty)?.let { json -> ApiJson.decodeFromString(Draft.serializer(), json) } },
    )
