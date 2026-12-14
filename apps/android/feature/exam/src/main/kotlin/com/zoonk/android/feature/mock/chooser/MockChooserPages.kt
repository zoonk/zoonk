package com.zoonk.android.feature.mock.chooser

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.feature.mock.DurationBar
import com.zoonk.android.feature.mock.MockPreparingNote
import com.zoonk.android.feature.mock.MockSummaryRow
import com.zoonk.android.feature.plan.WhileShown
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.feature.writing.choiceLine
import com.zoonk.android.feature.writing.gradingReturnsLine
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.controlInk
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.isMainKey
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.DetailPage
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MockOption
import com.zoonk.api.models.MockOptionSectionsInner
import com.zoonk.api.models.MockOptions
import com.zoonk.api.models.MockOptionsRequested
import kotlinx.coroutines.delay
import java.time.LocalDate
import kotlin.time.Duration.Companion.seconds

@Composable
internal fun PracticeChooser(
    view: MockOptions,
    viewModel: MockChooserViewModel,
    navigator: AppNavigator,
    listState: LazyListState,
    replacementFocus: FocusRequester? = null,
    onStart: () -> Unit = {},
    readAgain: suspend () -> Unit = {},
) {
    val busy by viewModel.busy.collectAsStateWithLifecycle()
    val refusal = viewModel.refusal.collectAsStateWithLifecycle().value
    val failed by viewModel.failed.collectAsStateWithLifecycle()
    // Every mock exam is the real paper, so half of one isn't offered.
    val options = view.options.filterNot { it.kind == MockOption.Kind.UNKNOWN_DEFAULT_OPEN_API || it.kind == MockOption.Kind.HALF }
    var picked by rememberSaveable(view.goalId) { mutableStateOf<String?>(null) }
    val option = options.firstOrNull { it.key == picked }
    val severalDays = options.count { it.kind == MockOption.Kind.FULL } > 1
    val open = view.access == MockOptions.Access.OPEN
    // The exam, or each of its tests and all of them, then one subject at a time.
    val tests = if (severalDays) 0 else examTests(options)
    val leads = { it: MockOption -> it.kind != MockOption.Kind.AREA }
    val longest = options.maxOfOrNull { it.minutes } ?: 0L
    val examChoices = practiceChoices(options.filter(leads), severalDays, tests, refusal = refusal)
    val subjectChoices = practiceChoices(options.filterNot(leads), severalDays, 0, refusal = refusal)
    val blocked = option?.hasWrittenTest() == true && refusal is MockStartOutcome.GradesUsed
    val pickedChoice = option?.let { pendingChoice(it, refusal) }
    val examTitle =
        if (tests >
            1
        ) {
            pluralStringResource(R.plurals.mock_chooser_exam_tests, tests, tests)
        } else {
            stringResource(R.string.mock_chooser_the_exam)
        }
    val restTitle = stringResource(R.string.mock_chooser_one_subject)
    val signUp = refusal == MockStartOutcome.SignUpRequired
    val preparing =
        !blocked && pickedChoice == null && !signUp &&
            view.requested?.let { it.status == MockOptionsRequested.Status.PREPARING && it.shape == option?.shape } == true
    WhileShown(preparing) {
        while (true) {
            delay(READ_AGAIN)
            readAgain()
        }
    }

    // The bar's button becomes Subscribe once a Start met the lock, until a purchase opens the mocks.
    val triedLocked by viewModel.triedLocked.collectAsStateWithLifecycle()
    val gated = triedLocked && !open
    val mainAction = {
        when {
            gated -> {
                navigator.open(AppRoute.Subscription)
            }

            signUp -> {
                navigator.open(AppRoute.Login)
            }

            pickedChoice != null || preparing -> {
                navigator.showRoot(AppTab.Today)
            }

            option != null && !busy && !blocked -> {
                onStart()
                if (open) viewModel.start(option.shape) else viewModel.tryLocked()
            }
        }
    }
    val action: @Composable (Modifier) -> Unit = { modifier ->
        val label =
            when {
                gated -> R.string.subscription_subscribe
                signUp -> R.string.limit_create_account
                pickedChoice != null -> R.string.essay_choose_on_today
                preparing -> R.string.mock_preparing_keep_studying
                else -> R.string.mock_chooser_start
            }
        Button(
            busy = busy,
            onClick = mainAction,
            modifier = replacementFocus?.let { modifier.focusMoveTarget(it) } ?: modifier,
            enabled = gated || signUp || pickedChoice != null || preparing || (option != null && !blocked),
        ) { Text(stringResource(label)) }
    }

    ChooserPage(
        listState = listState,
        onEnter = mainAction,
        note =
            when {
                gated -> ({ MockGate() })

                signUp -> ({ GateWords(title = stringResource(R.string.limit_sign_up_required), line = null) })

                preparing -> (
                    {
                        key(picked) {
                            MockPreparingNote(
                                stringResource(R.string.mock_preparing_chooser_title),
                                viewModel.goalId.toString(),
                                "mockChooser",
                                viewModel.paperWait,
                                readAgain,
                            )
                        }
                    }
                )

                blocked && pickedChoice == null -> (
                    {
                        Text(gradingReturnsLine(refusal.returnsOn), style = MaterialTheme.typography.bodyMedium)
                    }
                )

                failed -> ({ StartFailed() })

                else -> null
            },
        bar = { TaskActions { main -> action(main) } },
        aside =
            view.lastMock?.let { last ->
                {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        SectionHeader(stringResource(R.string.mock_chooser_last_mock))
                        MockSummaryRow(
                            last,
                            onOpen = last.blockId?.let { { navigator.open(AppRoute.Mock(it.toString())) } },
                            stacked = true,
                        )
                    }
                }
            },
    ) { asideBeside ->
        item(key = "hero", contentType = "hero") {
            PageTitleRow(stringResource(R.string.mock_chooser_bar_title))
        }
        // One pick across both lists, as on main: the subjects are a titled group of the same choice.
        item(key = "choices", contentType = "choices") {
            Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (subjectChoices.isNotEmpty() || tests > 1) SectionHeader(examTitle)
                    ChoiceRows(examChoices, picked, longest, onEnter = mainAction) { if (!busy) picked = it }
                }
                if (subjectChoices.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        SectionHeader(restTitle)
                        ChoiceRows(subjectChoices, picked, longest, onEnter = mainAction) { if (!busy) picked = it }
                    }
                }
            }
        }
    }
}

/**
 * The page's column, with the picked mock beside it where there's room, as main's aside, over the
 * bottom bar that holds Start at every width, with what the last Start found as its [note].
 */
@Composable
private fun ChooserPage(
    listState: LazyListState,
    onEnter: () -> Unit,
    note: (@Composable () -> Unit)?,
    bar: @Composable ColumnScope.() -> Unit,
    aside: (@Composable ColumnScope.() -> Unit)?,
    content: LazyListScope.(asideBeside: Boolean) -> Unit,
) {
    // Main's screen Enter: a focused control that acts (the last mock, the bar's button, a notice's
    // action) keeps its own, and only an Enter none of them took starts; the picks hand theirs over.
    val noteRoom = rememberBarNoteRoom(listState)
    Column(Modifier.screenKeys { event -> enterTakes(event, onEnter) }) {
        DetailPage(
            aside = aside,
            asideLabel = stringResource(R.string.mock_chooser_last_mock),
            modifier = Modifier.weight(1f),
            listState = listState,
            noteRoom = noteRoom,
            content = content,
        )
        BottomBar(note = note, noteRoom = noteRoom, content = bar)
    }
}

/** The gate a free learner meets on Start, over the bar that now says Subscribe. */
@Composable
private fun MockGate() {
    TrackShown(AnalyticsEvent.SubscriptionGateShown)
    GateWords(title = stringResource(R.string.challenge_mock_gate), line = null)
}

/** Why the last Start failed, over the bar where Start was pressed (the bar's note reads it out). */
@Composable
private fun StartFailed() {
    Text(
        stringResource(R.string.mock_chooser_failed),
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

private fun MockOption.hasWrittenTest(): Boolean =
    kind == MockOption.Kind.WRITTEN ||
        (
            kind == MockOption.Kind.FULL &&
                (written.isNotEmpty() || sections.orEmpty().any { it.kind == MockOptionSectionsInner.Kind.WRITTEN })
        )

private fun pendingChoice(
    option: MockOption,
    refusal: MockStartOutcome?,
): List<String>? =
    option.availability?.choiceGroups
        ?: option.sections.orEmpty().firstNotNullOfOrNull { it.availability?.choiceGroups }
        ?: (refusal as? MockStartOutcome.NeedsChoice)?.choiceGroups?.takeIf { option.hasWrittenTest() }

@Composable
private fun rowLimit(
    option: MockOption,
    refusal: MockStartOutcome?,
): String? {
    val groups = pendingChoice(option, refusal)
    val used = refusal as? MockStartOutcome.GradesUsed
    return when {
        groups != null -> {
            choiceLine(groups)
        }

        used != null && option.hasWrittenTest() -> {
            val date = used.returnsOn
            if (date == null || !date.isAfter(LocalDate.now().plusDays(1))) {
                stringResource(R.string.exam_coming_tomorrow)
            } else {
                formatDate(date, currentLocale())
            }
        }

        else -> {
            null
        }
    }
}

/** Enter runs [action] once per press, as main's screen keys do, and is spent whether held or not. */
private fun enterTakes(
    event: KeyEvent,
    action: () -> Unit,
): Boolean {
    if (!event.isMainKey) return false
    if (event.type == KeyEventType.KeyDown && event.nativeKeyEvent.repeatCount == 0) action()
    return true
}

internal data class RowChoice(
    val key: String,
    val label: String,
    val description: String?,
    val questions: String?,
    val minutes: Long,
    /** Why the choice can't be taken now, under its description. */
    val note: String? = null,
    val gradingLimit: Boolean = false,
)

@Composable
private fun mockOptionDetail(
    option: MockOption,
    severalDays: Boolean,
): String? {
    if (option.kind == MockOption.Kind.AREA) return null
    val sections = option.sections.orEmpty()
    val facts = mutableListOf<String>()
    if (severalDays && (option.kind == MockOption.Kind.OBJECTIVE || option.kind == MockOption.Kind.WRITTEN)) {
        facts += stringResource(R.string.mock_chooser_day, (option.day ?: 1).toInt())
    }
    facts += sections.mapNotNull { it.session }.distinct()
    if (option.areas.isNotEmpty()) facts += formatList(option.areas, currentLocale())
    if (option.kind != MockOption.Kind.WRITTEN) {
        for (name in option.written) {
            facts += name
            val count = sections.firstOrNull { it.kind == MockOptionSectionsInner.Kind.WRITTEN && it.name == name }?.questions?.toInt()
            if (option.questions > 0 && count != null && count > 0) {
                facts += pluralStringResource(R.plurals.exam_questions, count, count)
            }
        }
    }
    return facts.factsLine().ifEmpty { null }
}

@Composable
private fun practiceChoices(
    options: List<MockOption>,
    severalDays: Boolean,
    tests: Int,
    refusal: MockStartOutcome?,
): List<RowChoice> =
    options.map { option ->
        RowChoice(
            key = option.key,
            label = mockOptionName(option, severalDays, tests),
            description = mockOptionDetail(option, severalDays),
            questions = mockOptionQuestions(option),
            minutes = option.minutes,
            note = rowLimit(option, refusal),
            gradingLimit = refusal is MockStartOutcome.GradesUsed && pendingChoice(option, refusal) == null,
        )
    }

/** Main's `ChoiceRows`: one pick of a few, each with its name over its length, its size at the end. */
@Composable
private fun ChoiceRows(
    choices: List<RowChoice>,
    picked: String?,
    longest: Long,
    onEnter: () -> Unit,
    onPick: (String) -> Unit,
) {
    Column(Modifier.bleed(LIST_ITEM_INSET).selectableGroup()) {
        choices.forEachIndexed { index, choice ->
            if (index > 0) ListDivider(besideHighlight = choice.key == picked || choices[index - 1].key == picked)
            ChoiceRow(choice, selected = choice.key == picked, longest = longest, onEnter = onEnter) { onPick(choice.key) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ChoiceRow(
    choice: RowChoice,
    selected: Boolean,
    longest: Long,
    onEnter: () -> Unit,
    onClick: () -> Unit,
) {
    // At large text the counts move under the bar, so the name keeps its whole words.
    val stacked = LocalDensity.current.fontScale >= STACK_SCALE
    val dataStyle = MaterialTheme.zoonkType.data.copy(fontSize = MaterialTheme.typography.labelMedium.fontSize)
    val interaction = remember { MutableInteractionSource() }
    val size: @Composable () -> Unit = {
        choice.questions?.let { Text(it, style = dataStyle) }
        Text(minutesText(choice.minutes), style = dataStyle)
    }

    ListRow(
        headline = {
            Text(choice.label, style = MaterialTheme.typography.bodyLarge.balanced())
        },
        modifier =
            Modifier
                .onPreviewKeyEvent { event -> enterTakes(event, if (selected) onEnter else onClick) }
                .selectable(
                    selected = selected,
                    interactionSource = interaction,
                    indication = null,
                    role = Role.RadioButton,
                    onClick = onClick,
                ),
        interactionSource = interaction,
        highlighted = selected,
        highlightColor = MaterialTheme.zoonk.selectedTint,
        footer = {
            Column {
                DurationBar(choice.minutes, longest, Modifier.padding(top = 8.dp, bottom = 2.dp))
                if (stacked) size()
                choice.description?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                choice.note?.let {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (choice.gradingLimit) {
                            Icon(
                                painterResource(R.drawable.ic_schedule),
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                        Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        },
        meta =
            if (stacked) {
                null
            } else {
                (
                    {
                        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(6.dp)) { size() }
                    }
                )
            },
        trailing = { RadioButton(selected = selected, onClick = null, modifier = Modifier.controlInk()) },
    )
}

private val READ_AGAIN = 15.seconds
private const val STACK_SCALE = 1.5f
