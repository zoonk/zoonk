package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.conversation.CallStarter
import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.memory.MemoryUndo
import com.zoonk.android.feature.memory.MemoryUpdated
import com.zoonk.android.feature.subscription.SubscribeButton
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.OnVisitEnd
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LearnerBubble
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.richtext.MarkdownText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.StudyMission
import com.zoonk.api.models.StudyMissionMoment
import com.zoonk.api.models.TutorToolOffer
import com.zoonk.api.models.TutorToolOfferCountry
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

class TutorRoutes(
    val createAccount: () -> Unit,
    val signIn: () -> Unit,
    val subscribe: () -> Unit,
    val open: (AppRoute) -> Unit,
    val startCall: CallStarter,
)

@Composable
internal fun TutorThreadView(
    vm: TutorViewModel,
    thread: LoadState<TutorThread>,
    state: TutorConversationState,
    identity: TutorIdentity,
    suggestions: List<TutorSuggestion>,
    routes: TutorRoutes,
    modifier: Modifier = Modifier,
    page: TutorPage? = null,
    suggestionsInScroll: Boolean = false,
) {
    val coroutines = rememberCoroutineScope()
    ActOn(vm.answerRoute, routes.open)
    OnVisitEnd(vm, onEnd = vm::leave)

    Box(modifier.fillMaxSize()) {
        when {
            page != null -> {
                val loaded = (thread as? LoadState.Loaded)?.value
                Turns(vm, loaded ?: TutorThread.Empty, state, identity, routes, page) {
                    if (thread is LoadState.Failed) {
                        item(key = "failed", contentType = "failed") { LoadFailure(thread, vm, routes) }
                    } else if (loaded == null) {
                        item(key = "loading", contentType = "loading") { ConversationLoading(Modifier.height(LOADING_HEIGHT)) }
                    } else if (suggestionsInScroll && state.isEmpty(loaded) && state.offersSuggestions) {
                        item(key = "suggestions", contentType = "suggestions") {
                            Suggestions(suggestions, enabled = state.canAsk(loaded.turns), onSend = vm::send)
                        }
                    }
                }
            }

            thread is LoadState.Loaded -> {
                val turns = thread.value.turns
                if (state.isEmpty(thread.value)) {
                    EmptyThread(identity, suggestions.takeIf { state.offersSuggestions }.orEmpty(), state.canAsk(turns), vm::send)
                } else {
                    Turns(vm, thread.value, state, identity, routes)
                }
            }

            thread is LoadState.Failed -> {
                LoadFailure(thread, vm, routes, Modifier.align(Alignment.Center).padding(24.dp))
            }

            else -> {
                ConversationLoading(Modifier.fillMaxSize())
            }
        }
    }
}

@Composable
private fun LoadFailure(
    thread: LoadState.Failed,
    vm: TutorViewModel,
    routes: TutorRoutes,
    modifier: Modifier = Modifier,
) {
    val coroutines = rememberCoroutineScope()
    val failure = if (thread.error == ApiError.NotFound) TutorFailure.Gone else TutorFailure.Failed

    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(failureMessage(failure), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        if (failure == TutorFailure.Failed) {
            LoadFailureRetry(onRetry = { coroutines.launch { vm.thread.refresh() } }, inBar = false)
        } else {
            FailureAction(failure, routes, onRetry = { coroutines.launch { vm.thread.refresh() } })
        }
    }
}

@Composable
private fun Turns(
    vm: TutorViewModel,
    thread: TutorThread,
    state: TutorConversationState,
    identity: TutorIdentity,
    routes: TutorRoutes,
    page: TutorPage? = null,
    pending: LazyListScope.() -> Unit = {},
) {
    val list = rememberLazyListState()
    val sending = state.sending
    val latest = if (sending != null) SENDING else thread.turns.lastOrNull()?.id
    var shown by rememberSaveable { mutableStateOf<String?>(null) }
    val clock = LocalClock.current
    val today = remember(clock) { LocalDate.now(clock) }
    val days = thread.turns.map { it.day(clock.zone) }
    // A page opens with its hello, dated by the conversation's first day when that wasn't today.
    val firstDay = days.firstOrNull()?.takeIf { page != null && it != today }
    val leading = (if (firstDay != null) 1 else 0) + (if (page != null) 1 else 0) + (if (thread.hasMore) 1 else 0)
    val newDay = { day: LocalDate, before: LocalDate? -> day.takeIf { page != null && before != null && it != before } }

    // The latest question comes into view as it's asked, from its top, as main scrolls it.
    LaunchedEffect(latest) {
        if (latest == null || latest == shown) return@LaunchedEffect
        val index = leading + if (sending != null) thread.turns.size else thread.turns.lastIndex
        if (shown == null) list.scrollToItem(index) else list.animateScrollToItem(index)
        shown = latest
    }

    LazyColumn(
        state = list,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        firstDay?.let { day -> item(key = "first-day", contentType = "day") { DayLabel(day, today) } }
        page?.let { item(key = "greeting", contentType = "greeting") { TutorGreeting(it.greeting, it.greetingAction) } }
        pending()
        if (thread.hasMore) {
            item(key = "earlier", contentType = "earlier") { EarlierQuestions(state, vm::loadEarlier) }
        }
        itemsIndexed(thread.turns, key = { _, turn -> turn.id }, contentType = { _, _ -> "turn" }) { index, turn ->
            TurnView(
                turn = turn,
                vm = vm,
                state = state,
                identity = identity,
                routes = routes,
                others = thread.turns.count { it.isInProgress && it.id != turn.id },
                liveProposal = liveProposal(thread.turns)?.id,
                day = newDay(days[index], days.getOrNull(index - 1))?.let { { DayLabel(it, today) } },
                inPanel = page == null,
                newAbout = turn.topic != thread.turns.getOrNull(index - 1)?.topic,
            )
        }
        // The server's turn takes this one's place, laid out the same, so nothing moves when it arrives.
        if (sending != null) {
            item(key = SENDING, contentType = "turn") {
                val day = newDay(today, days.lastOrNull())
                TurnLayout(
                    sending.question,
                    sending.about.takeIf { page == null && sending.topic != thread.turns.lastOrNull()?.topic },
                    vm.scope,
                    identity.takeIf { page == null },
                    day?.let { { DayLabel(it, today) } },
                ) { Thinking(answerWords(inPanel = page == null)) }
            }
        }
    }
}

private fun TutorTurn.day(zone: ZoneId): LocalDate =
    java.time.Instant
        .ofEpochMilli(createdAt.toEpochMilliseconds())
        .atZone(zone)
        .toLocalDate()

@Composable
private fun DayLabel(
    day: LocalDate,
    today: LocalDate,
) {
    val locale = currentLocale()
    val label =
        when (day) {
            today -> stringResource(R.string.tutor_today)
            today.minusDays(1) -> stringResource(R.string.tutor_yesterday)
            else -> formatDate(day, locale, DateStyle.WeekdayDay, today)
        }

    // Main's `text-label`: uppercase for the eye, as written for TalkBack.
    Text(
        text = label.uppercase(locale),
        modifier = Modifier.fillMaxWidth().clearAndSetSemantics { text = AnnotatedString(label) },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.Center,
        style = MaterialTheme.zoonkType.label,
    )
}

/** The buddy's hello, which opens its page: its words across the page, as its answers there. */
@Composable
fun TutorGreeting(
    text: String,
    action: (@Composable () -> Unit)? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(text, style = MaterialTheme.zoonkType.message)
        action?.invoke()
    }
}

@Composable
private fun EarlierQuestions(
    state: TutorConversationState,
    onLoad: () -> Unit,
) {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (state.earlierFailed) {
            Text(
                text = stringResource(R.string.tutor_load_earlier_failed),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        OutlinedButton(onClick = onLoad, busy = state.loadingEarlier) { Text(stringResource(R.string.tutor_load_earlier)) }
    }
}

@Composable
private fun TurnView(
    turn: TutorTurn,
    vm: TutorViewModel,
    state: TutorConversationState,
    identity: TutorIdentity,
    routes: TutorRoutes,
    others: Int,
    liveProposal: java.util.UUID?,
    day: (@Composable () -> Unit)? = null,
    inPanel: Boolean = true,
    newAbout: Boolean = true,
) {
    // What a question is about shows on the first one and where it changes: another part of the lesson, or its answer once checked.
    TurnLayout(turn.question, turn.about.takeIf { inPanel && newAbout }, vm.scope, identity.takeIf { inPanel }, day) {
        // A finished or failed answer is read out once; while it streams nothing is, word by word.
        val finished = turn.status == TutorTurn.Status.Completed || turn.status == TutorTurn.Status.Failed
        Column(
            Modifier.semantics { if (finished) liveRegion = LiveRegionMode.Polite },
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Answer(turn, vm, state, routes, others, answerWords(inPanel))
        }
        if (turn.answer != null || turn.status != TutorTurn.Status.Running) {
            val change = turn.planChange
            if (change != null && vm.goalId != null) {
                TutorPlanChange(
                    change = change,
                    deciding = change.id in state.decidingChanges,
                    failed = change.id in state.failedDecisions,
                    repriced = change.id in state.repricedChanges,
                    live = change.id == liveProposal,
                    lessonId =
                        when (val scope = vm.scope) {
                            is TutorScope.Lesson -> scope.lessonId
                            is TutorScope.Step -> scope.lessonId
                            is TutorScope.Answer -> scope.lessonId
                            else -> null
                        },
                    onDecide = { vm.decidePlanChange(change, it) },
                )
            }
            turn.toolOffer?.let { offer ->
                val (save, apply) = offerWrite(vm, turn.id, offer, currentLocale().language)
                TutorOffer(offer, routes, save, apply, goalError = vm.goalNotice?.takeIf { it.turnId == turn.id }?.error)
            }
        }
        state.memoryChanges[turn.id]?.let { changes ->
            MemoryUpdated(
                changes = changes.map { it.shown },
                undo = state.memoryUndos[turn.id] ?: MemoryUndo.Offered,
                onUndo = { vm.undoMemory(turn.id) },
            )
        }
    }
}

/** The learner's question, then the buddy's [answer]: beside its face in a panel, across the page on the buddy's page. */
@Composable
private fun TurnLayout(
    question: String,
    about: TutorTurn.About?,
    scope: TutorScope,
    identity: TutorIdentity?,
    day: (@Composable () -> Unit)?,
    answer: @Composable ColumnScope.() -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        day?.invoke()
        Column(
            Modifier.fillMaxWidth().padding(start = AVATAR_SIZE + 12.dp).semantics(mergeDescendants = true) { heading() },
            horizontalAlignment = Alignment.End,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            about?.let {
                Text(
                    aboutLabel(it, scope),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
            LearnerBubble {
                Text(question, style = MaterialTheme.zoonkType.message)
            }
        }

        if (identity == null) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp), content = answer)
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.size(AVATAR_SIZE)) { TutorAvatar(identity, AVATAR_SIZE) }
                Column(Modifier.weight(1f).padding(top = 4.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = answer)
            }
        }
    }
}

@Composable
private fun Answer(
    turn: TutorTurn,
    vm: TutorViewModel,
    state: TutorConversationState,
    routes: TutorRoutes,
    others: Int,
    words: TextStyle,
) {
    val streaming = state.answeringId == turn.id
    val busy = state.answeringId != null || state.asking
    val failure = state.answerFailures[turn.id]
    val linksChecked = turn.id !in state.streamed
    val answer = turn.answer

    when {
        turn.status == TutorTurn.Status.Pending && !streaming -> {
            OutlinedButton(onClick = { vm.retryAnswer(turn.id) }, enabled = !busy && others == 0) {
                Text(stringResource(R.string.tutor_get_answer))
            }
        }

        turn.status == TutorTurn.Status.Failed -> {
            turn.answer?.let { AnswerText(it, linksChecked, routes.open, { id -> vm.openBlock(turn.id, id) }, vm.noticeFor(turn), words) }
            if (failure?.refusal != null || failure == TutorFailure.Unanswered) {
                Text(
                    stringResource(R.string.tutor_not_answered),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                if (failure == TutorFailure.Unanswered) {
                    FailureAction(failure, routes, onRetry = { vm.retryAnswer(turn.id) }, enabled = !busy && others == 0)
                }
            } else {
                Text(
                    text = if (failure.isGeneric) stringResource(R.string.tutor_answer_failed) else failureMessage(failure),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
                FailureAction(failure, routes, onRetry = { vm.retryAnswer(turn.id) }, enabled = !busy && others == 0)
            }
        }

        answer != null -> {
            AnswerText(answer, linksChecked, routes.open, { id -> vm.openBlock(turn.id, id) }, vm.noticeFor(turn), words)
            if (turn.status == TutorTurn.Status.Running && !streaming) CheckAgain(enabled = !busy && others == 0) { vm.checkAgain(turn.id) }
        }

        turn.status == TutorTurn.Status.Completed -> {
            Text(
                stringResource(R.string.tutor_no_answer),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = words,
            )
        }

        else -> {
            Thinking(words)
            if (turn.status == TutorTurn.Status.Running && !streaming) CheckAgain(enabled = !busy && others == 0) { vm.checkAgain(turn.id) }
        }
    }
}

/** Main's buddy page draws its answers at 15px; a panel's stay in the body size. */
@Composable
private fun answerWords(inPanel: Boolean): TextStyle = if (inPanel) MaterialTheme.typography.bodyMedium else MaterialTheme.zoonkType.message

@Composable
private fun Thinking(words: TextStyle) {
    Row(
        Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
        Text(
            stringResource(R.string.tutor_thinking),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = words,
        )
    }
}

/** Main names the failure itself only when it's about the session, Plus or a gone lesson. */
private val TutorFailure?.isGeneric: Boolean
    get() = this == null || this == TutorFailure.Failed || this == TutorFailure.Invalid

private fun TutorViewModel.noticeFor(turn: TutorTurn) = blockNotice?.takeIf { it.turnId == turn.id }

/** Unchecked links read as their words. A checked one opens Zoonk's page in the app, a step of the day through [onOpenBlock], or a website after asking. */
@Composable
fun AnswerText(
    answer: String,
    linksChecked: Boolean,
    onOpenRoute: (AppRoute) -> Unit,
    onOpenBlock: ((UUID) -> Unit)? = null,
    blockNotice: BlockNotice? = null,
    style: TextStyle = MaterialTheme.zoonkType.message,
) {
    var asked by remember { mutableStateOf<String?>(null) }
    val open: (String) -> Unit = { url ->
        val route = AppLink.parse(url)
        val blockId =
            (route as? AppRoute.Session)
                ?.takeIf { it.sessionId == null && it.goalId == null && !it.stopped }
                ?.blockId
                ?.toUuidOrNull()
        if (blockId != null && onOpenBlock != null) {
            onOpenBlock(blockId)
        } else if (route != null) {
            onOpenRoute(route)
        } else if (url.isWebAddress) {
            asked = url
        }
    }

    MarkdownText(
        markdown = answer,
        onOpenLink = open.takeIf { linksChecked },
        style = style,
    )

    blockNotice?.let {
        Text(
            text = stringResource(if (it.closed) R.string.tutor_step_closed else R.string.tutor_step_open_failed),
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = if (it.closed) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
    }

    asked?.let { url -> ExternalLink(url, onDismiss = { asked = null }) }
}

private val String.isWebAddress: Boolean get() = startsWith("https://") || startsWith("http://")

@Composable
private fun ExternalLink(
    url: String,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.tutor_link_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.tutor_link_description))
                Surface(shape = MaterialTheme.shapes.small, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                    Text(url, Modifier.padding(12.dp), fontFamily = GeistMono, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    onDismiss()
                    openWebPage(context, url)
                },
            ) { Text(stringResource(R.string.tutor_link_open)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.tutor_link_cancel)) } },
    )
}

@Composable
private fun CheckAgain(
    enabled: Boolean,
    onClick: () -> Unit,
) {
    OutlinedButton(onClick = onClick, enabled = enabled) {
        Icon(painterResource(R.drawable.ic_refresh), contentDescription = null, Modifier.size(ButtonDefaults.IconSize))
        Text(stringResource(R.string.tutor_check_again), Modifier.padding(start = ButtonDefaults.IconSpacing))
    }
}

/** Main's error action: log in again, subscribe, or try again; a limit or a gone lesson has none. */
@Composable
internal fun FailureAction(
    failure: TutorFailure?,
    routes: TutorRoutes,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    when {
        failure == TutorFailure.SignedOut -> {
            OutlinedButton(onClick = routes.signIn, modifier = modifier) { Text(stringResource(R.string.tutor_sign_in)) }
        }

        failure == TutorFailure.PlusRequired -> {
            SubscribeButton(routes.subscribe)
        }

        failure?.refusal != null || failure == TutorFailure.Gone -> {}

        else -> {
            OutlinedButton(onClick = onRetry, modifier = modifier, enabled = enabled) {
                Icon(painterResource(R.drawable.ic_refresh), contentDescription = null, Modifier.size(ButtonDefaults.IconSize))
                Text(stringResource(R.string.tutor_try_again), Modifier.padding(start = ButtonDefaults.IconSpacing))
            }
        }
    }
}

@Composable
internal fun EmptyThread(
    identity: TutorIdentity,
    suggestions: List<TutorSuggestion>,
    canAsk: Boolean,
    onSelect: (TutorSuggestion) -> Unit,
) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            identity.look?.let { StandingBuddy(it, EMPTY_BUDDY_HEIGHT) }
            Text(
                stringResource(R.string.tutor_empty_ai, identity.name),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        if (suggestions.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                suggestions.forEach { suggestion ->
                    OutlinedButton(onClick = { onSelect(suggestion) }, enabled = canAsk) { Text(suggestion.label) }
                }
            }
        }
    }
}

/** Who can't ask yet: a guest creates an account, a learner whose session ended signs in again. */
@Composable
internal fun AccountPrompt(
    access: TutorAccess,
    routes: TutorRoutes,
    modifier: Modifier = Modifier,
) {
    val signedOut = access == TutorAccess.SignedOut

    CenteredState(modifier) {
        Icon(painterResource(R.drawable.ic_forum), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            stringResource(if (signedOut) R.string.tutor_error_session else R.string.tutor_guest_title),
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.titleMedium,
        )
        Button(onClick = if (signedOut) routes.signIn else routes.createAccount) {
            Text(stringResource(if (signedOut) R.string.tutor_sign_in else R.string.limit_create_account))
        }
    }
}

/** Scrolls when it doesn't fit, as at twice the font size or with the keyboard open. */
@Composable
private fun CenteredState(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        content = content,
    )
}

@Composable
private fun ConversationLoading(modifier: Modifier = Modifier) {
    val loading = stringResource(R.string.tutor_loading)

    Box(modifier.fillMaxWidth().semantics { contentDescription = loading }, contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

private const val SENDING = "sending"
private val AVATAR_SIZE = 32.dp

private val EMPTY_BUDDY_HEIGHT = 96.dp
private val LOADING_HEIGHT = 96.dp

/** A card's one-tap write (a setting it saves, or the new goal it starts reading): what its write shows, and its tap; other cards write nothing. */
private fun offerWrite(
    vm: TutorViewModel,
    turnId: String,
    offer: TutorToolOffer,
    language: String,
): Pair<OfferSave?, () -> Unit> =
    when (offer) {
        is TutorToolOffer.TutorToolOfferStartGoalValue -> {
            OfferSave.Saving.takeIf { vm.startingGoal == turnId } to { vm.startGoal(turnId, offer.value.goal, language) }
        }

        is TutorToolOffer.TutorToolOfferVarietyValue -> {
            val variety = offer.value
            vm.varietySave(turnId, variety.goalId, variety.targetRegion) to
                { vm.applyVariety(turnId, variety.goalId, variety.targetRegion) }
        }

        is TutorToolOffer.TutorToolOfferCountryValue -> {
            val country = offer.value
            if (country.kind == TutorToolOfferCountry.Kind.HOME_COUNTRY) {
                vm.homeCountrySave(turnId, country.country) to
                    { vm.applyHomeCountry(turnId, CountryChoice(country.country, country.countryName)) }
            } else {
                vm.contentCountrySave(turnId, country.goalId, country.country) to
                    { vm.applyContentCountry(turnId, country.goalId, country.country) }
            }
        }

        else -> {
            null to {}
        }
    }
