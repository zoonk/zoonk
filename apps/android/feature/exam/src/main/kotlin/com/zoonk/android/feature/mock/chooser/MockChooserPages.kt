package com.zoonk.android.feature.mock.chooser

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.type
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.feature.mock.MockPreparingNote
import com.zoonk.android.feature.mock.MockSummaryRow
import com.zoonk.android.feature.plan.WhileShown
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.feature.writing.choiceAction
import com.zoonk.android.feature.writing.gradingReturnsLine
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.isMainKey
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.DetailPage
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.android.ui.theme.withTabularFigures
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
    val options = view.options.filterNot { it.kind == MockOption.Kind.HALF }
    var picked by rememberSaveable(view.goalId) { mutableStateOf<String?>(null) }
    val option = options.firstOrNull { it.key == picked }
    val severalDays = options.count { it.kind == MockOption.Kind.FULL } > 1
    val open = view.access == MockOptions.Access.OPEN
    // The exam, or each of its tests and all of them, then one subject at a time.
    val tests = if (severalDays) 0 else examTests(options)
    val leads = { it: MockOption -> it.kind != MockOption.Kind.AREA }
    val examTiles = mockTiles(options.filter(leads), severalDays, tests, refusal = refusal)
    val subjectTiles = mockTiles(options.filterNot(leads), severalDays, 0, refusal = refusal)
    val blocked = option?.hasWrittenTest() == true && refusal is MockStartOutcome.GradesUsed
    val pickedChoice = option?.let { pendingChoice(it, refusal) }
    val examTitle = stringResource(R.string.mock_chooser_the_exam)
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
                gated -> stringResource(R.string.subscription_subscribe)
                signUp -> stringResource(R.string.limit_create_account)
                pickedChoice != null -> choiceAction(pickedChoice)
                preparing -> stringResource(R.string.mock_preparing_keep_studying)
                else -> stringResource(R.string.mock_chooser_start)
            }
        Button(
            busy = busy,
            onClick = mainAction,
            modifier = replacementFocus?.let { modifier.focusMoveTarget(it) } ?: modifier,
            enabled = gated || signUp || pickedChoice != null || preparing || (option != null && !blocked),
        ) { Text(label) }
    }

    val lastMock: (@Composable ColumnScope.() -> Unit)? =
        view.lastMock?.let { last ->
            {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionHeader(stringResource(R.string.mock_chooser_last_mock))
                    MockSummaryRow(
                        last,
                        onOpen = last.blockId?.let { { navigator.open(AppRoute.Mock(it.toString())) } },
                    )
                }
            }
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

                option != null -> ({ OptionSize(option, severalDays, tests) })

                else -> null
            },
        bar = {
            TaskActions { main ->
                if (signUp && !gated) LogInAction(onClick = { navigator.open(AppRoute.Login) })
                action(main)
            }
        },
        aside = lastMock,
    ) { asideBeside ->
        item(key = "hero", contentType = "hero") {
            PageTitleRow(stringResource(R.string.mock_chooser_bar_title))
        }
        // One pick across both lists, as on main: the subjects are a titled group of the same choice.
        item(key = "choices", contentType = "choices") {
            Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (subjectTiles.isNotEmpty() || tests > 1) SectionHeader(examTitle)
                    MockTiles(examTiles, picked, onEnter = mainAction, spanLast = true) { if (!busy) picked = it }
                }
                if (subjectTiles.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        SectionHeader(restTitle)
                        MockTiles(subjectTiles, picked, onEnter = mainAction) { if (!busy) picked = it }
                    }
                }
            }
        }
        if (!asideBeside && lastMock != null) {
            item(key = "lastMock") { Column(content = lastMock) }
        }
    }
}

/**
 * Start stays under the choices, with the previous result beside them where there's room.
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
    DetailPage(
        aside = aside,
        asideLabel = stringResource(R.string.mock_chooser_last_mock),
        modifier = Modifier.screenKeys { event -> enterTakes(event, onEnter) },
        listState = listState,
        noteRoom = noteRoom,
        mainBar = { BottomBar(note = note, noteRoom = noteRoom, content = bar) },
        content = content,
    )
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

@Composable
private fun OptionSize(
    option: MockOption,
    severalDays: Boolean,
    tests: Int,
) {
    Text(
        factsLine(mockOptionName(option, severalDays, tests), mockOptionSize(option)),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.zoonkType.data.withTabularFigures(),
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

/** A written test that used the day's gradings shows when they come back, on its own tile. */
@Composable
private fun tileLimit(
    option: MockOption,
    refusal: MockStartOutcome?,
): String? {
    val used = refusal as? MockStartOutcome.GradesUsed ?: return null
    if (!option.hasWrittenTest() || pendingChoice(option, refusal) != null) return null
    val date = used.returnsOn
    return if (date == null || !date.isAfter(LocalDate.now().plusDays(1))) {
        stringResource(R.string.exam_coming_tomorrow)
    } else {
        formatDate(date, currentLocale())
    }
}

/** Enter runs [action] once per press, as main's screen keys do, and is spent whether held or not. */
internal fun enterTakes(
    event: KeyEvent,
    action: () -> Unit,
): Boolean {
    if (!event.isMainKey) return false
    if (event.type == KeyEventType.KeyDown && event.nativeKeyEvent.repeatCount == 0) action()
    return true
}

@Composable
private fun mockTiles(
    options: List<MockOption>,
    severalDays: Boolean,
    tests: Int,
    refusal: MockStartOutcome?,
): List<MockTile> =
    options.map { option ->
        MockTile(
            key = option.key,
            label = mockOptionName(option, severalDays, tests),
            day = mockOptionDay(option, severalDays),
            lastPercent = option.lastPercent?.toInt(),
            limit = tileLimit(option, refusal),
            scored = option.questions > 0,
        )
    }

private val READ_AGAIN = 15.seconds
