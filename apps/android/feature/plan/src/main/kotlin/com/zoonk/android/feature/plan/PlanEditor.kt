package com.zoonk.android.feature.plan

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogWindowProvider
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.FullScreenDialog
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.SettingValue
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.controlInk
import com.zoonk.android.ui.components.iconButtonEdge
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.scaffold.CloseButton
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.PathBase
import com.zoonk.api.models.PathChangeResult
import com.zoonk.api.models.PathPlanChangeDecisionInput
import com.zoonk.api.models.PathPlanChangePreview
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.PlanTool
import com.zoonk.api.models.ReadingScript
import java.io.Serializable
import java.util.UUID

/**
 * What the editor's parts save through, what each asked for while it saves, and which failed, and
 * the sheets the editor opens.
 */
@Immutable
internal data class PlanEdits(
    val pending: Set<PlanPart> = emptySet(),
    val asked: Map<PlanPart, List<PlanOp>> = emptyMap(),
    val failed: Set<PlanPart> = emptySet(),
    val latest: EditorChange? = null,
    val changes: Map<UUID, EditorChange> = emptyMap(),
    /** Saves a part's operations; what its answer does is the asker's (null: nothing besides the plan). */
    val change: (PlanPart, List<PlanOp>, PlanAsker?) -> Unit = { _, _, _ -> },
    val decideProposal: (PlanChange, PathPlanChangeDecisionInput.Status) -> Unit = { _, _ -> },
    val undo: (PlanChange) -> Unit = {},
    val setRegion: (String?) -> Unit = {},
    val setReadingScript: (language: String, ReadingScript) -> Unit = { _, _ -> },
    val setContentCountry: (String) -> Unit = {},
    val setAudience: (String) -> Unit = {},
    val retryAudienceRebuild: () -> Unit = {},
    val retryCountryRebuild: () -> Unit = {},
    val chooseFocus: () -> Unit = {},
    val chooseExamOption: (group: String, subjects: List<String>, PlanAsker?) -> Unit = { _, _, _ -> },
    val chooseTools: (ToolAnswer, PlanAsker?) -> Unit = { _, _ -> },
    val setupLessons: ContentWritingWait? = null,
    val preview: suspend (List<PlanOp>) -> PathPlanChangePreview? = { null },
    val basesAdvice: BasesAdviceAsk? = null,
    val askBasesAdvice: (Plan) -> Unit = {},
    val sheetAnswers: Map<UUID, PathChangeResult?> = emptyMap(),
    val sheetRefusals: Set<UUID> = emptySet(),
    /** What the saves asked from here lead to, which the screen acts on. */
    val outcomes: PlanOutcomes = PlanOutcomes(),
    /** The skipped rows on their way back to the path, and the one whose Add back didn't save. */
    val addingBack: Set<String> = emptySet(),
    val addBackFailure: String? = null,
    val addBack: (String) -> Unit = {},
) {
    fun isPending(part: PlanPart) = part in pending

    fun hasFailed(part: PlanPart) = part in failed

    /** What a sheet [opening]'s save answered; null until it did, or when it didn't save. */
    fun sheetAnswer(opening: UUID): PathChangeResult? = sheetAnswers[opening]

    /** The change [opening]'s save applied, with its Undo, while it's this editor opening's. */
    fun sheetApplied(opening: UUID): EditorChange? =
        sheetAnswer(opening)?.takeIf { it.status == PathChangeResult.Status.APPLIED }?.change?.let { changes[it.id] }

    /**
     * Whether [opening]'s save was kept with no change to show: a plan not built yet keeps it for when it is,
     * and removing a focus that moves no lesson saves only the focus.
     */
    fun sheetKept(opening: UUID) = sheetAnswer(opening)?.let { it.status == PathChangeResult.Status.APPLIED && it.change == null } == true

    /** Whether the plan refused [opening]'s save because it changed while the sheet was open; the plan shown is the new one. */
    fun sheetRefused(opening: UUID) = opening in sheetRefusals

    /** Whether [opening]'s save didn't, and [part] hasn't saved again since. */
    fun sheetFailed(
        part: PlanPart,
        opening: UUID,
    ) = hasFailed(part) && opening in sheetAnswers && sheetAnswers[opening] == null

    fun asked(part: PlanPart): List<PlanOp> = asked[part].orEmpty()

    /** The options [group]'s save is asking for, while it saves. */
    fun askedExamChoice(group: String): PlanOp.ExamChoice? =
        asked(PlanPart.ExamChoices).filterIsInstance<PlanOp.ExamChoice>().firstOrNull { it.group == group }
}

/** What the editor shows that isn't saved, kept above its sheet or panel, which turning a phone swaps. */
@Stable
internal class EditorDrafts(
    datePicking: Boolean = false,
    bases: BasesDraft? = null,
    tool: ToolDraft? = null,
    picking: PlanPicker? = null,
    countryAsked: CountryAsked? = null,
    audienceAsked: AudienceAsked? = null,
) {
    var datePicking by mutableStateOf(datePicking)

    /** The language's or content country's picker while it's open. */
    var picking by mutableStateOf(picking)

    /** The new content country while the learner is asked to confirm it. */
    var countryAsked by mutableStateOf(countryAsked)

    var audienceAsked by mutableStateOf(audienceAsked)

    /** The prerequisites' sheet while it's open. */
    var bases by mutableStateOf(bases)

    /** A tool's sheet while it's open. */
    var tool by mutableStateOf(tool)

    companion object {
        val Saver =
            listSaver<EditorDrafts, Any?>(
                save = { listOf(it.datePicking, it.bases, it.tool, it.picking, it.countryAsked, it.audienceAsked) },
                restore = {
                    EditorDrafts(
                        it[0] as Boolean,
                        it[1] as BasesDraft?,
                        it[2] as ToolDraft?,
                        it[3] as PlanPicker?,
                        it[4] as CountryAsked?,
                        it[5] as AudienceAsked?,
                    )
                },
            )
    }
}

internal enum class PlanPicker { Variety, Country }

/** [sent] once the learner confirmed it, so only that save's failure closes the question. */
internal data class CountryAsked(
    val code: String,
    val name: String,
    val sent: Boolean = false,
) : Serializable

internal data class AudienceAsked(
    val audience: String,
    val sent: Boolean = false,
) : Serializable

/** The choices not saved yet, by skill; [opening] tells this opening's save from an earlier one's. */
internal data class BasesDraft(
    val choices: Map<UUID, PathBase.Choice> = emptyMap(),
    val opening: UUID = UUID.randomUUID(),
) : Serializable

/** [choice] and [system] start as the tool's current answer; [opening] tells this opening's save from an earlier one's. */
internal data class ToolDraft(
    val name: String,
    val choice: PlanTool.Choice?,
    val system: PlanTool.System?,
    val opening: UUID = UUID.randomUUID(),
) : Serializable

/**
 * The learner's adjustments, as main's `PlanEditor`: a bottom sheet on a phone, and from a medium
 * window a side panel, so the page re-plans visibly beside it. [section] is brought into view on
 * opening.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PlanEditor(
    page: PlanEditorState,
    edits: PlanEdits,
    section: PlanSection?,
    onDismiss: () -> Unit,
) {
    val wide = windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND)
    val drafts = rememberSaveable(saver = EditorDrafts.Saver) { EditorDrafts() }

    // Each picker is its own asker inside the editor: closing one drops what it's owed.
    VisitOf(edits.outcomes.editor)
    if (drafts.picking == PlanPicker.Variety) VisitOf(edits.outcomes.varietyPicker)
    if (drafts.picking == PlanPicker.Country) VisitOf(edits.outcomes.countryPicker)
    ActOn(edits.outcomes.regionSaved) { drafts.picking = null }
    ActOn(edits.outcomes.countrySaved) {
        drafts.countryAsked = null
        drafts.picking = null
    }
    ActOn(edits.outcomes.audienceSaved) { drafts.audienceAsked = null }

    if (wide) {
        SidePanel(onDismiss) { PlanEditorBody(page, edits, section, onClose = onDismiss, drafts = drafts, panel = true) }
    } else {
        val title = stringResource(R.string.plan_adjust_plan)
        ModalBottomSheet(
            onDismissRequest = onDismiss,
            modifier = Modifier.semantics { paneTitle = title },
            sheetState = rememberExpandedBottomSheetState(),
        ) {
            PlanEditorBody(page, edits, section, onClose = onDismiss, drafts = drafts)
        }
    }
}

/**
 * [onClose] is the close button in its title's row. The latest change shows at the foot on every width, as main's.
 * The panel fills the window, while a short sheet stops at its last setting.
 */
@Composable
internal fun ColumnScope.PlanEditorBody(
    page: PlanEditorState,
    edits: PlanEdits,
    section: PlanSection? = null,
    onClose: (() -> Unit)? = null,
    drafts: EditorDrafts = remember { EditorDrafts() },
    panel: Boolean = false,
) {
    val requesters = remember { PlanSection.entries.associateWith { BringIntoViewRequester() } }

    fun Modifier.section(section: PlanSection) = bringIntoViewRequester(requesters.getValue(section))

    LaunchedEffect(section) { section?.let { requesters.getValue(it).bringIntoView() } }

    Row(
        modifier = Modifier.padding(start = SHEET_MARGIN, end = SHEET_MARGIN, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = stringResource(R.string.plan_adjust_plan),
            modifier = Modifier.weight(1f).semantics { heading() },
            style = MaterialTheme.zoonkType.sheetTitle,
        )
        edits.latest?.takeIf { it.canUndo && !it.undone }?.let { latest ->
            val description = planChangeSentence(latest.change)
            val undo = stringResource(R.string.plan_undo)
            OutlinedIconButton(
                modifier =
                    Modifier.padding(end = 12.dp).semantics {
                        contentDescription = undo
                        stateDescription = description
                    },
                busy = latest.undoing,
                onClick = { edits.undo(latest.change) },
            ) {
                ButtonIcon(R.drawable.ic_undo)
            }
        }
        onClose?.let {
            CloseButton(
                onClick = it,
                label = stringResource(R.string.plan_editor_close),
                modifier = Modifier.iconButtonEdge(ButtonEdge.End),
            )
        }
    }
    edits.latest?.let { latest ->
        val message = Modifier.padding(start = SHEET_MARGIN, end = SHEET_MARGIN, bottom = 8.dp)
        if (latest.undoFailed) {
            InlineFailure(stringResource(R.string.memory_undo_retry), message, politeness = LiveRegionMode.Assertive)
        }
        if (latest.undoRefused) UndoRefusedText(message)
    }
    EditorSettings(panel, edits) {
        PlanAimChoices(page, edits)
        PlanLanguageFocus(page, edits)
        if (page.isExam) {
            PlanExamSettings(page, edits, drafts) { Modifier.section(it) }
        } else {
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                PlanPractice(page, edits)
                ListDivider()
                PlanReview(page, edits)
            }
            if (studyParts.any(edits::hasFailed)) SaveFailedText()
        }
        PlanBases(page, edits, drafts)
        page.variety?.let { variety ->
            VarietyRow(
                variety,
                drafts,
                onPick = edits.setRegion,
                pending = edits.isPending(PlanPart.Region),
                failed = edits.hasFailed(PlanPart.Region),
                modifier = Modifier.section(PlanSection.Language).bleed(LIST_ITEM_INSET),
            )
        }
        page.targetLanguage?.takeIf { page.scriptChoices.isNotEmpty() }?.let { language ->
            ReadingScriptChoice(
                page.scriptChoices,
                page.readingScript,
                onPick = { edits.setReadingScript(language, it) },
                pending = edits.isPending(PlanPart.Script),
                failed = edits.hasFailed(PlanPart.Script),
            )
        }
        page.editableCountry?.let { country ->
            ContentCountryRow(
                page,
                country,
                drafts,
                onPick = edits.setContentCountry,
                pending = edits.isPending(PlanPart.Country),
                failed = edits.hasFailed(PlanPart.Country),
                modifier = Modifier.section(PlanSection.Country).bleed(LIST_ITEM_INSET),
            )
        }
        CountryFacts(page, Modifier.bleed(LIST_ITEM_INSET))
        page.audience?.let { audience -> PlanAudienceChoice(audience, edits, drafts, Modifier.section(PlanSection.Audience)) }
        PlanActivities(page, edits, Modifier.section(PlanSection.Practice))
        PlanTools(page, edits, drafts)
    }
}

@Composable
private fun ColumnScope.EditorSettings(
    panel: Boolean,
    edits: PlanEdits,
    content: @Composable ColumnScope.() -> Unit,
) {
    // Let the learner unfold more tools without a save or its note moving the settings.
    val density = LocalDensity.current
    var held by remember(density, LocalWindowInfo.current.containerSize) { mutableStateOf(0.dp) }
    val height =
        when {
            panel -> Modifier
            edits.latest != null && held > 0.dp -> Modifier.height(held)
            else -> Modifier.heightIn(min = held).onSizeChanged { held = with(density) { it.height.toDp() } }
        }

    Column(Modifier.weight(1f, fill = panel).then(height).verticalScroll(rememberScrollState())) {
        Column(
            modifier = Modifier.padding(start = SHEET_MARGIN, end = SHEET_MARGIN, top = 16.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(28.dp),
            content = content,
        )
        edits.latest?.let { LatestChange(it) }
    }
}

/**
 * Material's modal side sheet, which Compose doesn't offer: on the window's end edge, with main's
 * light dim so the page stays readable behind it. On an unfolded book it keeps to the page after the
 * fold, as sheets and dialogs do.
 */
@Composable
private fun SidePanel(
    onDismiss: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    val title = stringResource(R.string.plan_adjust_plan)
    val window =
        with(LocalDensity.current) {
            LocalWindowInfo.current.containerSize.width
                .toDp()
        }
    val width = pageFold(window)?.let { minOf(PANEL_WIDTH, window - it.end) } ?: PANEL_WIDTH

    FullScreenDialog(onDismissRequest = onDismiss) {
        (LocalView.current.parent as? DialogWindowProvider)?.window?.setDimAmount(PANEL_DIM)
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.CenterEnd) {
            Box(
                Modifier.matchParentSize().clearAndSetSemantics {}.clickable(
                    interactionSource = null,
                    indication = null,
                    onClick = onDismiss,
                ),
            )
            Surface(
                modifier =
                    Modifier
                        .fillMaxHeight()
                        .widthIn(max = width)
                        .fillMaxWidth()
                        .semantics { paneTitle = title },
                shape = RoundedCornerShape(topStart = PANEL_CORNER, bottomStart = PANEL_CORNER),
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                // A dark theme's light dim and near-black surface don't set the panel apart from the page.
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            ) {
                Column(
                    modifier =
                        Modifier
                            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Vertical + WindowInsetsSides.End))
                            .padding(top = 12.dp),
                    content = content,
                )
            }
        }
    }
}

private const val PANEL_DIM = 0.2f
private val PANEL_WIDTH = 400.dp
private val PANEL_CORNER = ZoonkRadius.xl

@Composable
private fun LatestChange(latest: EditorChange) {
    HorizontalDivider()
    Column(
        modifier = Modifier.padding(start = SHEET_MARGIN, end = SHEET_MARGIN, top = 16.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (latest.undone) {
            Text(
                text = stringResource(R.string.plan_change_undone),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.bodyLarge,
                fontWeight = FontWeight.Medium,
            )
            return@Column
        }
        PlanChangeSummary(change = latest.change, icon = R.drawable.ic_tune)
    }
}

/** An undo the plan refused, said as the fact it is, never as a failed connection. */
@Composable
internal fun UndoRefusedText(modifier: Modifier = Modifier) {
    Text(
        stringResource(R.string.plan_undo_refused),
        modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
internal fun SaveFailedText(modifier: Modifier = Modifier) {
    InlineFailure(stringResource(R.string.plan_save_failed), modifier, politeness = LiveRegionMode.Assertive)
}

/**
 * One choice's rows, as every choice list draws them (main's `ChoiceRows`): they reach the sheet's edges, a picked
 * row takes the selected fill, and a divider between rows hides beside it.
 */
@Composable
internal fun <T> ChoiceRows(
    items: List<T>,
    selected: (T) -> Boolean,
    row: @Composable (T) -> Unit,
) {
    Column(Modifier.bleed(LIST_ITEM_INSET).selectableGroup()) {
        items.forEachIndexed { index, item ->
            if (index > 0) ListDivider(besideHighlight = selected(item) || selected(items[index - 1]))
            row(item)
        }
    }
}

@Composable
internal fun ChoiceRow(
    label: String,
    description: String?,
    selected: Boolean,
    onSelect: () -> Unit,
    enabled: Boolean = true,
    markRoom: String? = null,
    marked: Boolean = false,
    trailing: String? = null,
    supporting: (@Composable () -> Unit)? = listRowDescription(description),
) {
    val interaction = remember { MutableInteractionSource() }
    ListRow(
        headline = {
            // A mark that can come after the first frame, such as a recommendation: every row lays out room for
            // it, beside the label where it fits and under it where it doesn't, so it moves nothing when it comes.
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(label)
                markRoom?.let { room -> Eyebrow(room, if (marked) Modifier else Modifier.reservesRoom()) }
            }
        },
        modifier =
            Modifier.selectable(
                selected = selected,
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.RadioButton,
                onClick = onSelect,
            ),
        highlighted = selected,
        highlightColor = MaterialTheme.zoonk.selectedTint,
        interactionSource = interaction,
        supporting = supporting,
        meta = trailing?.let { { Text(it) } },
        trailing = { RadioButton(selected = selected, onClick = null, modifier = Modifier.controlInk(), enabled = enabled) },
    )
}

/** The rows for what comes between lessons, which say a failed save once under their list. */
private val studyParts = listOf(PlanPart.Practice, PlanPart.Review, PlanPart.Mocks, PlanPart.Writing)

internal fun hasPlanChoices(page: PlanEditorState): Boolean = page.plan.state != Plan.State.FINISHED

/**
 * Main's `PlanExam`: an exam's own settings as one list of rows, each opening its own sheet or options: the exam's day,
 * where to focus, its choices of one, when to practice writing and whether the plan goes on after the exam. Then each
 * choice of several as its own section, its options in sight. [section] marks a row as the place Adjust plan opens on.
 */
@Composable
private fun PlanExamSettings(
    page: PlanEditorState,
    edits: PlanEdits,
    drafts: EditorDrafts,
    section: (PlanSection) -> Modifier,
) {
    val (several, ofOne) = page.plan.examChoices.partition { it.take > 1 }
    val firstChoice =
        page.plan.examChoices
            .firstOrNull()
            ?.group
    val choiceModifier = { choice: ExamChoice -> if (choice.group == firstChoice) section(PlanSection.Choices) else Modifier }
    val rows =
        buildList<@Composable () -> Unit> {
            if (page.plan.examDate != null) add { PlanExamDate(page, edits, drafts, section(PlanSection.Date)) }
            if (canChooseFocus(page.plan)) add { FocusRow(page, edits) }
            ofOne.forEach { choice -> add { key(choice.group) { ExamChoiceRow(choice, edits, choiceModifier(choice)) } } }
            add { PlanPractice(page, edits) }
            add { PlanReview(page, edits) }
            if (page.plan.steering.mocks != null) add { PlanMockCadence(page, edits) }
            if (page.plan.writtenPractice != null) add { PlanWrittenPractice(page, edits) }
        }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            rows.forEachIndexed { index, row ->
                if (index > 0) ListDivider()
                row()
            }
            // Main's `SettingRow`: a switch has an outline of its own, so no hairline goes over it.
            KeepStudyingRow(page, edits, Modifier)
        }
        if (edits.hasFailed(PlanPart.ExamChoices) && several.isEmpty()) SaveFailedText()
        if (studyParts.any(edits::hasFailed)) SaveFailedText()
    }
    several.forEach { choice -> key(choice.group) { ExamChoiceSection(choice, edits, choiceModifier(choice)) } }
    if (edits.hasFailed(PlanPart.ExamChoices) && several.isNotEmpty()) SaveFailedText()
}

/** Main's `FocusRow`: the subjects the plan puts first, which open their own sheet. */
@Composable
private fun FocusRow(
    page: PlanEditorState,
    edits: PlanEdits,
) {
    val focused = focusChoices(page.plan.areas).filter { it.area.focused }.map { it.area.name }

    ListRow(
        headline = { Text(stringResource(R.string.plan_where_to_focus)) },
        onClick = edits.chooseFocus,
        busy = edits.isPending(PlanPart.Focus),
        leading = { MarkIcon(R.drawable.ic_my_location) },
        meta = {
            SettingValue(if (focused.isEmpty()) stringResource(R.string.plan_exam_choice_not_set) else joinList(focused))
        },
    )
}

/** An exam's day, which opens the date's sheet; its sheet stays open when turning the phone swaps the editor's frame. */
@Composable
private fun PlanExamDate(
    page: PlanEditorState,
    edits: PlanEdits,
    drafts: EditorDrafts,
    modifier: Modifier,
) {
    val examDate = page.plan.examDate?.takeIf { page.isExam } ?: return
    ExamDateRow(examDate, busy = edits.isPending(PlanPart.Date), onOpen = { drafts.datePicking = true }, modifier = modifier)
    if (drafts.datePicking) {
        ExamDateSheet(
            examDate,
            onPick = { date ->
                drafts.datePicking = false
                edits.change(PlanPart.Date, listOf(PlanOp.TargetDate(date)), null)
            },
            onDismiss = { drafts.datePicking = false },
        )
    }
}

/** Main's `KeepStudyingRow`: an exam's plan can go on after the exam. */
@Composable
private fun KeepStudyingRow(
    page: PlanEditorState,
    edits: PlanEdits,
    modifier: Modifier,
) {
    if (!page.isExam) return
    val on =
        edits
            .asked(PlanPart.FullCourse)
            .filterIsInstance<PlanOp.FullCourse>()
            .firstOrNull()
            ?.fullCourse ?: (page.plan.keepsStudying == true)
    ListRow(
        headline = { Text(stringResource(R.string.plan_full_course_switch)) },
        leading = { MarkIcon(R.drawable.ic_footprint) },
        trailing = { Switch(checked = on, onCheckedChange = null) },
        modifier =
            modifier.toggleable(
                value = on,
                role = Role.Switch,
                enabled = !edits.isPending(PlanPart.FullCourse),
                onValueChange = { edits.change(PlanPart.FullCourse, keepStudying(it), null) },
            ),
    )
}
