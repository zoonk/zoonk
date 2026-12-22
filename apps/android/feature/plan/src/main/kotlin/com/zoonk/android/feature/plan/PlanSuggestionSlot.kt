package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalAccessibilityManager
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.toNextLevel
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ForwardIcon
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionActions
import com.zoonk.android.ui.components.SuggestionFrame
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionResult
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.rememberMoveFocus
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanCertificates
import com.zoonk.api.models.PlanChange
import kotlinx.coroutines.delay

/** One thing to know or decide about the plan, in the order main's slot gives them. */
internal sealed interface SlotItem {
    val key: String

    data class Choice(
        val choice: ExamChoice,
    ) : SlotItem {
        override val key get() = "choice:${choice.group}"
    }

    data object CourseComplete : SlotItem {
        override val key = "courseComplete"
    }

    data object Finished : SlotItem {
        override val key = "finished"
    }
}

/** Main's `usePlanSuggestions`: a course's certificate before the end, the exam's choices, and a finished goal's way on. */
internal fun slotItems(
    page: PlanPageState,
    courseComplete: Boolean,
): List<SlotItem> {
    val finished = page.plan.state == Plan.State.FINISHED
    return buildList {
        if (!finished && courseComplete) add(SlotItem.CourseComplete)
        page.plan.examChoices
            .filter { it.subjects.isEmpty() }
            .forEach { add(SlotItem.Choice(it)) }
        if (finished) add(SlotItem.Finished)
    }
}

/** What a suggestion the learner answered changed, shown with its Undo for a moment; no change when it saved without one. */
internal class SlotResult(
    val item: SlotItem,
    val change: PlanChange?,
)

/**
 * Main's `PlanSuggestionProvider`, kept above the slot: a resized window swaps its line for its
 * panel, and both show this one state.
 */
@Stable
internal class SlotState(
    position: Int = 0,
    dismissed: List<String> = emptyList(),
    private val visit: Visit = Visit(),
) {
    private val shownResult = visit.outcome<SlotResult>()
    private val failure = visit.outcome<String>()

    var position by mutableIntStateOf(position)

    /** Keys put off with Not now until the Plan is opened again. */
    var dismissed by mutableStateOf(dismissed)

    /** What the slot's save did, on the Plan's visit that asked. */
    var result: SlotResult?
        get() = shownResult.value
        set(value) = if (value == null) shownResult.clear() else shownResult.send(visit.number, value)

    /** The key of the item whose change didn't save, on the Plan's visit that asked. */
    var failed: String?
        get() = failure.value
        set(value) = if (value == null) failure.clear() else failure.send(visit.number, value)

    /** The result shows until it's undone. */
    fun answered(edits: PlanEdits): SlotResult? = result?.takeIf { result -> result.change?.let { edits.changes[it.id]?.undone } != true }

    /** What one item asked, which paging away drops, as main's items keyed by their key do. */
    fun resetItem() {
        failed = null
    }
}

/** What the slot reads beside the plan: a finished goal's start of its next level, and the certificates it earned. */
internal class SlotHost(
    val nextLevel: NextLevelStart = NextLevelStart.Idle,
    val onKeepGoing: (NextLevel) -> Unit = {},
    val certificates: PlanCertificates? = null,
    val claimingCertificate: Boolean = false,
    val claimFailed: Boolean = false,
    val onCertificate: () -> Unit = {},
)

/** Where the slot moves a keyboard's or screen reader's focus once the control they used gives way, as main's does. */
@Stable
internal class SlotFocus {
    val suggestion = FocusRequester()

    /** Focus is on the slot, which keeps its result up. */
    var focused by mutableStateOf(false)

    /** The control used takes the item shown with it, so focus moves to the one shown next. */
    var next = false
}

/** What every item reads and does, as main's `usePlanSuggestionSlot`. */
internal class Slot(
    val page: PlanPageState,
    val edits: PlanEdits,
    val links: PlanLinks,
    val host: SlotHost,
    val state: SlotState,
    val layout: SuggestionLayout,
    val focus: SlotFocus,
    /** The options ticked of each exam choice by its group, from above the panes. */
    val examPicks: Map<String, MutableState<List<String>>>,
) {
    val answered: SlotResult? get() = state.answered(edits)

    fun answer(item: SlotItem): SlotResult? = answered?.takeIf { it.item.key == item.key }

    /** Paging keeps focus on the pager. */
    fun showNext(
        index: Int,
        count: Int,
    ) {
        leave()
        focus.next = false
        state.position = (index + 1) % count
    }

    fun dismiss(item: SlotItem) {
        leave()
        focus.next = true
        state.dismissed += item.key
    }

    /** Saves [operations] from [item], whose answer then shows with Undo. */
    fun apply(
        item: SlotItem,
        operations: List<PlanOp>,
    ) {
        state.failed = null
        edits.change(PlanPart.Suggestion, operations, PlanAsker.Suggestion(item))
    }

    private fun leave() {
        state.resetItem()
    }
}

/** The items to page through, without those put off with Not now. */
@Composable
private fun slotItemsLeft(
    page: PlanPageState,
    host: SlotHost,
    state: SlotState,
): List<SlotItem> {
    val courseComplete =
        host.certificates
            ?.unclaimed
            .orEmpty()
            .isNotEmpty()
    return slotItems(page, courseComplete).filter { it.key !in state.dismissed }
}

/** Whether the slot shows anything, so a page leaves no room for it when it doesn't. */
@Composable
internal fun hasSlotItem(
    page: PlanPageState,
    edits: PlanEdits,
    host: SlotHost,
    state: SlotState,
): Boolean = state.answered(edits) != null || slotItemsLeft(page, host, state).isNotEmpty()

/**
 * Main's suggestion slot: one item at a time with a pager, as a line on narrow pages and a panel
 * beside the page. An answer that changes the plan shows what it did, with Undo, for a moment.
 */
@Composable
internal fun PlanSuggestionSlot(
    page: PlanPageState,
    edits: PlanEdits,
    links: PlanLinks,
    layout: SuggestionLayout,
    modifier: Modifier = Modifier,
    host: SlotHost = SlotHost(),
    state: SlotState = remember { SlotState() },
    examPicks: Map<String, MutableState<List<String>>> = emptyMap(),
) {
    val items = slotItemsLeft(page, host, state)
    val focus = remember { SlotFocus() }
    val slot = Slot(page, edits, links, host, state, layout, focus, examPicks)
    val answered = slot.answered
    val index = state.position.coerceIn(0, (items.size - 1).coerceAtLeast(0))
    val item = answered?.item ?: items.getOrNull(index)
    val moveFocus = rememberMoveFocus()
    val timeout =
        LocalAccessibilityManager.current?.calculateRecommendedTimeoutMillis(RESULT_MILLIS, containsControls = true) ?: RESULT_MILLIS
    val undo = answered?.change?.let { edits.changes[it.id] }
    val holding by rememberUpdatedState(focus.focused || undo?.undoing == true || undo?.undoFailed == true)

    LaunchedEffect(item?.key, answered == null) {
        if (focus.next) {
            focus.next = false
            if (item != null) moveFocus(focus.suggestion)
        }
    }

    // The result stays a moment with its Undo, longer while focus is on the slot or Undo is saving or didn't save.
    LaunchedEffect(answered) {
        if (answered == null) return@LaunchedEffect
        do delay(timeout) while (holding)
        state.result = null
    }

    if (item == null) return

    val pager: (@Composable (Modifier) -> Unit)? =
        if (items.size > 1) {
            { SlotPager(items.size - 1, hidden = answered != null, it) { slot.showNext(index, items.size) } }
        } else {
            null
        }
    val suggestion: @Composable () -> Unit = {
        Box(Modifier.focusRequester(focus.suggestion)) {
            key(item.key) { SlotSuggestion(item, slot) }
        }
    }

    Column(modifier.onFocusChanged { focus.focused = it.hasFocus }.semantics { isTraversalGroup = true }) {
        if (layout == SuggestionLayout.Panel) {
            // The panel's pager heads it, so paging never moves it under the finger.
            SuggestionFrame(head = pager?.let { { it(Modifier.padding(top = 4.dp, end = 12.dp)) } }, content = suggestion)
        } else {
            suggestion()
            pager?.invoke(Modifier)
        }
    }
}

@Composable
private fun SlotSuggestion(
    item: SlotItem,
    slot: Slot,
) {
    val layout = slot.layout
    when (item) {
        is SlotItem.Choice -> {
            val edits = slot.edits
            ExamChoiceSuggestion(
                choice = item.choice,
                layout = layout,
                failed = edits.hasFailed(PlanPart.ExamChoices),
                pending = edits.isPending(PlanPart.ExamChoices),
                saving = edits.askedExamChoice(item.choice.group) != null,
                answer = slot.shownAnswer(item),
                onChoose = { subjects -> edits.chooseExamOption(item.choice.group, subjects, PlanAsker.SuggestedChoice(item)) },
                picks = slot.examPicks[item.choice.group] ?: rememberExamChoicePicks(item.choice),
            )
        }

        SlotItem.CourseComplete -> {
            CourseCompleteSuggestion(slot)
        }

        SlotItem.Finished -> {
            StudyNextSuggestion(
                slot.page.plan.next
                    ?.toNextLevel(),
                slot,
            )
        }
    }
}

/** [hidden] while a result shows: it keeps its place, so the result doesn't move. */
@Composable
private fun SlotPager(
    more: Int,
    hidden: Boolean,
    modifier: Modifier,
    onNext: () -> Unit,
) {
    Box(
        modifier = modifier.fillMaxWidth().then(if (hidden) Modifier.reservesRoom() else Modifier),
        contentAlignment = Alignment.CenterEnd,
    ) {
        TextButton(
            onClick = onNext,
            enabled = !hidden,
            colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
            size = ButtonSize.Small,
            edge = ButtonEdge.End,
            trailingIcon = ForwardIcon,
        ) {
            Text(pluralStringResource(R.plurals.plan_suggestion_more, more, more))
        }
    }
}

/**
 * What an answer did, with its Undo, as main's `SuggestionResult` and `SlotUndo`: beside Undo it
 * says when Undo didn't save. A line has no room beside it, so there that takes the place of [text].
 */
internal class SlotAnswer(
    val text: String,
    private val change: PlanChange?,
    private val edits: PlanEdits,
    private val onUndo: () -> Unit,
) {
    private val tracked: EditorChange? get() = change?.let { edits.changes[it.id] }

    /** Undo didn't save: a line reads the save error in place of [text], with no done mark. */
    val failed: Boolean get() = tracked?.undoFailed == true

    @Composable
    fun Undo() {
        val change = change?.takeIf { it.canUndo && tracked?.undoRefused != true } ?: return
        val action = planNoticeActions(failed = failed, canUndo = true).first()
        SuggestionAction(
            text = stringResource(action.label),
            onClick = {
                onUndo()
                edits.undo(change)
            },
            busy = tracked?.undoing == true,
            secondary = true,
            leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
        )
    }

    /** The answer in a panel or sheet. */
    @Composable
    fun Result() {
        SuggestionResult(text)
        if (failed) SuggestionSaveError(stringResource(R.string.plan_undo_failed))
        if (tracked?.undoRefused == true) UndoRefusedText()
        SuggestionActions { Undo() }
    }
}

/** [item]'s answer while it shows; an Undo that saves moves focus to what the slot shows next. */
@Composable
internal fun Slot.shownAnswer(item: SlotItem): SlotAnswer? {
    val answer = answer(item) ?: return null
    val text = answer.change?.let { planChangeSentence(it) } ?: stringResource(R.string.plan_updated_sentence)
    return SlotAnswer(text, answer.change, edits) { focus.next = true }
}

private const val RESULT_MILLIS = 8_000L
