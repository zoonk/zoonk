package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenu
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.readOnlyFieldState
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.PathBase
import com.zoonk.api.models.PathBaseLessons
import com.zoonk.api.models.PathBases
import com.zoonk.api.models.PathPlanChangePreview
import kotlinx.coroutines.delay

/** Main's `PathBases`: how to study what an exam's or a goal's final work builds on. */
@Composable
internal fun PlanBases(
    page: PlanEditorState,
    edits: PlanEdits,
    drafts: EditorDrafts,
) {
    val bases = page.plan.bases?.takeIf { it.items.isNotEmpty() } ?: return

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionLabel(stringResource(R.string.plan_prerequisites))
        Text(basesSummary(bases), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        // Opening the sheet is the learner's ask for a recommendation, so the tap that opens it sends it.
        OutlinedButton(onClick = {
            drafts.bases = BasesDraft()
            edits.askBasesAdvice(page.plan)
        }) { Text(stringResource(R.string.plan_choice_change)) }
    }

    drafts.bases?.let { draft ->
        PlanSheet(onDismiss = { drafts.bases = null }) {
            BasesChoices(page, bases, edits, draft, onDraft = { drafts.bases = it }, onDone = { drafts.bases = null })
        }
    }
}

/**
 * Main's `PlanBasesSheet`: the choices stay a draft, previewed as they change, until Save. The
 * recommendation its opening asked for comes as a mark on its choice, in room every row keeps for it.
 */
@Composable
internal fun ColumnScope.BasesChoices(
    page: PlanEditorState,
    bases: PathBases,
    edits: PlanEdits,
    draft: BasesDraft,
    onDraft: (BasesDraft) -> Unit,
    onDone: () -> Unit,
) {
    var attempt by remember { mutableIntStateOf(0) }
    val pending = edits.isPending(PlanPart.Bases)

    fun choiceOf(item: PathBase) = draft.choices[item.skillId] ?: item.choice

    val changed =
        bases.items.mapNotNull { item ->
            choiceOf(item)
                .takeIf {
                    it != item.choice
                }?.let { BaseChoice(item.skillId.toString(), it.value) }
        }
    val operations = if (changed.isEmpty()) emptyList() else listOf(PlanOp.BaseChoices(changed))
    val check = rememberPreviewCheck(page, edits, operations, attempt)
    val recommended = edits.basesAdvice.recommendedFor(page.plan)
    val title = stringResource(R.string.plan_prerequisites)

    if (edits.sheetKept(draft.opening)) {
        LaunchedEffect(draft.opening) { onDone() }
        return
    }
    val applied = edits.sheetApplied(draft.opening)
    if (applied != null) {
        PlanChangeApplied(page, title, null, applied, R.drawable.ic_layers, onUndo = { edits.undo(applied.change) }, onDone = onDone)
        return
    }

    val open = listOpen(bases.items)
    val shared = sharedChoice(open, ::choiceOf)

    fun choose(
        items: List<PathBase>,
        choice: PathBase.Choice,
    ) {
        onDraft(draft.copy(choices = draft.choices + items.associate { it.skillId to it.chooseFor(choice, choiceOf(it)) }))
    }

    PlanSheetContent(
        title = title,
        description = stringResource(R.string.plan_prerequisites_description),
        body = {
            AllBasesChoice(bases.items, shared, recommended, enabled = !pending, onChoose = { choose(bases.items, it) })
            val areas = bases.items.groupBy { it.area }
            if (areas.size > 1) {
                BasesBySubject(
                    areas = areas,
                    choiceOf = ::choiceOf,
                    startOpen = sharedChoice(open) { it.choice } == null,
                    enabled = !pending,
                    onChoose = ::choose,
                )
            }
        },
        actions = {
            if (operations.isNotEmpty()) PreviewOutcome(check, onRetry = { attempt++ })
            Button(
                busy = pending,
                onClick = { edits.change(PlanPart.Bases, operations, PlanAsker.Sheet(draft.opening)) },
                modifier = Modifier.fillMaxWidth(),
                enabled = operations.isNotEmpty() && check is Check.Ready,
            ) { Text(stringResource(R.string.plan_save)) }
            if (edits.sheetFailed(PlanPart.Bases, draft.opening)) SaveFailedText()
        },
    )
}

@Composable
private fun AllBasesChoice(
    items: List<PathBase>,
    value: PathBase.Choice?,
    recommended: PathBase.Choice?,
    enabled: Boolean,
    onChoose: (PathBase.Choice) -> Unit,
) {
    val locale = currentLocale()

    Column(Modifier.padding(top = 8.dp)) {
        SectionLabel(stringResource(R.string.plan_all_prerequisites))
        ChoiceRows(openChoices(items), selected = { it == value }) { choice ->
            ChoiceRow(
                label = baseChoiceName(choice),
                description = null,
                selected = choice == value,
                onSelect = { onChoose(choice) },
                enabled = enabled,
                markRoom = stringResource(R.string.plan_recommended),
                marked = choice == recommended,
                trailing =
                    if (choice == PathBase.Choice.SKIP) {
                        null
                    } else {
                        lessonCount(lessonsOf(items) { it.chooseFor(choice, it.choice) }.toInt())
                    },
            )
        }
    }
}

@Composable
private fun BasesBySubject(
    areas: Map<String, List<PathBase>>,
    choiceOf: (PathBase) -> PathBase.Choice,
    startOpen: Boolean,
    enabled: Boolean,
    onChoose: (List<PathBase>, PathBase.Choice) -> Unit,
) {
    var open by remember { mutableStateOf(startOpen) }

    DisclosureRow(
        stringResource(R.string.plan_choose_by_subject),
        expanded = open,
        onExpandedChange = { open = it },
        leading = { MarkIcon(R.drawable.ic_tune) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            areas.forEach { (area, items) -> SubjectChoice(area, items, choiceOf, enabled, onChoose = { onChoose(items, it) }) }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SubjectChoice(
    area: String,
    items: List<PathBase>,
    choiceOf: (PathBase) -> PathBase.Choice,
    enabled: Boolean,
    onChoose: (PathBase.Choice) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val value = sharedChoice(listOpen(items), choiceOf)
    val lessons = lessonsOf(items, choiceOf)
    val studied = items.all { it.studied }
    val names = joinList(items.map { if (it.studied) stringResource(R.string.plan_base_studied_name, it.name) else it.name })
    val options = openChoices(items)
    val shown = if (value != null && value !in options) listOf(value) + options else options

    @Composable
    fun label(choice: PathBase.Choice) =
        if (studied && choice == PathBase.Choice.ESSENTIAL) stringResource(R.string.plan_base_studied) else baseChoiceName(choice)

    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it && enabled }) {
        OutlinedTextField(
            state = readOnlyFieldState(value?.let { label(it) } ?: stringResource(R.string.plan_different_choices)),
            modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable, enabled),
            enabled = enabled,
            readOnly = true,
            label = area,
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
            supportingText = {
                Text(
                    if (lessons > 0) {
                        stringResource(R.string.plan_base_names_time, names, lessonCount(lessons.toInt()))
                    } else {
                        names
                    },
                )
            },
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            shown.forEach { choice ->
                DropdownMenuItem(
                    text = { Text(label(choice)) },
                    onClick = {
                        expanded = false
                        onChoose(choice)
                    },
                    contentPadding = ExposedDropdownMenuDefaults.ItemContentPadding,
                )
            }
        }
    }
}

@Composable
private fun PreviewOutcome(
    check: Check,
    onRetry: () -> Unit,
) {
    Column(
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        when (check) {
            Check.Loading -> {
                Note(stringResource(R.string.plan_checking_changes))
            }

            Check.Failed -> {
                Note(stringResource(R.string.plan_check_failed))
                OutlinedButton(onClick = onRetry) { Text(stringResource(R.string.load_failed_try_again)) }
            }

            is Check.Ready -> {
                val preview = check.preview
                if (preview.unchanged) {
                    Note(stringResource(R.string.plan_stays_as_it_is))
                } else {
                    PlanEffectDiff(preview.effect?.asPlanEffect())
                }
            }
        }
    }
}

@Composable
private fun Note(
    text: String,
    modifier: Modifier = Modifier,
    live: Boolean = false,
) {
    Text(
        text = text,
        modifier = if (live) modifier.semantics { liveRegion = LiveRegionMode.Polite } else modifier,
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

private sealed interface Check {
    data object Loading : Check

    data object Failed : Check

    data class Ready(
        val preview: PathPlanChangePreview,
    ) : Check
}

private fun checkOf(preview: PathPlanChangePreview?): Check =
    if (preview == null || !preview.ready || (!preview.unchanged && preview.effect == null)) Check.Failed else Check.Ready(preview)

/** A moment after the choices last changed, and again when the plan does; a result counts only for the choices it checked. */
@Composable
private fun rememberPreviewCheck(
    page: PlanEditorState,
    edits: PlanEdits,
    operations: List<PlanOp>,
    attempt: Int,
): Check {
    var checked by remember { mutableStateOf<Pair<List<PlanOp>, Check>?>(null) }

    LaunchedEffect(operations, page.plan, attempt) {
        checked = null
        if (operations.isEmpty()) return@LaunchedEffect
        delay(PREVIEW_DELAY_MS)
        checked = operations to checkOf(edits.preview(operations))
    }

    return checked?.takeIf { it.first == operations }?.second ?: Check.Loading
}

private const val PREVIEW_DELAY_MS = 300L

@Composable
private fun basesSummary(bases: PathBases): String {
    val count = bases.items.size
    val time = lessonCount(lessonsOf(bases.items) { it.choice }.toInt())
    val plural =
        when (
            bases.items
                .map { it.choice }
                .toSet()
                .singleOrNull()
        ) {
            PathBase.Choice.UNKNOWN_DEFAULT_OPEN_API, null -> R.plurals.plan_bases_mixed
            PathBase.Choice.DEEP -> R.plurals.plan_bases_deep
            PathBase.Choice.QUICK -> R.plurals.plan_bases_quick
            PathBase.Choice.SKIP -> R.plurals.plan_bases_skip
            PathBase.Choice.ESSENTIAL -> R.plurals.plan_bases_essential
        }
    return pluralStringResource(plural, count, count, time)
}

@Composable
private fun baseChoiceName(choice: PathBase.Choice): String {
    return stringResource(
        when (choice) {
            PathBase.Choice.UNKNOWN_DEFAULT_OPEN_API -> return ""
            PathBase.Choice.DEEP -> R.string.plan_base_deep
            PathBase.Choice.ESSENTIAL -> R.string.plan_base_essential
            PathBase.Choice.QUICK -> R.string.plan_base_quick
            PathBase.Choice.SKIP -> R.string.plan_base_skip
        },
    )
}

/** A studied prerequisite takes only the depth beyond its core. */
internal fun PathBase.lessonsFor(choice: PathBase.Choice): Long =
    when {
        !studied -> choice.lessonsIn(lessons)
        choice == PathBase.Choice.DEEP -> (lessons.deep - lessons.essential).coerceAtLeast(0)
        else -> 0
    }

private fun PathBase.Choice.lessonsIn(lessons: PathBaseLessons): Long =
    when (this) {
        PathBase.Choice.UNKNOWN_DEFAULT_OPEN_API -> 0
        PathBase.Choice.DEEP -> lessons.deep
        PathBase.Choice.ESSENTIAL -> lessons.essential
        PathBase.Choice.QUICK -> lessons.quick
        PathBase.Choice.SKIP -> 0
    }

/** Main's `countBaseLessons`: the lessons the bases hold at each one's choice, without the ones already studied. */
internal fun lessonsOf(
    items: List<PathBase>,
    choiceOf: (PathBase) -> PathBase.Choice,
): Long = items.sumOf { it.lessonsFor(choiceOf(it)) }

@Composable
private fun lessonCount(count: Int): String = pluralStringResource(R.plurals.plan_lesson_count, count, count)

/** A choice the prerequisite isn't open to keeps its current one. */
internal fun PathBase.chooseFor(
    choice: PathBase.Choice,
    current: PathBase.Choice,
): PathBase.Choice = if (choices.any { it.value == choice.value }) choice else current

internal fun openChoices(items: List<PathBase>): List<PathBase.Choice> =
    PathBase.Choice.entries.filter { choice ->
        choice != PathBase.Choice.UNKNOWN_DEFAULT_OPEN_API &&
            items.any { item -> item.choices.any { it.value == choice.value } }
    }

/** The prerequisites still to study, or all of them when every one is studied. */
internal fun listOpen(items: List<PathBase>): List<PathBase> = items.filterNot { it.studied }.ifEmpty { items }

internal fun sharedChoice(
    items: List<PathBase>,
    choiceOf: (PathBase) -> PathBase.Choice,
): PathBase.Choice? = items.map(choiceOf).toSet().singleOrNull()
