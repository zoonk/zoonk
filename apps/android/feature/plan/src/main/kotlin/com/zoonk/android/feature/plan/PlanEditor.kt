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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogWindowProvider
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.FullScreenDialog
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.controlInk
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanBase
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.PlanChangePreview
import com.zoonk.api.models.PlanChangeResult
import com.zoonk.api.models.PlanTool
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.datetime.toJavaLocalDate
import java.io.Serializable
import java.util.UUID

/**
 * What the editor's parts save through, what each asked for while it saves, and which failed; the
 * search for the time that covers everything, and the sheets the editor opens.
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
    val undo: (PlanChange) -> Unit = {},
    val setRegion: (String?) -> Unit = {},
    val setContentCountry: (String) -> Unit = {},
    val setAudience: (String) -> Unit = {},
    val retryAudienceRebuild: () -> Unit = {},
    val retryCountryRebuild: () -> Unit = {},
    val timeToCover: TimeToCoverState = TimeToCoverState.Idle,
    val findTimeToCover: (Plan, TimeAsker?) -> Unit = { _, _ -> },
    val chooseFocus: () -> Unit = {},
    val studyEverything: () -> Unit = {},
    val chooseExamOption: (group: String, subjects: List<String>, PlanAsker?) -> Unit = { _, _, _ -> },
    val chooseTools: (ToolAnswer, PlanAsker?) -> Unit = { _, _ -> },
    val setupLessons: ContentWritingWait? = null,
    val preview: suspend (List<PlanOp>) -> PlanChangePreview? = { null },
    val basesAdvice: BasesAdviceAsk? = null,
    val askBasesAdvice: (Plan) -> Unit = {},
    val sheetAnswers: Map<UUID, PlanChangeResult?> = emptyMap(),
    /** What the saves and searches asked from here lead to, which the screen acts on. */
    val outcomes: PlanOutcomes = PlanOutcomes(),
) {
    fun isPending(part: PlanPart) = part in pending

    fun hasFailed(part: PlanPart) = part in failed

    /** What a sheet [opening]'s save answered; null until it did, or when it didn't save. */
    fun sheetAnswer(opening: UUID): PlanChangeResult? = sheetAnswers[opening]

    /** The change [opening]'s save applied, with its Undo, while it's this editor opening's. */
    fun sheetApplied(opening: UUID): EditorChange? =
        sheetAnswer(opening)?.takeIf { it.status == PlanChangeResult.Status.APPLIED }?.change?.let { changes[it.id] }

    /**
     * Whether [opening]'s save was kept with no change to show: a plan not built yet keeps it for when it is,
     * and removing a focus that moves no lesson saves only the focus.
     */
    fun sheetKept(opening: UUID) = sheetAnswer(opening)?.let { it.status == PlanChangeResult.Status.APPLIED && it.change == null } == true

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
    weekendOn: Boolean? = null,
    bases: BasesDraft? = null,
    tool: ToolDraft? = null,
    picking: PlanPicker? = null,
    countryAsked: CountryAsked? = null,
) {
    var datePicking by mutableStateOf(datePicking)

    /** The aim's, language's or content country's picker while it's open. */
    var picking by mutableStateOf(picking)

    /** The new content country while the learner is asked to confirm it. */
    var countryAsked by mutableStateOf(countryAsked)

    /** Null follows the plan: on while its weekend has its own time. */
    var weekendOn by mutableStateOf(weekendOn)

    /** The prerequisites' sheet while it's open. */
    var bases by mutableStateOf(bases)

    /** A tool's sheet while it's open. */
    var tool by mutableStateOf(tool)

    companion object {
        val Saver =
            listSaver<EditorDrafts, Any?>(
                save = { listOf(it.datePicking, it.weekendOn, it.bases, it.tool, it.picking, it.countryAsked) },
                restore = {
                    EditorDrafts(
                        it[0] as Boolean,
                        it[1] as Boolean?,
                        it[2] as BasesDraft?,
                        it[3] as ToolDraft?,
                        it[4] as PlanPicker?,
                        it[5] as CountryAsked?,
                    )
                },
            )
    }
}

internal enum class PlanPicker { Aim, Variety, Country }

/** [sent] once the learner confirmed it, so only that save's failure closes the question. */
internal data class CountryAsked(
    val code: String,
    val name: String,
    val sent: Boolean = false,
) : Serializable

/** The choices not saved yet, by skill; [opening] tells this opening's save from an earlier one's. */
internal data class BasesDraft(
    val choices: Map<UUID, PlanBase.Choice> = emptyMap(),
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
    page: PlanPageState,
    edits: PlanEdits,
    section: PlanSection?,
    onDismiss: () -> Unit,
) {
    val wide = windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND)
    val drafts = rememberSaveable(saver = EditorDrafts.Saver) { EditorDrafts() }

    // The editor is Move date's asker, and each picker its own inside it: closing one drops what it's owed.
    VisitOf(edits.outcomes.editor)
    if (drafts.picking == PlanPicker.Aim) VisitOf(edits.outcomes.aimPicker)
    if (drafts.picking == PlanPicker.Variety) VisitOf(edits.outcomes.varietyPicker)
    if (drafts.picking == PlanPicker.Country) VisitOf(edits.outcomes.countryPicker)
    ActOn(edits.outcomes.aimPicked) { drafts.picking = null }
    ActOn(edits.outcomes.regionSaved) { drafts.picking = null }
    ActOn(edits.outcomes.countrySaved) {
        drafts.countryAsked = null
        drafts.picking = null
    }

    if (wide) {
        SidePanel(onDismiss) { PlanEditorBody(page, edits, section, onClose = onDismiss, drafts = drafts) }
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
 * [onClose] is the close button in its title's row. The latest change shows at the foot on every width, as main's,
 * and the fields take the rest of the height, so a save's note moves nothing above it.
 */
@Composable
internal fun ColumnScope.PlanEditorBody(
    page: PlanPageState,
    edits: PlanEdits,
    section: PlanSection? = null,
    onClose: (() -> Unit)? = null,
    drafts: EditorDrafts = remember { EditorDrafts() },
) {
    val aimDates by produceState<Map<String, PlanForecast?>>(emptyMap(), page.plan) {
        value = emptyMap()
        val aim = page.plan.languageAim
        value =
            aim
                ?.choices
                .orEmpty()
                // A half band's own date isn't any choice's: previewing its band would plan another target.
                .filterNot { it.aim.value == aim?.aim?.value && aim.label != null && aim.label != aim.aim?.value }
                .map { choice ->
                    async {
                        val preview = edits.preview(listOf(PlanOp.Aim(choice.aim.value)))
                        choice.aim.value to preview?.takeIf { it.ready }?.forecast
                    }
                }.awaitAll()
                .toMap()
    }

    val requesters = remember { PlanSection.entries.associateWith { BringIntoViewRequester() } }

    fun Modifier.section(section: PlanSection) = bringIntoViewRequester(requesters.getValue(section))

    LaunchedEffect(section) { section?.let { requesters.getValue(it).bringIntoView() } }

    Row(
        modifier = Modifier.padding(start = SHEET_MARGIN, end = if (onClose != null) 12.dp else SHEET_MARGIN, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = stringResource(R.string.plan_adjust_plan),
            modifier = Modifier.weight(1f).semantics { heading() },
            style = MaterialTheme.zoonkType.sheetTitle,
        )
        onClose?.let {
            IconButton(onClick = it) {
                Icon(painterResource(R.drawable.ic_close), contentDescription = stringResource(R.string.plan_editor_close))
            }
        }
    }
    Column(
        modifier =
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(start = SHEET_MARGIN, end = SHEET_MARGIN, top = 16.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(28.dp),
    ) {
        page.plan.languageAim?.let { languageAim ->
            languageAim.aim?.let { aim ->
                LanguageAimRow(
                    aim.value,
                    languageAim.label,
                    languageAim.targetLanguage,
                    languageAim.choices,
                    open = drafts.picking == PlanPicker.Aim,
                    onOpenChange = { open -> drafts.picking = if (open) PlanPicker.Aim else null },
                    // Its picker closes once the aim applied, through the editor's outcomes.
                    onPick = { next, _ -> edits.change(PlanPart.Aim, listOf(PlanOp.Aim(next)), PlanAsker.AimPicker) },
                    pending = edits.isPending(PlanPart.Aim),
                    failed = edits.hasFailed(PlanPart.Aim),
                    note = stringResource(R.string.onboarding_aim_description),
                    dates = { aimDates },
                    endDate = aimDates[aim.value],
                    modifier = Modifier.bleed(LIST_ITEM_INSET),
                )
            }
        }
        PlanScheduleSection(
            page,
            edits,
            drafts,
            modifier = Modifier.section(PlanSection.Time),
            daysModifier = Modifier.section(PlanSection.Days),
            dateModifier = Modifier.section(PlanSection.Date),
        )
        PlanExamChoices(page, edits, Modifier.section(PlanSection.Choices))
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
        page.goal.editableCountry?.let { country ->
            ContentCountryRow(
                page.goal,
                country,
                drafts,
                onPick = edits.setContentCountry,
                pending = edits.isPending(PlanPart.Country),
                failed = edits.hasFailed(PlanPart.Country),
                modifier = Modifier.section(PlanSection.Country).bleed(LIST_ITEM_INSET),
            )
        }
        CountryFacts(page.goal, Modifier.bleed(LIST_ITEM_INSET))
        page.goal.audience?.let { audience -> PlanAudienceChoice(audience, edits, Modifier.section(PlanSection.Audience)) }
        PlanActivities(page, edits, Modifier.section(PlanSection.Practice))
        PlanWrittenPractice(page, edits)
        PlanTools(page, edits, drafts)
    }
    edits.latest?.let {
        HorizontalDivider()
        LatestChange(page, it, edits.undo)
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
private fun LatestChange(
    page: PlanPageState,
    latest: EditorChange,
    onUndo: (PlanChange) -> Unit,
) {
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
        PlanChangeSummary(
            change = latest.change,
            targetDate =
                page.plan.schedule.targetDate
                    ?.toJavaLocalDate(),
            fullCourse = page.plan.schedule.fullCourse,
            icon = R.drawable.ic_tune,
            dateKind = page.dateKind,
        )
        if (latest.change.canUndo) {
            TextButton(edge = com.zoonk.android.ui.components.ButtonEdge.Start, busy = latest.undoing, onClick = {
                onUndo(latest.change)
            }, leadingIcon = { ButtonIcon(R.drawable.ic_undo) }) {
                Text(stringResource(R.string.plan_undo))
            }
        }
        if (latest.undoFailed) SaveFailedText()
    }
}

@Composable
internal fun SaveFailedText(modifier: Modifier = Modifier) {
    com.zoonk.android.ui.components
        .InlineFailure(stringResource(R.string.plan_save_failed), modifier, politeness = LiveRegionMode.Assertive)
}

@Composable
internal fun SectionLabel(
    text: String,
    modifier: Modifier = Modifier,
) {
    Text(text = text, modifier = modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)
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
