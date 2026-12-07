package com.zoonk.android.feature.speaking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.conversation.CallLimitMessage
import com.zoonk.android.feature.conversation.CallRequest
import com.zoonk.android.feature.conversation.CallStartModel
import com.zoonk.android.feature.conversation.CallStarter
import com.zoonk.android.feature.conversation.OpenStartedCall
import com.zoonk.android.feature.conversation.criterionGloss
import com.zoonk.android.feature.conversation.inLanguage
import com.zoonk.android.feature.conversation.spokenList
import com.zoonk.android.feature.conversation.taskActivity
import com.zoonk.android.feature.conversation.taskMinutes
import com.zoonk.android.feature.conversation.taskRoleLabel
import com.zoonk.android.feature.subscription.SubscribeGate
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.WritingWait
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.components.needsAccount
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.SpeakingPaper
import com.zoonk.api.models.SpeakingPaperTask
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.math.roundToLong

/** Where a paper's screens lead. */
internal class SpeakingActions(
    val start: CallStarter,
    val open: (AppRoute) -> Unit,
    val openWeb: (String) -> Unit,
    val refused: suspend (UUID) -> Unit,
)

/** `/speaking`: the active goal's exam speaking paper, each task practiced on a call. */
@Composable
fun SpeakingScreen(
    route: AppRoute.Speaking,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val context = LocalContext.current
    val summary by app.learnerSummary.summary.collectShown()
    val goalId = summary.value?.activeGoalId
    val actions =
        remember(navigator) {
            SpeakingActions(
                start = app.conversations,
                open = navigator::open,
                openWeb = { openWebPage(context, it) },
                refused = app.speaking::refused,
            )
        }

    BoxWithConstraints {
        // The paper's column, its margins included, names where the way back sits; beside the aside the page has no centered column.
        val besideAside = supportingPaneBeside(maxWidth)
        PageScaffold(
            onBack = { navigator.back() },
            title = { Text(stringResource(R.string.speaking_title)) },
            columnWidth = if (besideAside) Dp.Unspecified else PAGE_WIDTH + pageMargin() * 2,
        ) { padding ->
            Box(Modifier.padding(padding)) {
                if (goalId == null) {
                    PageLoading()
                } else {
                    SpeakingContent(app.speaking.paper(goalId), goalId, route.task, actions)
                }
            }
        }
    }
}

@Composable
internal fun SpeakingContent(
    paper: Resource<SpeakingRead>,
    goalId: UUID,
    openTask: String?,
    actions: SpeakingActions,
) {
    val load by paper.collectShown()
    val scope = rememberCoroutineScope()
    when (val state = load) {
        LoadState.Idle, LoadState.Loading -> {
            PageLoading()
        }

        is LoadState.Failed -> {
            LoadFailedMessage(onRetry = { scope.launch { paper.refresh() } })
        }

        LoadState.Empty -> {
            LoadFailedMessage(onRetry = { scope.launch { paper.refresh() } })
        }

        is LoadState.Loaded -> {
            when (val read = state.value) {
                // Main sends a goal that isn't a language's to its exam page, where its speaking is.
                SpeakingRead.NotLanguage -> LaunchedEffect(Unit) { actions.open(AppRoute.Exam) }

                is SpeakingRead.Paper -> Paper(read.paper, goalId, openTask, actions)
            }
        }
    }
}

@Composable
private fun Paper(
    paper: SpeakingPaper,
    goalId: UUID,
    openTask: String?,
    actions: SpeakingActions,
) {
    val hero: @Composable (titled: Boolean) -> Unit = { PaperHero(paper, it) }
    OpenStartedCall(speakingStart(goalId, actions.start) { actions.refused(goalId) }) { actions.open(AppRoute.Conversation(it.toString())) }
    PageWithSupportingPane(supportingPane = { Column(Modifier.padding(24.dp)) { hero(false) } }) { beside ->
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            contentPadding = pagePadding(),
        ) {
            if (!beside) item(key = "hero") { Box(Modifier.pageItem().padding(bottom = 24.dp)) { hero(true) } }
            item(key = "paper") {
                SpeakingPaperSection(
                    paper = paper,
                    goalId = goalId,
                    openTask = openTask,
                    start = actions.start,
                    open = actions.open,
                    openWeb = actions.openWeb,
                    onRefused = { actions.refused(goalId) },
                    modifier = Modifier.pageItem(),
                    title = stringResource(R.string.speaking_tasks),
                )
            }
        }
    }
}

@Composable
private fun PaperHero(
    paper: SpeakingPaper,
    titled: Boolean,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // In the page's column it's the page's title; in the aside it's only a heading.
        Text(
            paper.title,
            if (titled) Modifier.pageTitle() else Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineMedium,
        )
        Text(
            pluralStringResource(
                R.plurals.speaking_facts,
                paper.tasks.size,
                paper.tasks.size,
                taskMinutes(paper.minutes.min, paper.minutes.max),
            ),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
    }
}

private fun Modifier.pageItem(): Modifier = widthIn(max = PAGE_WIDTH).fillMaxWidth()

private val PAGE_WIDTH = 720.dp

/** [goalId]'s speaking task start, which the page holding the paper opens with [OpenStartedCall], above the list the paper scrolls in. */
@Composable
fun speakingStart(
    goalId: UUID,
    start: CallStarter,
    refused: suspend () -> Unit,
): CallStartModel = viewModel(key = "speaking-start:$goalId") { CallStartModel(start, GenerationKind.ExamSpeaking, refused) }

/**
 * Main's `SpeakingPaperSection`, for the speaking page and the exam page: the paper's tasks, each
 * opening to its criteria and its Start, with the card written on the learner's tap and the call opened by the page's
 * [OpenStartedCall] on [speakingStart]. [title] null
 * names it Speaking with the paper's title beside it; [from] is the conversation route's `from`.
 * The task [openTask] names starts open and scrolled into view.
 */
@Composable
fun SpeakingPaperSection(
    paper: SpeakingPaper,
    goalId: UUID,
    openTask: String?,
    start: CallStarter,
    open: (AppRoute) -> Unit,
    openWeb: (String) -> Unit,
    onRefused: suspend () -> Unit,
    modifier: Modifier = Modifier,
    title: String? = null,
    from: String? = null,
) {
    val locked = paper.access == SpeakingPaper.Access.PLUS_REQUIRED
    val model = speakingStart(goalId, start, onRefused)
    val paused = paper.access == SpeakingPaper.Access.CALLS_PAUSED
    var started by rememberSaveable { mutableStateOf<String?>(null) }
    val writing by model.writing.generationId.collectAsStateWithLifecycle()
    val busy = model.state == CallStartModel.State.Starting || writing != null
    val openCall = { id: UUID -> open(AppRoute.Conversation(id.toString(), from = from)) }
    val startTask = { key: String ->
        started = key
        model.start(CallRequest.ExamSpeaking(goalId, key))
    }
    val actions = SpeakingActions(start, open, openWeb) { onRefused() }

    Column(modifier) {
        Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionHeader(title ?: stringResource(R.string.speaking_section), detail = if (title == null) paper.title else null)
            if (paused || model.state == CallStartModel.State.Paused) CallsPaused()
        }
        paper.tasks.forEachIndexed { index, task ->
            if (index > 0) HorizontalDivider()
            TaskRow(
                task = task,
                index = index,
                paper = paper,
                openAtFirst = task.key == openTask,
                locked = locked,
                paused = paused,
                busy = busy,
                starting = model.state == CallStartModel.State.Starting && started == task.key,
                refused = model.state == CallStartModel.State.PlusRequired && started == task.key,
                onStart = { startTask(task.key) },
                onSubscribe = { open(AppRoute.Subscription) },
                onLastResult = openCall,
                note = if (started == task.key) ({ StartNote(model, actions) }) else null,
            )
        }
        if (writing != null) {
            WritingWait(model.writing, hint = stringResource(R.string.speaking_opens_when_ready), modifier = Modifier.padding(top = 16.dp))
        }
        val official = stringResource(R.string.speaking_official_format)
        Text(
            buildAnnotatedString {
                withLink(
                    LinkAnnotation.Clickable(
                        tag = "official-format",
                        styles = TextLinkStyles(SpanStyle(fontWeight = FontWeight.Medium, textDecoration = TextDecoration.Underline)),
                    ) { openWeb(paper.source) },
                ) { append(official) }
            },
            Modifier.padding(top = 16.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

/** Main's paused-calls notice, the same for everyone. */
@Composable
internal fun CallsPaused(modifier: Modifier = Modifier) {
    OutlinedCard(modifier.fillMaxWidth()) {
        Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(painterResource(R.drawable.ic_call_end), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.conversation_paused_title), style = MaterialTheme.typography.titleSmall)
                Text(
                    stringResource(R.string.conversation_paused),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

/** Why the last Start tapped didn't open, under its task: the limit that refused it, or that it failed. */
@Composable
private fun StartNote(
    model: CallStartModel,
    actions: SpeakingActions,
) {
    val limit = model.limit
    when {
        model.state == CallStartModel.State.Failed && limit != null -> {
            CallLimitMessage(
                limit,
                onCreateAccount = { actions.open(AppRoute.Login) },
                onSubscribe = { actions.open(AppRoute.Subscription) },
            )
        }

        model.state == CallStartModel.State.Failed -> {
            Text(
                stringResource(R.string.speaking_start_failed),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun TaskRow(
    task: SpeakingPaperTask,
    index: Int,
    paper: SpeakingPaper,
    openAtFirst: Boolean,
    locked: Boolean,
    paused: Boolean,
    busy: Boolean,
    starting: Boolean,
    refused: Boolean,
    onStart: () -> Unit,
    onSubscribe: () -> Unit,
    onLastResult: (UUID) -> Unit,
    note: (@Composable () -> Unit)?,
) {
    val locale = currentLocale()
    var open by rememberSaveable(task.key) { mutableStateOf(openAtFirst) }
    // The gate shows once the learner tries a locked task, or the server refused its start (which locks the
    // paper), until a read of the paper says open again.
    var triedLocked by rememberSaveable(task.key) { mutableStateOf(false) }
    val gated = (triedLocked || refused) && locked
    val requester = remember { BringIntoViewRequester() }
    LaunchedEffect(openAtFirst) { if (openAtFirst) requester.bringIntoView() }
    val level = paper.level.value
    val prep =
        when {
            task.prepMinutes <= 0 -> {
                null
            }

            task.prepShared != null -> {
                val shared = requireNotNull(task.prepShared)
                stringResource(
                    R.string.speaking_prep_shared,
                    formatDuration((shared.minutes * 60).roundToLong(), locale),
                    spokenList(shared.tasks.map { it.toString() }, locale),
                )
            }

            else -> {
                stringResource(R.string.speaking_prep, formatDuration((task.prepMinutes * 60).roundToLong(), locale))
            }
        }
    val facts =
        listOfNotNull(
            taskRoleLabel(task.role == SpeakingPaperTask.Role.PARTNER),
            taskMinutes(task.minutes.min, task.minutes.max),
            prep,
        ).factsLine()
    val lastTry =
        task.lastTry?.let {
            when {
                it.rated == 0L -> stringResource(R.string.speaking_last_none)
                paper.level == SpeakingPaper.Level.UNKNOWN_DEFAULT_OPEN_API -> null
                it.atLevel > 0 -> stringResource(R.string.speaking_last_at, it.atLevel.toString(), it.rated.toString(), level)
                it.nearLevel > 0 -> stringResource(R.string.speaking_last_near, it.nearLevel.toString(), it.rated.toString(), level)
                else -> stringResource(R.string.speaking_last_below, level)
            }
        }
    ListRow(
        headline = { Text(taskActivity(task.activity, task.name)) },
        modifier = Modifier.bringIntoViewRequester(requester).bleed(LIST_ITEM_INSET),
        onClick = { open = !open },
        expanded = open,
        lead = { Text(formatNumber(index + 1.0, locale), style = MaterialTheme.zoonkType.data) },
        supporting = {
            Text(facts)
            lastTry?.let { Text(it) }
        },
    )
    if (open) {
        Column(
            Modifier.padding(start = listRowWordsStart() - LIST_ITEM_INSET, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                inLanguage(task.name, paper.language),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            Text(
                stringResource(R.string.speaking_rated_on, spokenList(task.criteria.map { criterionGloss(it.key, it.name) }, locale)),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            val lastResult: (@Composable () -> Unit)? =
                task.lastTry?.let { last ->
                    {
                        OutlinedButton(
                            onClick = { onLastResult(last.conversationId) },
                            size = ButtonSize.Small,
                        ) { Text(stringResource(R.string.speaking_last_result)) }
                    }
                }
            if (gated) {
                TrackShown(AnalyticsEvent.SubscriptionGateShown)
                SubscribeGate(stringResource(R.string.speaking_gate), onSubscribe, action = lastResult)
            } else {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!paused) {
                        OutlinedButton(
                            busy = starting,
                            onClick = { if (locked) triedLocked = true else onStart() },
                            enabled = !busy,
                            focusableWhenDisabled = true,
                            leadingIcon = { ButtonIcon(R.drawable.ic_play_arrow) },
                            size = ButtonSize.Small,
                        ) {
                            Text(stringResource(R.string.speaking_start_task))
                        }
                    }
                    lastResult?.invoke()
                }
                note?.invoke()
            }
        }
    }
}

/** Main's row into the exam's speaking paper, whose [title] names the exam and level ("DELE B2"). */
@Composable
fun SpeakingPracticeRow(
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    ListRow(
        headline = { Text(stringResource(R.string.speaking_eyebrow)) },
        modifier = modifier,
        onClick = onOpen,
        leading = { MarkIcon(R.drawable.ic_mic) },
    )
}
