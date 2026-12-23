package com.zoonk.android.feature.onboarding.start

import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.feature.country.CountrySheet
import com.zoonk.android.feature.country.choices
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.InstrumentMark
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.lifted
import com.zoonk.android.feature.onboarding.pickable
import com.zoonk.android.feature.onboarding.setup.MAX_ANSWER_LENGTH
import com.zoonk.android.feature.onboarding.setup.TargetDatePicker
import com.zoonk.android.feature.onboarding.setup.goalZone
import com.zoonk.android.feature.onboarding.setup.targetDateBounds
import com.zoonk.android.feature.plan.ReadingScriptList
import com.zoonk.android.feature.plan.Variety
import com.zoonk.android.feature.plan.VarietySheet
import com.zoonk.android.feature.subscription.CreateAccountButton
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.feature.subscription.SubscribeGate
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.IconNote
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.iconButtonEdge
import com.zoonk.android.ui.components.submitOnEnter
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.InstrumentId
import com.zoonk.api.models.OnboardingDraftSource
import com.zoonk.api.models.PathGoalUnderstandingGoals
import com.zoonk.api.models.PathOnboardingDraftEdit
import com.zoonk.api.models.PathOnboardingDraftEditContentCountry
import com.zoonk.api.models.PathOnboardingDraftEditDetails
import com.zoonk.api.models.PathOnboardingDraftEditInstrument
import com.zoonk.api.models.PathOnboardingDraftEditLanguageFocus
import com.zoonk.api.models.PathOnboardingDraftEditName
import com.zoonk.api.models.PathOnboardingDraftEditPurpose
import com.zoonk.api.models.PathOnboardingDraftEditReadingScript
import com.zoonk.api.models.PathOnboardingDraftEditTargetDate
import com.zoonk.api.models.PathOnboardingDraftEditTargetRegion
import com.zoonk.api.models.PathUnderstoodGoal
import com.zoonk.api.models.ReadingScript
import kotlinx.datetime.toKotlinLocalDate
import java.time.LocalDate

@Composable
internal fun ColumnScope.UnderstoodScreen(
    goal: String,
    understanding: PathGoalUnderstandingGoals,
    activeGoalsLeft: Long?,
    timeZone: String,
    material: List<OnboardingDraftSource>,
    materialMissing: Boolean,
    onEditMaterial: (() -> Unit)? = null,
    hasAccount: Boolean,
    isCreating: Boolean,
    error: GoalError?,
    goalLimit: GoalLimitReason?,
    onConfirm: () -> Unit,
    edits: FactEdits,
    onRewrite: (String) -> Unit,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    onOpenPlan: () -> Unit,
    /** Set when the learner opened the card to change it: closes it, where the goal is started from. */
    onDone: (() -> Unit)? = null,
) {
    val locale = currentLocale()
    val resources = LocalResources.current
    val is24Hour = DateFormat.is24HourFormat(LocalContext.current)
    val today = LocalDate.now(goalZone(timeZone))
    val rows = remember(resources, locale, is24Hour, today) { UnderstoodRows(resources, locale, is24Hour, today) }
    var clearedCountry by rememberSaveable { mutableStateOf(listOf<Int>()) }
    val firstGoalRows =
        listOfNotNull(
            rows.materialRow(material, materialMissing),
        )
    // Opened to change it, the card starts on its words, unless its material is what needs a look.
    var rewriting by rememberSaveable { mutableStateOf(onDone != null && firstGoalRows.none { it.materialWarning }) }
    val startable = understanding.startableGoals(activeGoalsLeft)
    // Only a subscription has no cap on goals, and only a subscription calls.
    val callsRequirePlus = activeGoalsLeft != null
    val locked = understanding.goals.drop(startable.size)
    val full = activeGoalsLeft == 0L
    // A full card's way on for a guest is a free account, which has room; for an account it's a pause or Plus.
    val shownError = if (full && !hasAccount) GoalError.Limit(GoalLimitReason.Guest) else error?.takeUnless { it.lifted() }
    // The draft counts the goals the plan can still follow; the up-front read of that cap may be older.
    val plusLimit =
        GoalLimitReason.ActiveGoals.takeIf { full && hasAccount }
            ?: listOfNotNull((shownError as? GoalError.Limit)?.reason, goalLimit.takeIf { it != GoalLimitReason.ActiveGoals })
                .firstOrNull { it.isPlusLimit }
                ?.takeUnless { GoalError.Limit(it).lifted() }

    if (rewriting) {
        RewriteWords(words = goal, disabled = isCreating, onCancel = { rewriting = false }, onRewrite = onRewrite, quiet = onDone != null)
    } else {
        TypedGoal(goal)
    }

    OnboardingHeading(stringResource(R.string.onboarding_understood_title))

    // One row's words edit at a time, and the bar saves or cancels them.
    val editField = rememberTextFieldState()
    var saveEdit: (() -> Unit)? = null

    startable.forEachIndexed { index, understood ->
        Column {
            (
                rows.rows(understood, index in clearedCountry, callsRequirePlus) +
                    if (index ==
                        0
                    ) {
                        firstGoalRows
                    } else {
                        emptyList()
                    }
            ).forEachIndexed {
                place,
                row,
                ->
                if (place > 0) HorizontalDivider()
                val key = "$index:${row.editable?.key ?: row.id}"
                val reviseTo: (String) -> Unit = { value ->
                    row.editable?.let { field ->
                        if (value == editValue(understood, row)) {
                            edits.onEdit(null)
                        } else {
                            if (field == EditableField.TargetRegion && value.isEmpty()) clearedCountry = clearedCountry + index
                            edits.onRevise(key, draftEdit(field, index, value))
                        }
                    }
                }
                val aimPicker = row.id == "targetScore" && understood.languageAim != null
                if (edits.editing == key && row.editable?.kind == EditorKind.Text && !aimPicker) {
                    saveEdit = {
                        editField.text
                            .trim()
                            .toString()
                            .takeIf { it.isNotEmpty() && edits.saving == null }
                            ?.let(reviseTo)
                    }
                }
                FactRow(
                    row = row,
                    timeZone = timeZone,
                    languageAim = understood.languageAim.takeIf { row.id == "targetScore" },
                    variety = understood.variety().takeIf { row.editable == EditableField.TargetRegion },
                    country = understood.takeIf { row.editable == EditableField.ContentCountry },
                    instruments = understood.instrumentChoices.pickable.takeIf { row.editable == EditableField.Instrument },
                    callsRequirePlus = callsRequirePlus,
                    editValue = editValue(understood, row),
                    editing = edits.editing == key,
                    saving = edits.saving != null,
                    failed = edits.failed == key,
                    onEdit = { edits.onEdit(if (it) key else null) },
                    editMaterial = onEditMaterial?.takeIf { row.materialWarning && !isCreating && edits.saving == null },
                    onSave = reviseTo,
                    editField = editField,
                    onSubmitEdit = { saveEdit?.invoke() },
                )
            }
        }
    }

    if (locked.isNotEmpty()) {
        val remedy = (if (hasAccount) onSubscribe else onCreateAccount).takeIf { plusLimit == null && shownError?.needsAccount != true }
        LockedGoals(locked, rows, timeZone, waiting = startable.isNotEmpty(), hasAccount, remedy)
    }

    val submitEdit = saveEdit
    if (plusLimit != null) {
        GoalLimitWall(plusLimit, onSubscribe, onOpenPlan)
    } else if (submitEdit != null) {
        OnboardingActions {
            TaskActions { main ->
                QuietAction(onClick = { edits.onEdit(null) }, enabled = edits.saving == null) {
                    Text(stringResource(R.string.onboarding_cancel))
                }
                Button(busy = edits.saving != null, onClick = submitEdit, modifier = main) {
                    Text(stringResource(R.string.onboarding_save))
                }
            }
        }
    } else {
        GoalFooter(shownError, onCreateAccount, onOpenPlan, onSubscribe) {
            TaskActions { main ->
                if (!(onDone != null && rewriting)) {
                    QuietAction(onClick = { rewriting = true }, enabled = !isCreating && !rewriting) {
                        Text(stringResource(R.string.onboarding_fix_something))
                    }
                }
                if (onDone != null) {
                    Button(onClick = onDone, modifier = main) { Text(stringResource(R.string.onboarding_done)) }
                } else {
                    Button(busy = isCreating, onClick = onConfirm, modifier = main, enabled = !rewriting) {
                        Text(stringResource(R.string.onboarding_looks_right))
                    }
                }
            }
        }
    }
}

/**
 * A goal the card can't start yet shows only its name, with what unlocks it right under it: the card can't change its
 * details, which its own setup and Plan show once it starts from the goal switcher. They wait in the learner's goals
 * only when a goal on the card starts ([waiting]); otherwise the plan's limit below explains them. A guest's next step
 * is a free account, which follows more goals at once; an account's is Plus.
 */
@Composable
private fun LockedGoals(
    goals: List<PathUnderstoodGoal>,
    rows: UnderstoodRows,
    timeZone: String,
    waiting: Boolean,
    hasAccount: Boolean,
    onRemedy: (() -> Unit)?,
) {
    Column {
        goals.forEachIndexed { place, goal ->
            if (place > 0) HorizontalDivider()
            FactRow(
                row = rows.nameRow(goal),
                timeZone = timeZone,
                editValue = "",
                editing = false,
                saving = false,
                failed = false,
                onEdit = {},
                onSave = {},
            )
        }
        if (waiting) {
            Column(Modifier.padding(bottom = 12.dp)) { LockedGoalsNote(goals.size, hasAccount, onRemedy) }
        }
    }
}

@Composable
private fun LockedGoalsNote(
    count: Int,
    hasAccount: Boolean,
    onRemedy: (() -> Unit)?,
) {
    if (hasAccount) {
        val title = stringResource(R.string.onboarding_understood_locked_title)
        val line =
            stringResource(
                if (count == 1) R.string.onboarding_understood_locked_line_one else R.string.onboarding_understood_locked_line_more,
            )
        if (onRemedy != null) SubscribeGate(title, onSubscribe = onRemedy, line = line) else GateWords(title, line)
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            GateWords(stringResource(R.string.onboarding_understood_free_account_title), line = null)
            onRemedy?.let { CreateAccountButton(it) }
        }
    }
}

@Composable
@Suppress("LoudOtherAction") // Its buttons sit in the page, not the bar.
private fun RewriteWords(
    words: String,
    disabled: Boolean,
    onCancel: () -> Unit,
    onRewrite: (String) -> Unit,
    /** Beside the card's Done, "Read it again" steps down so one button is filled. */
    quiet: Boolean = false,
) {
    val valueField = rememberTextFieldState(words)
    val submit: () -> Unit = {
        valueField.text
            .trim()
            .toString()
            .takeIf { it.isNotEmpty() && !disabled }
            ?.let { if (it == words.trim()) onCancel() else onRewrite(it) }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            state = valueField,
            maxLength = MAX_GOAL_LENGTH,
            modifier = Modifier.fillMaxWidth().submitOnEnter(valueField) { submit() },
            label = stringResource(R.string.onboarding_what_you_wrote),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
            onKeyboardAction = { submit() },
            lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 2),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (quiet) {
                OutlinedButton(
                    onClick = { submit() },
                    enabled = valueField.text.isNotBlank() && !disabled,
                ) { Text(stringResource(R.string.onboarding_read_again)) }
            } else {
                Button(
                    onClick = { submit() },
                    enabled = valueField.text.isNotBlank() && !disabled,
                ) { Text(stringResource(R.string.onboarding_read_again)) }
            }
            TextButton(onClick = onCancel) { Text(stringResource(R.string.onboarding_cancel)) }
        }
    }
}

/** The fixes in flight live in the screen's ViewModel, so a rotation never drops a save. */
internal class FactEdits(
    val editing: String?,
    val saving: String?,
    val failed: String?,
    val onEdit: (String?) -> Unit,
    val onRevise: (String, PathOnboardingDraftEdit) -> Unit,
)

@Composable
@Suppress("LoudOtherAction") // Its buttons sit in the page, not the bar.
private fun FactRow(
    row: UnderstoodRow,
    languageAim: com.zoonk.api.models.LanguageAim? = null,
    variety: Variety? = null,
    country: PathUnderstoodGoal? = null,
    instruments: List<InstrumentChoice>? = null,
    callsRequirePlus: Boolean = false,
    timeZone: String,
    editValue: String,
    editing: Boolean,
    saving: Boolean,
    failed: Boolean,
    onEdit: (Boolean) -> Unit,
    onSave: (String) -> Unit,
    editField: TextFieldState = rememberTextFieldState(),
    onSubmitEdit: () -> Unit = {},
    editMaterial: (() -> Unit)? = null,
) {
    val save: (String) -> Unit = { value -> if (!saving) onSave(value) }
    val label = if (editing) row.editLabel ?: row.label else row.label
    val editor = row.editable?.kind.takeIf { languageAim == null }
    val today = LocalDate.now(goalZone(timeZone))
    val offered = targetDateBounds(today)

    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.Top) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            // Only the row's own text field takes the place of its value; a sheet or dialog opens over it.
            if (!(editing && editor == EditorKind.Text)) {
                Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.Bottom) {
                        row.instrument?.let { InstrumentMark(it, Modifier.size(24.dp)) }
                        if (row.value.isNotEmpty()) {
                            Text(
                                row.value,
                                fontWeight = FontWeight.Medium,
                                style = MaterialTheme.typography.bodyLarge,
                            )
                        }
                        row.badge?.let {
                            Text(
                                it,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.labelSmall,
                            )
                        }
                    }
                }
            } else {
                Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }

            if (editing && editor == EditorKind.Text) {
                TextEditor(label, editValue, editLimit(row.editable), editField, onSubmitEdit)
            } else if (editing && editor == EditorKind.Script) {
                ReadingScriptList(
                    row.scriptChoices,
                    row.scriptChoices.firstOrNull { it.code.value == editValue }?.code,
                    onPick = { save(it.value) },
                    pending = saving,
                )
            } else {
                RowNote(row)
                row.suggestedDate?.takeIf { it in offered }?.let { date ->
                    OutlinedButton(onClick = { save(date.toString()) }, enabled = !saving, modifier = Modifier.padding(top = 6.dp)) {
                        Text(stringResource(R.string.onboarding_use_this_date))
                    }
                }
                val choiceDates = row.choiceDates.filter { it in offered }
                if (choiceDates.isNotEmpty()) {
                    FlowRow(modifier = Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        choiceDates.forEach { date ->
                            OutlinedButton(onClick = { save(date.toString()) }, enabled = !saving) {
                                Text(formatDate(date, currentLocale(), DateStyle.Short))
                            }
                        }
                    }
                }
            }

            if (failed) {
                Text(
                    stringResource(R.string.onboarding_save_failed),
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }

        if (editMaterial != null || (row.editable != null && !(editing && (editor == EditorKind.Text || editor == EditorKind.Script)))) {
            IconButton(onClick = editMaterial ?: { onEdit(true) }, modifier = Modifier.iconButtonEdge(ButtonEdge.End)) {
                Icon(
                    // A row whose edit is a list of choices opens them, as main's own pickers do.
                    painterResource(
                        if (languageAim != null ||
                            editor == EditorKind.Focus ||
                            editor == EditorKind.Instrument ||
                            editor == EditorKind.Purpose
                        ) {
                            R.drawable.ic_expand_more
                        } else {
                            R.drawable.ic_edit
                        },
                    ),
                    contentDescription = stringResource(R.string.onboarding_edit_fact, row.label),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }

    if (editing && editor == EditorKind.Date) {
        TargetDatePicker(
            today = today,
            initial = runCatching { LocalDate.parse(editValue) }.getOrNull(),
            onDismiss = { onEdit(false) },
            onPick = { save(it.toString()) },
        )
    }
    if (editing && editor == EditorKind.Focus) {
        com.zoonk.android.feature.plan.LanguageFocusSheet(
            value = editValue,
            callsRequirePlus = callsRequirePlus,
            onDismiss = { onEdit(false) },
            onPick = save,
            pending = saving,
            failed = failed,
        )
    }
    if (editing && editor == EditorKind.Purpose) {
        PurposeSheet(value = editValue, onDismiss = { onEdit(false) }, onPick = save, pending = saving, failed = failed)
    }
    if (editing && instruments != null) {
        InstrumentSheet(instruments, editValue, onDismiss = { onEdit(false) }, onPick = save, pending = saving, failed = failed)
    }
    if (editing && languageAim != null) {
        com.zoonk.android.feature.plan.LanguageAimSheet(
            languageAim.aim?.value,
            languageAim.choices,
            onDismiss = { onEdit(false) },
            onPick = save,
            pending = saving,
            failed = failed,
            label = languageAim.label,
        )
    }
    if (editing && country != null) {
        CountrySheet(
            title = stringResource(R.string.onboarding_variety_title),
            suggested = country.suggested.choices(),
            language = country.draft.language,
            selected = country.contentCountry?.code,
            onPick = { it?.let { picked -> save(picked.code) } },
            onDismiss = { onEdit(false) },
            pending = saving,
            failed = failed,
        )
    }
    if (editing && variety != null) {
        VarietySheet(variety, onDismiss = { onEdit(false) }, onPick = { save(it.orEmpty()) }, pending = saving, failed = failed)
    }
}

private fun PathUnderstoodGoal.variety() =
    draft.targetLanguage
        ?.takeIf {
            regionChoices.isNotEmpty()
        }?.let { Variety(it, draft.targetRegion, regionChoices) }

@Composable
private fun RowNote(row: UnderstoodRow) {
    val context = LocalContext.current
    if (row.note == null && row.source == null) return
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val sourceText = row.source?.let { stringResource(R.string.onboarding_source, sourceName(it)) }

    val text =
        buildAnnotatedString {
            row.note?.let(::append)
            if (row.note != null && row.source != null) append(FACT_SEPARATOR)
            val source = row.source
            if (source != null && sourceText != null) {
                withLink(
                    LinkAnnotation.Clickable(
                        tag = source.url,
                        styles = TextLinkStyles(SpanStyle(color = muted)),
                        linkInteractionListener = { openWebPage(context, source.url) },
                    ),
                ) { append("$sourceText ↗") }
            }
        }
    if (row.materialWarning) {
        IconNote(R.drawable.ic_warning, text, color = MaterialTheme.colorScheme.error)
    } else {
        LinkText(text, color = muted, style = MaterialTheme.typography.bodySmall)
    }
}

/** The row's words in a field; Done on the keyboard saves them, as the bar's Save does. */
@Composable
private fun TextEditor(
    label: String,
    initial: String,
    maxLength: Int,
    state: TextFieldState,
    onSubmit: () -> Unit,
) {
    val focus = remember { FocusRequester() }

    OutlinedTextField(
        state = state,
        modifier = Modifier.fillMaxWidth().focusRequester(focus).semantics { contentDescription = label },
        maxLength = maxLength,
        lineLimits = TextFieldLineLimits.SingleLine,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
        onKeyboardAction = { onSubmit() },
    )
    LaunchedEffect(Unit) {
        state.setTextAndPlaceCursorAtEnd(initial)
        focus.requestFocus()
    }
}

private fun sourceName(source: RowSource): String {
    val title = source.title?.trim()?.takeIf { it.isNotEmpty() && it.length <= MAX_SOURCE_TITLE_LENGTH }
    return title ?: runCatching {
        java.net
            .URI(source.url)
            .host
            ?.removePrefix("www.")
    }.getOrNull() ?: source.url
}

private fun editValue(
    goal: PathUnderstoodGoal,
    row: UnderstoodRow,
): String =
    when (row.editable) {
        null, EditableField.TargetRegion, EditableField.ReadingScript, EditableField.ContentCountry, EditableField.Purpose,
        EditableField.Instrument,
        -> {
            row.editDefault ?: row.value
        }

        EditableField.DisplayName -> {
            goal.draft.displayName.orEmpty()
        }

        EditableField.LanguageFocus -> {
            goal.languageFocus?.value.orEmpty()
        }

        EditableField.TargetDate -> {
            goal.draft.targetDate?.toString() ?: row.editDefault.orEmpty()
        }

        else -> {
            goal.draft.details
                .text(row.editable.key)
                .orEmpty()
        }
    }

private fun draftEdit(
    field: EditableField,
    goal: Int,
    value: String,
): PathOnboardingDraftEdit =
    when (field) {
        EditableField.ContentCountry -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditContentCountryValue(
                PathOnboardingDraftEditContentCountry(PathOnboardingDraftEditContentCountry.Field.CONTENT_COUNTRY, goal.toLong(), value),
            )
        }

        EditableField.Instrument -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditInstrumentValue(
                PathOnboardingDraftEditInstrument(
                    PathOnboardingDraftEditInstrument.Field.INSTRUMENT,
                    goal.toLong(),
                    InstrumentId.entries.first { it.value == value },
                ),
            )
        }

        EditableField.ReadingScript -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditReadingScriptValue(
                PathOnboardingDraftEditReadingScript(
                    PathOnboardingDraftEditReadingScript.Field.READING_SCRIPT,
                    goal.toLong(),
                    ReadingScript.entries.first { it.value == value },
                ),
            )
        }

        EditableField.Purpose -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditPurposeValue(
                PathOnboardingDraftEditPurpose(
                    PathOnboardingDraftEditPurpose.Field.PURPOSE,
                    goal.toLong(),
                    PathOnboardingDraftEditPurpose.Value.entries.first { it.value == value },
                ),
            )
        }

        EditableField.LanguageFocus -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditLanguageFocusValue(
                PathOnboardingDraftEditLanguageFocus(
                    PathOnboardingDraftEditLanguageFocus.Field.LANGUAGE_FOCUS,
                    goal.toLong(),
                    PathOnboardingDraftEditLanguageFocus.Value.entries.firstOrNull { it.value == value }
                        ?: PathOnboardingDraftEditLanguageFocus.Value.BALANCED,
                ),
            )
        }

        EditableField.TargetRegion -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditTargetRegionValue(
                PathOnboardingDraftEditTargetRegion(
                    PathOnboardingDraftEditTargetRegion.Field.TARGET_REGION,
                    goal.toLong(),
                    value.ifEmpty { null },
                ),
            )
        }

        EditableField.DisplayName -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditNameValue(
                PathOnboardingDraftEditName(PathOnboardingDraftEditName.Field.DISPLAY_NAME, goal.toLong(), value),
            )
        }

        EditableField.TargetDate -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditTargetDateValue(
                PathOnboardingDraftEditTargetDate(
                    PathOnboardingDraftEditTargetDate.Field.TARGET_DATE,
                    goal.toLong(),
                    LocalDate.parse(value).toKotlinLocalDate(),
                ),
            )
        }

        else -> {
            PathOnboardingDraftEdit.PathOnboardingDraftEditDetailsValue(
                PathOnboardingDraftEditDetails(
                    PathOnboardingDraftEditDetails.Field.entries.first { it.value == field.key },
                    goal.toLong(),
                    value,
                ),
            )
        }
    }

private fun editLimit(field: EditableField?): Int = if (field == EditableField.DisplayName) MAX_GOAL_NAME_LENGTH else MAX_ANSWER_LENGTH

private const val MAX_SOURCE_TITLE_LENGTH = 40
private const val MAX_GOAL_NAME_LENGTH = 120
