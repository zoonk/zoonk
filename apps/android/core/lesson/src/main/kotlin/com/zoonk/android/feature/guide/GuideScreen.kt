package com.zoonk.android.feature.guide

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.feature.activities.PracticeWork
import com.zoonk.android.feature.audio.rememberAnswerSounds
import com.zoonk.android.feature.player.COLUMN_SPACING
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.player.Verdict
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.steps.StepPicture
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LocalTaskBarKeys
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TaskBarKeys
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.isWideBar
import com.zoonk.android.ui.components.pickIndex
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.components.writtenFractionDigits
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.displayDigits
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GuideBlock
import com.zoonk.api.models.GuideHelp
import com.zoonk.api.models.GuideLook
import com.zoonk.api.models.GuideMove
import com.zoonk.api.models.GuideTool
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.time.Duration.Companion.milliseconds
import androidx.compose.ui.input.key.key as pressedKey

/**
 * One turn of a practice: what's told, the drawing, and one thing to do. [free] is what the learner's draft keeps of the whole
 * tool, [canLeaveBack] whether a screen before the practice can be gone back to, and [progress] the segments under the title.
 */
@Composable
fun GuideScreen(
    step: LessonStep,
    shown: GuidedTurn,
    title: String,
    draft: Map<String, String>,
    isSending: Boolean,
    canLeaveBack: Boolean,
    actions: GuideActions,
    navigator: AppNavigator?,
    onClose: () -> Unit,
    menu: @Composable RowScope.() -> Unit,
    progress: @Composable () -> Unit,
    ask: @Composable () -> Unit,
    /** Says the finished practice didn't go through. */
    failure: (@Composable () -> Unit)? = null,
) {
    val isAnswering = shown.isLive && shown.turn.move !is GuideMove.GuideLookValue
    val help = rememberIdleHelp(shown, isAnswering)
    val verdict = shown.verdict
    val barKeys = remember { TaskBarKeys(mainButtons = true) }
    val answers = remember { BringIntoViewRequester() }
    val lit = remember { BringIntoViewRequester() }
    val canGoBack = shown.index > 0 || canLeaveBack

    RestingControl(shown, actions)
    KeyboardSound(step, shown)
    rememberAnswerSounds(
        verdict?.let { it != Verdict.Incorrect }.takeUnless { shown.isPast },
        shown.turn.id to shown.done.presses.size,
    )

    // Only a book's fold splits a turn: elsewhere one column reads it top to bottom, as on a phone.
    SpreadScreen(spreads = false) {
        TaskScaffold(
            onClose = onClose,
            modifier =
                Modifier.screenKeys { event ->
                    val pick = event.pressedKey.pickIndex()
                    when {
                        event.pressedKey == Key.Enter || event.pressedKey == Key.NumPadEnter -> barKeys.press(TaskBarKey.Main)
                        event.pressedKey == Key.DirectionLeft && canGoBack -> true.also { actions.back() }
                        event.pressedKey == Key.DirectionRight && shown.canGoOn -> true.also { actions.next() }
                        event.pressedKey == Key.Escape -> true.also { onClose() }
                        pick != null -> shown.openChoice(pick)?.let { id -> actions.change { it.press(id) } } != null
                        else -> false
                    }
                },
            title = { LessonTitle(title) },
            actions = menu,
            note = failure,
            bottomBar = {
                CompositionLocalProvider(LocalTaskBarKeys provides barKeys) {
                    TurnBar(shown, isAnswering, help, isSending, canGoBack, actions, ask)
                }
            },
            barBand = verdict?.let { { TurnVerdict(shown, it) } },
            barTone = verdict?.tone,
            barArrives = !shown.isPast,
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding)) {
                progress()
                TurnPages(
                    shown,
                    lit,
                    answers,
                    canGoBack,
                    barHeight = padding.calculateBottomPadding(),
                    actions,
                    showMe = help == IdleHelp.Show,
                    words = { TurnWords(shown) },
                    answer = {
                        if (shown.turn.asksInBar && answersOnPage()) {
                            Box(Modifier.bringIntoViewRequester(answers).padding(bottom = PAGE_ROOM)) {
                                GuideAnswer(shown, isNudged = help != IdleHelp.None, actions)
                            }
                        }
                    },
                    drawing = { between ->
                        val isNudged = help != IdleHelp.None
                        val taps = shown.taps(isNudged, actions)
                        val tool = @Composable { tool: GuideTool ->
                            val free = if (shown.isWholeTool) PracticeWork(draft, actions::edit) else null
                            ToolBlock(tool, step, shown.control(actions), taps, free, navigator)
                        }
                        val picture = @Composable { StepPicture(step, PictureFrame.Question) }
                        GuideScene(shown.progress.scene.take(shown.drawn), taps, tool, picture, later = shown.later)
                        between()
                        // Under the answers, so they hold still when a press adds to the drawing.
                        GuideScene(
                            shown.added,
                            taps,
                            tool,
                            picture,
                            modifier = Modifier.bringIntoViewRequester(lit).padding(bottom = PAGE_ROOM),
                        )
                    },
                )
            }
        }
    }
}

/** How much of the drawing the turn opens with; the rest is what a press adds. */
private val GuidedTurn.drawn: Int get() = turn.scene.size
private val GuidedTurn.added: List<GuideBlock> get() = progress.scene.drop(drawn)

private val GuidedTurn.isWholeTool: Boolean get() = turn.move is GuideMove.GuideWholeToolValue

/** Arrows and swipes pass a finished turn, but only its button leaves the practice. */
private val GuidedTurn.canGoOn: Boolean get() = (isPast || progress.isDone) && (!isLast || isReviewing)

private fun GuidedTurn.openChoice(index: Int): String? {
    val ids =
        when (val move = turn.move) {
            is GuideMove.GuidePickValue -> move.value.options.map { it.id }
            is GuideMove.GuideBuildValue -> move.value.pieces.map { it.id }
            else -> return null
        }
    return ids.getOrNull(index)?.takeIf { isLive && it !in progress.struck && it !in progress.placed }
}

/** Looking, and a tool that's free to use, have nothing to be right about. */
private val GuidedTurn.verdict: Verdict?
    get() =
        when {
            progress.missed -> Verdict.Incorrect
            !progress.isDone || turn.move is GuideMove.GuideLookValue || isWholeTool -> null
            done.shown -> Verdict.Guess
            else -> Verdict.Correct
        }

private fun GuidedTurn.taps(
    isNudged: Boolean,
    actions: GuideActions,
): BlockTaps {
    val move = (turn.move as? GuideMove.GuideTapValue)?.value ?: return BlockTaps()
    return BlockTaps(
        names = move.places.associate { it.id to it.text },
        found = progress.placed,
        wrong = done.presses.lastOrNull().takeIf { progress.missed },
        isLive = isLive,
        isNudged = isNudged,
        presses = done.presses.size,
        onTap = { id -> actions.change { it.press(id) } },
    )
}

private fun GuidedTurn.control(actions: GuideActions): ToolControl? {
    val move = (turn.move as? GuideMove.GuideSetValue)?.value ?: return null
    return ToolControl(
        move.control,
        position = (done.presses.lastOrNull() ?: typing).toDoubleOrNull(),
        isLive = isLive,
        onMove = { position -> actions.change(waits = true) { it.type(position.asPress()) } },
    )
}

/** Long enough that passing over the right place isn't stopping there. */
private const val REST_MILLIS = 450L

/** A control is done when it rests where the turn asks. Anywhere else is still on the way. */
@Composable
private fun RestingControl(
    shown: GuidedTurn,
    actions: GuideActions,
) {
    val move = (shown.turn.move as? GuideMove.GuideSetValue)?.value
    val isThere = shown.isLive && move != null && shown.typing.toDoubleOrNull()?.let(move::reaches) == true
    LaunchedEffect(shown.turn.id, shown.typing, isThere) {
        if (!isThere) return@LaunchedEffect
        delay(REST_MILLIS)
        actions.change { it.press(shown.typing) }
    }
}

private enum class IdleHelp { None, Nudge, Show }

/** A learner who stops sees what's live move once, then the app offers to do the turn. */
@Composable
private fun rememberIdleHelp(
    shown: GuidedTurn,
    isWaiting: Boolean,
): IdleHelp {
    val since = Triple(shown.turn.id, shown.done.presses.size, shown.typing)
    val help: GuideHelp = shown.guide.help
    var idle by remember(since, isWaiting) { mutableStateOf(IdleHelp.None) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(since, isWaiting, lifecycle) {
        if (!isWaiting) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            if (idle == IdleHelp.Show) return@repeatOnLifecycle
            delay(help.nudgeAfterMs.milliseconds)
            idle = IdleHelp.Nudge
            delay((help.showAfterMs - help.nudgeAfterMs).milliseconds)
            idle = IdleHelp.Show
        }
    }
    return idle
}

/** The words over the drawing: what's told, and what's asked when the drawing itself answers it. */
@Composable
private fun TurnWords(shown: GuidedTurn) {
    val tell = shown.turn.tell
    val ask = shown.turn.ask?.takeUnless { shown.turn.asksInBar }
    if (tell == null && ask == null) return

    // With nothing drawn, the words are the whole screen, so they're set as large as a drawing's own.
    val isAlone = shown.turn.scene.isEmpty() && shown.turn.move is GuideMove.GuideLookValue
    val style =
        if (isAlone) {
            MaterialTheme.typography.headlineSmall.copy(
                fontWeight = FontWeight.Medium,
            )
        } else {
            MaterialTheme.zoonkType.lessonText
        }

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (shown.index == 0 && shown.turn.move is GuideMove.GuideLookValue) Eyebrow(stringResource(R.string.player_in_practice))
        tell?.let { RichText(it, style = style) }
        ask?.let { QuestionTitle(it) }
    }
}

@Composable
private fun TurnVerdict(
    shown: GuidedTurn,
    verdict: Verdict,
) {
    // A second miss can say the same as the first: a new band is read out again.
    key(shown.turn.id, shown.done.presses.size) {
        VerdictBar(verdict.tone) {
            VerdictHeader(stringResource(verdict.label))
            if (shown.done.shown && !answersOnPage()) GivenAnswer(shown.turn.move)
            shown.progress.line?.let { VerdictReason(it) }
        }
    }
}

/** On a phone the answers leave with the question, so one the app gave is named. Code is read where its gap was. */
@Composable
private fun GivenAnswer(move: GuideMove) {
    val style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.SemiBold)
    val modifier = Modifier.padding(top = 8.dp)
    when (move) {
        is GuideMove.GuidePickValue -> {
            val right = move.value.options.find { it.isCorrect } ?: return
            if (!move.value.isCode) RichInlineText(right.text, modifier, style = style)
        }

        is GuideMove.GuideTypeValue -> {
            val (value, unit) = move.value.accepts.value to move.value.unit
            // Every decimal of it, so it reads the same as in the reason under it.
            val digits = maxOf(displayDigits(value, unit), writtenFractionDigits(value))
            Text(formatAmount(value, currentLocale(), unit, maximumFractionDigits = digits), modifier, style = style)
        }

        else -> {}
    }
}

/**
 * Under the drawing where the screen is wide, or so short (a phone on its side, very large text) that answers in the bar would
 * leave the drawing no room, and at the top of a book's second page, where the eye goes from the first.
 */
@Composable
private fun answersOnPage(): Boolean {
    val height = LocalWindowInfo.current.containerSize.height
    return isWideBar() || spreadShows() || with(LocalDensity.current) { height.toDp() / fontScale } < SHORT_SCREEN
}

private val SHORT_SCREEN = 416.dp

/** On a phone the answers sit in the bar, and what comes next takes their place. */
@Composable
private fun TurnBar(
    shown: GuidedTurn,
    isAnswering: Boolean,
    help: IdleHelp,
    isSending: Boolean,
    canGoBack: Boolean,
    actions: GuideActions,
    ask: @Composable () -> Unit,
) {
    val onPage = answersOnPage()
    TaskActionBar {
        if (isAnswering && !onPage) {
            if (shown.turn.asksInBar) GuideAnswer(shown, isNudged = help != IdleHelp.None, actions)
            return@TaskActionBar
        }
        TaskActions(
            back = {
                OutlinedIconButton(onClick = actions::back, enabled = canGoBack && !isSending) {
                    Icon(painterResource(R.drawable.ic_chevron_left), stringResource(R.string.player_previous_screen))
                }
            },
            ask = ask,
        ) { main -> Forward(shown, isSending, actions, main) }
    }
}

@Composable
private fun Forward(
    shown: GuidedTurn,
    isSending: Boolean,
    actions: GuideActions,
    modifier: Modifier,
) {
    val press = (shown.turn.move as? GuideMove.GuideLookValue)?.value?.press?.takeIf { shown.isLive }
    val (label, icon) =
        when (press) {
            GuideLook.Press.LISTEN -> R.string.player_listen to R.drawable.ic_volume_up
            GuideLook.Press.RUN -> R.string.activities_code_run to R.drawable.ic_play_arrow
            else -> R.string.player_action_continue to null
        }
    Button(
        onClick = { if (icon == null) actions.next() else actions.change { it.press(requireNotNull(press).value) } },
        modifier = modifier,
        enabled = icon != null || shown.isPast || shown.progress.isDone,
        busy = isSending,
        leadingIcon = icon?.let { { ButtonIcon(it) } },
        trailingIcon = if (icon == null) enterHint() else null,
    ) { Text(stringResource(label)) }
}

private const val SWIPE_DISTANCE = 96f
private val PAGE_ROOM = 16.dp

/** One column, or, across a book's fold, the drawing on one page and its words and answers on the other. */
@Composable
private fun TurnPages(
    shown: GuidedTurn,
    /** What a press lit or added, or the space a turn asks about. */
    lit: BringIntoViewRequester,
    /** Where the answers are when they sit under the drawing. */
    answers: BringIntoViewRequester,
    canGoBack: Boolean,
    barHeight: Dp,
    actions: GuideActions,
    showMe: Boolean,
    words: @Composable () -> Unit,
    /** Drawn here unless the bar has it. */
    answer: @Composable () -> Unit,
    /** Takes what goes between the drawing and what a press adds to it. */
    drawing: @Composable (between: @Composable () -> Unit) -> Unit,
) {
    val scroll = rememberScrollState()
    val wordsScroll = rememberScrollState()
    var span by remember { mutableStateOf<PageSpan?>(null) }
    val direction = LocalLayoutDirection.current
    val turn by rememberUpdatedState(shown)
    TrackBarEdge(scroll)

    LaunchedEffect(shown.turn.id) {
        scroll.scrollTo(0)
        wordsScroll.scrollTo(0)
    }
    LaunchedEffect(shown.turn.id, shown.done.presses.size, barHeight) {
        val isUntouched = turn.done.presses.isEmpty()
        // With no sentence to read first, what the turn asks about is in sight from the start.
        if (turn.isPast || (isUntouched && turn.turn.tell != null)) return@LaunchedEffect
        withFrameNanos { }
        // The verdict's band can cover the answers, and what a press adds sits under them.
        val showsAnswers = turn.turn.asksInBar
        if (showsAnswers && turn.progress.isDone && turn.added.isNotEmpty()) answers.bringIntoView()
        lit.bringIntoView()
        if (showsAnswers && (turn.isLive || turn.added.isEmpty())) answers.bringIntoView()
    }

    BoxWithConstraints(
        Modifier.fillMaxSize().onPageSpan { span = it }.pointerInput(canGoBack) {
            var travelled = 0f
            detectHorizontalDragGestures(
                onDragStart = { travelled = 0f },
                onHorizontalDrag = { _, amount -> travelled += amount },
                onDragEnd = {
                    val forward = if (direction == LayoutDirection.Rtl) travelled > 0 else travelled < 0
                    if (abs(travelled) <= SWIPE_DISTANCE * density) return@detectHorizontalDragGestures
                    if (forward && turn.canGoOn) actions.next()
                    if (!forward && canGoBack) actions.back()
                },
            )
        },
    ) {
        val fold = spreadFold(maxWidth, span)
        CompositionLocalProvider(LocalLitPart provides lit.takeIf { shown.added.isEmpty() }) {
            if (fold == null) {
                TurnColumn(Modifier.fillMaxSize(), Alignment.CenterHorizontally, scroll, shown.turn.id) {
                    words()
                    drawing(answer)
                    if (showMe) Spacer(Modifier.height(SHOW_ME_ROOM))
                }
            } else {
                val page = Modifier.semantics { isTraversalGroup = true }
                val hasDrawing = shown.drawn > 0 || shown.later.any { it.isNotEmpty() }
                TurnColumn(
                    page.width(fold.start).fillMaxHeight(),
                    Alignment.End,
                    scroll,
                    focusOn = null,
                ) {
                    if (hasDrawing) drawing {} else words()
                }
                // The page starts after the fold: one that spans the window hides the other from TalkBack.
                TurnColumn(Modifier.fillMaxSize().padding(start = fold.end).then(page), Alignment.Start, wordsScroll, shown.turn.id) {
                    if (hasDrawing) words()
                    answer()
                }
            }
        }
        if (showMe) {
            OutlinedButton(
                onClick = { actions.change { it.showMe() } },
                modifier = Modifier.align(Alignment.BottomEnd).padding(horizontal = pageMargin(), vertical = PAGE_ROOM),
                colors =
                    ButtonDefaults.outlinedButtonColors(
                        containerColor = MaterialTheme.colorScheme.surface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    ),
            ) { Text(stringResource(R.string.player_show_me)) }
        }
    }
}

private val SHOW_ME_ROOM = 56.dp

@Composable
private fun TurnColumn(
    modifier: Modifier,
    align: Alignment.Horizontal,
    scroll: ScrollState,
    focusOn: Any?,
    content: @Composable () -> Unit,
) {
    Column(
        modifier
            .verticalScroll(scroll)
            .then(if (focusOn == null) Modifier else Modifier.focusOnShow(focusOn))
            .padding(vertical = PAGE_ROOM)
            .wrapContentWidth(align)
            .taskColumn(),
        verticalArrangement = Arrangement.spacedBy(COLUMN_SPACING),
    ) { content() }
}
