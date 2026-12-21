package com.zoonk.android.ui.scaffold

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.ICON_BUTTON_BLANK
import com.zoonk.android.ui.components.LocalBarEndBlank
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SnackbarHost
import com.zoonk.android.ui.components.TASK_COLUMN_WIDTH
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.WithStatusAction
import com.zoonk.android.ui.components.isWideBar
import com.zoonk.android.ui.theme.TextStartsOnLayoutStart

/** What leaving a task asks first when it would leave unsent work behind, in the screen's own words. */
data class TaskExitConfirmation(
    val title: String,
    val description: String,
    val confirm: String,
    val cancel: String,
)

/**
 * What a task shows beside it where there's room (main's task aside): a rail the window's height
 * behind a hairline, [title] level with the task's top bar and [footer] with its bottom bar. [half]
 * gives a long passage half the window.
 */
class TaskAside(
    val title: String? = null,
    val half: Boolean = false,
    val footer: (@Composable () -> Unit)? = null,
    val content: @Composable ColumnScope.() -> Unit,
)

/**
 * One bar either way, so what its [actions] opened stays open as the book folds. Across an unfolded
 * book's fold, or a spread's split on a wide window ([screenSplit]), the title sits beside the way
 * out, centered over the page before it, as main's title sits over the task's column; the actions
 * stay at the bar's end, past it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TaskTopBar(
    title: @Composable () -> Unit,
    actions: @Composable RowScope.() -> Unit,
    onClose: (() -> Unit)?,
    closeHint: String?,
    focus: TitleTarget,
    reserveActions: Boolean,
) {
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(Modifier.onPageSpan { span = it }) {
        CenteredTopBar(
            foldStart = if (passageBeside()) null else screenSplit(maxWidth, span)?.start,
            reserveActions = reserveActions,
            navigationIcon = {
                onClose?.let {
                    CloseButton(
                        onClick = it,
                        modifier =
                            Modifier
                                .offset(x = pageMargin() - ICON_BUTTON_BLANK - 5.dp)
                                .semantics { closeHint?.let { stateDescription = it } },
                    )
                }
            },
            title = {
                Box(Modifier.titleTarget(focus)) {
                    ProvideTextStyle(MaterialTheme.typography.titleSmall) { title() }
                }
            },
            actions = actions,
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CenteredTopBar(
    foldStart: Dp?,
    navigationIcon: @Composable () -> Unit,
    title: @Composable () -> Unit,
    actions: @Composable RowScope.() -> Unit,
    modifier: Modifier = Modifier,
    windowInsets: WindowInsets = TopAppBarDefaults.windowInsets,
    reserveActions: Boolean = false,
) {
    val margin = pageMargin()
    val spread = spreadShows()
    Surface(modifier = modifier, color = MaterialTheme.colorScheme.surface) {
        Layout(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .windowInsetsPadding(windowInsets)
                    .heightIn(min = TopAppBarDefaults.TopAppBarExpandedHeight),
            content = {
                Box { navigationIcon() }
                Box { title() }
                CompositionLocalProvider(LocalBarEndBlank provides ICON_BUTTON_BLANK) {
                    Row(Modifier.offset(x = ICON_BUTTON_BLANK - margin), verticalAlignment = Alignment.CenterVertically, content = actions)
                }
            },
        ) { (closeSlot, titleSlot, actionSlot), constraints ->
            val width = constraints.maxWidth
            val pageEnd = foldStart?.roundToPx() ?: width
            val pageStart = if (spread && foldStart != null) (pageEnd - TASK_COLUMN_WIDTH.roundToPx()).coerceAtLeast(0) else 0
            val page = pageEnd - pageStart
            val loose = constraints.copy(minWidth = 0, minHeight = 0)
            val close = closeSlot.measure(loose)
            val end = actionSlot.measure(loose.copy(maxWidth = width - close.width))
            val gap = 8.dp.roundToPx()
            // Hold the bookmark and menu's room while a lesson opens, as main does. Across a fold they're on the other page.
            val endRoom = maxOf(end.width, if (reserveActions) 2 * close.width else close.width)
            val side = if (foldStart != null) close.width else endRoom
            val middle = (page - 2 * (side + gap)).coerceAtLeast(0)
            // A title that fits sits on the page's middle; a longer one takes the room up to the buttons, cut to one line.
            val roomStart = if (foldStart != null) pageStart + side + gap else close.width + gap
            val roomEnd = if (foldStart != null) pageEnd - side - gap else width - endRoom - gap
            val label = titleSlot.measure(loose.copy(maxWidth = (roomEnd - roomStart).coerceAtLeast(0)))
            val labelX = if (label.width <= middle) pageStart + (page - label.width) / 2 else roomStart
            val height = maxOf(close.height, end.height, label.height)
            val barHeight = (height + 2 * gap).coerceIn(constraints.minHeight, constraints.maxHeight)
            layout(width, barHeight) {
                close.placeRelative(0, (barHeight - close.height) / 2)
                end.placeRelative(width - end.width, (barHeight - end.height) / 2)
                label.placeRelative(labelX, (barHeight - label.height) / 2)
            }
        }
    }
}

/** In a [TaskScaffold]'s slots, whether its aside shows beside the task; where it doesn't, the screen shows that content its own way. */
@Composable
fun taskAsideBeside(): Boolean = LocalTaskAsideBeside.current

private val LocalTaskAsideBeside = compositionLocalOf { false }

/**
 * A task's frame (main's `TaskFrame`): the whole window, leave at the top start, its title centered
 * with any actions at the end, one column, and its actions pinned to the bottom (a hairline over them only while the page goes on under them).
 * An [aside] shows beside the frame where there's room, the frame and its bars keeping to the rest.
 * With an [exitConfirmation], leaving (the close action or back) asks first. [closeHint] says what
 * closing does when it's more than leaving, as ending a practice that keeps its answers. A [lonePage]
 * task is one decision, such as a status or a gate: across an unfolded book's fold it keeps to the
 * page before it, its bars with it, and the page after it stays blank.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TaskScaffold(
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    title: @Composable () -> Unit = {},
    actions: @Composable RowScope.() -> Unit = {},
    exitConfirmation: TaskExitConfirmation? = null,
    closeHint: String? = null,
    bottomBar: (@Composable () -> Unit)? = null,
    /**
     * A status over [bottomBar] (what's saving, what didn't go through), shown just above it so the bar never moves. Content that
     * scrolls marks its viewport and holds the note at its end ([LocalBarNoteRoom]), for a note too tall to draw over it.
     */
    note: (@Composable () -> Unit)? = null,
    aside: TaskAside? = null,
    lonePage: Boolean = false,
    /** Hold two action slots while the lesson is opening. */
    reserveActions: Boolean = false,
    barBand: (@Composable () -> Unit)? = null,
    barTone: FeedbackTone? = null,
    barArrives: Boolean = false,
    showCloseButton: Boolean = true,
    content: @Composable (PaddingValues) -> Unit,
) {
    var isConfirmingExit by rememberSaveable { mutableStateOf(false) }
    val leave = { if (exitConfirmation == null) onClose() else isConfirmingExit = true }
    val focus = rememberTitleFocus()
    val noteRoom = rememberBarNoteRoom()

    BackHandler(enabled = exitConfirmation != null) { isConfirmingExit = true }

    val frame: @Composable (snackbars: Boolean) -> Unit = { snackbars ->
        WithStatusAction(enabled = bottomBar == null) { retry ->
            Scaffold(
                topBar = {
                    Box(
                        Modifier.pageBar(focus),
                    ) { TaskTopBar(title, actions, onClose = leave.takeIf { showCloseButton }, closeHint, focus.bar, reserveActions) }
                },
                bottomBar = {
                    // A verdict drawn in the page ([BottomBarBand]) still gets a bar when the task has no buttons left.
                    val bandOnly = LocalBarBandSlot.current?.band != null
                    (bottomBar ?: retry ?: NO_BUTTONS.takeIf { bandOnly })?.let {
                        TaskBottomBar(
                            it,
                            note.takeIf { bottomBar != null },
                            noteRoom,
                            barBand,
                            barTone,
                            barArrives,
                        )
                    }
                },
                snackbarHost = { if (snackbars) SnackbarHost(LocalSnackbarHostState.current) },
                content = { padding ->
                    // The note draws over the content just above the bar, so the content's end keeps its room clear.
                    val clear = padding.plusBottom(noteRoom.height)
                    CompositionLocalProvider(LocalTitleFocus provides focus, LocalBarNoteRoom provides noteRoom) { content(clear) }
                },
            )
        }
    }

    // The screen's modifier (focus, keys) and its frame stay in one place when an aside comes or goes, as it does across a fold.
    TextStartsOnLayoutStart {
        BottomBarBandSlot {
            TaskFrame(Modifier.pageFocus(focus).then(modifier), aside, lonePage, frame)
        }
    }

    if (exitConfirmation != null && isConfirmingExit) {
        AlertDialog(
            onDismissRequest = { isConfirmingExit = false },
            title = { Text(exitConfirmation.title) },
            text = { Text(exitConfirmation.description) },
            confirmButton = {
                TextButton(
                    onClick = {
                        isConfirmingExit = false
                        onClose()
                    },
                ) { Text(exitConfirmation.confirm) }
            },
            dismissButton = { TextButton(onClick = { isConfirmingExit = false }) { Text(exitConfirmation.cancel) } },
        )
    }
}

@Composable
private fun TaskAsideRail(aside: TaskAside) {
    val margin = pageMargin()
    // A footer's bar keeps clear of the bottom inset itself.
    val sides =
        if (aside.footer ==
            null
        ) {
            WindowInsetsSides.Vertical + WindowInsetsSides.End
        } else {
            WindowInsetsSides.Top + WindowInsetsSides.End
        }

    // The rail's own scroll tells its footer's bar, never the task's.
    ProvideBarEdge {
        Surface(color = MaterialTheme.colorScheme.background) {
            Row {
                VerticalDivider()
                Column(
                    Modifier
                        .fillMaxSize()
                        .windowInsetsPadding(WindowInsets.safeDrawing.only(sides))
                        .semantics { aside.title?.let { paneTitle = it } },
                ) {
                    aside.title?.let { title ->
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .heightIn(
                                    min = TopAppBarDefaults.TopAppBarExpandedHeight,
                                ).padding(horizontal = margin),
                            contentAlignment = Alignment.CenterStart,
                        ) { SectionHeader(title) }
                    }
                    Box(Modifier.weight(1f).fillMaxWidth()) {
                        Column(
                            Modifier
                                .fillMaxSize()
                                .verticalScroll(rememberBarScrollState())
                                .padding(horizontal = margin)
                                .padding(top = if (aside.title == null) margin else 0.dp, bottom = margin),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                            content = aside.content,
                        )
                        if (aside.footer != null) SnackbarHost(LocalSnackbarHostState.current, Modifier.align(Alignment.BottomCenter))
                    }
                    aside.footer?.let { TaskBottomBar(it) }
                }
            }
        }
    }
}

private val NO_BUTTONS: @Composable () -> Unit = {}

@Composable
private fun TaskBottomBar(
    content: @Composable () -> Unit,
    note: (@Composable () -> Unit)? = null,
    noteRoom: BarNoteRoom? = null,
    band: (@Composable () -> Unit)? = null,
    tone: FeedbackTone? = null,
    arrives: Boolean = false,
) {
    // Below a wide layout the bar keeps to the task's column, and so does its note; on one its buttons span the frame. A verdict's
    // band stays in the column at every width, so what it says starts on the question's edge, as main's does.
    BottomBar(
        note = note,
        columnWidth = if (isWideBar()) Dp.Unspecified else TASK_COLUMN_WIDTH,
        bandColumnWidth = TASK_COLUMN_WIDTH,
        columnAtStart = spreadShows(),
        noteRoom = noteRoom,
        band = band,
        tone = tone,
        arrives = arrives,
    ) { content() }
}

/** A task's frame beside its aside, or alone; on one page before a fold when [lonePage]. */
@Composable
private fun TaskFrame(
    modifier: Modifier,
    aside: TaskAside?,
    lonePage: Boolean,
    frame: @Composable (snackbars: Boolean) -> Unit,
) {
    Box(modifier) {
        PageWithSupportingPane(
            supportingPane = aside?.let { { TaskAsideRail(it) } },
            panesTouch = true,
            halfWidth = aside?.half == true,
        ) { beside ->
            // An aside's footer beside the task holds its actions, so the aside shows its snackbars over them.
            CompositionLocalProvider(LocalTaskAsideBeside provides beside) {
                if (lonePage) {
                    BeforeFold(Modifier.background(MaterialTheme.colorScheme.background)) { beforeFold ->
                        Box(beforeFold.fillMaxSize()) { frame(!beside || aside?.footer == null) }
                    }
                } else {
                    frame(!beside || aside?.footer == null)
                }
            }
        }
    }
}
