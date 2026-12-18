package com.zoonk.android.feature.tutor

import android.content.res.Resources
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.sendAttempt
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.pickIndex
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.api.models.LessonTutorSuggestion
import com.zoonk.api.models.TutorFigure
import kotlinx.coroutines.launch

/**
 * The conversation about [scope], kept by the screen showing it so a draft or an answer survives
 * closing it; each account gets its own.
 */
@Composable
fun rememberTutor(
    scope: TutorScope,
    app: AppContainer,
): TutorViewModel {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val account = (session as? SessionState.SignedIn)?.session?.localId
    val summary by app.learnerSummary.summary.collectShown()
    val activeGoalId = summary.value?.activeGoalId?.toString()
    val goalRegions =
        summary.value
            ?.goals
            ?.associate { it.id to it.targetRegion }
            .orEmpty()
    val goalCountries =
        summary.value
            ?.goals
            ?.associate { it.id to it.contentCountry?.code }
            .orEmpty()
    val homeCountry = summary.value?.homeCountry
    val vm =
        viewModel(key = "tutor:${scope.thread}:$account") {
            TutorViewModel(
                scope,
                app.tutor,
                createSavedStateHandle(),
                sendGoal = {
                    goal,
                    language,
                    ->
                    app.onboarding.sendAttempt(AnalyticsEvent.GoalTyped(hasAttachment = false), app.analytics, goal, language)
                },
                openMission = app.goalStops::startBlock,
            )
        }
    SideEffect {
        vm.scope = scope
        vm.activeGoalId = activeGoalId
        vm.goalRegions = goalRegions
        vm.goalCountries = goalCountries
        vm.homeCountry = homeCountry
    }
    return vm
}

/** Visitors and guests are asked to create an account: the tutor isn't part of a guest's allowance. */
enum class TutorAccess { Ask, Guest, SignedOut }

@Composable
fun rememberTutorAccess(app: AppContainer): TutorAccess {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    return when (val current = session) {
        is SessionState.SignedIn -> if (current.isGuest) TutorAccess.Guest else TutorAccess.Ask
        is SessionState.SignedOut -> if (current.sessionEnded) TutorAccess.SignedOut else TutorAccess.Guest
        SessionState.Restoring, SessionState.Unavailable -> TutorAccess.Guest
    }
}

/**
 * The conversation as a page of its own, as main's `TutorConversation` on the buddy tab: the
 * buddy's hello opens it and its suggestions follow the greeting until the first question.
 * [onAsked] and [onAnswered] fire for questions asked and answered while it shows.
 */
@Immutable
class TutorPage(
    val greeting: String,
    val suggestions: List<TutorSuggestion>,
    val placeholder: String,
    val greetingAction: (@Composable () -> Unit)? = null,
    val onAsked: () -> Unit = {},
    val onAnswered: () -> Unit = {},
    val composerFocus: FocusRequester? = null,
    val header: (@Composable () -> Unit)? = null,
)

@Composable
fun TutorPanel(
    vm: TutorViewModel,
    access: TutorAccess,
    identity: TutorIdentity,
    routes: TutorRoutes,
    modifier: Modifier = Modifier,
    lessonSuggestions: List<TutorSuggestion> = emptyList(),
    page: TutorPage? = null,
    asksWhy: Boolean = false,
    quote: TutorQuote? = null,
) {
    val suggestions = page?.suggestions ?: tutorSuggestions(vm.scope, lessonSuggestions, asksWhy)
    val edge = if (page == null) 16.dp else pageMargin()
    val composerPadding = Modifier.padding(start = edge, end = edge, top = 8.dp, bottom = 16.dp)

    Column(modifier.fillMaxWidth().wrapContentWidth(Alignment.CenterHorizontally).widthIn(max = 720.dp)) {
        if (access != TutorAccess.Ask && page != null) {
            TutorThreadView(
                vm,
                LoadState.Loaded(TutorThread.Empty),
                TutorConversationState(),
                identity,
                emptyList(),
                routes,
                Modifier.weight(1f),
                page,
                guest = true,
            )
            return@Column
        }
        if (access != TutorAccess.Ask) {
            AccountPrompt(access, routes, Modifier.weight(1f)) {
                quote?.let { TutorQuoteLine(vm.scope, it) }
                EmptyThread(identity)
            }
            return@Column
        }

        val thread by vm.thread.collectShown()
        val state by vm.state.collectAsStateWithLifecycle()
        val turns = thread.value?.turns
        val remote = turns?.let(state::remote)

        if (remote != null) {
            val lifecycle = LocalLifecycleOwner.current.lifecycle
            LaunchedEffect(remote) { lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { vm.followRemote(remote) } }
        }

        for (turn in turns.orEmpty()) {
            if (turn.figure?.status == TutorFigure.Status.DRAWING) {
                key(turn.id) {
                    val lifecycle = LocalLifecycleOwner.current.lifecycle
                    LaunchedEffect(vm, lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { vm.followFigure(turn.id) } }
                }
            }
        }
        val learned =
            if (turns.isNullOrEmpty() && suggestions.any { it.id == LessonTutorSuggestion.Id.COMPARISON.value }) {
                vm.learnedSuggestion
                    ?.collectShown()
                    ?.value
                    ?.value
            } else {
                null
            }
        val offers = suggestions.withLearnedSuggestion(learned)
        TutorThreadView(vm, thread, state, identity, offers, routes, Modifier.weight(1f), page, quote)
        if (page != null) TurnSignals(turns, page)
        TutorComposer(
            vm,
            turns,
            state,
            composerPadding,
            placeholder = page?.placeholder ?: identity.askText(),
            focus = page?.composerFocus ?: remember { FocusRequester() },
        )
    }
}

@Composable
fun TutorSuggestions(
    suggestions: List<TutorSuggestion>,
    enabled: Boolean,
    onSend: (TutorSuggestion) -> Unit,
    modifier: Modifier = Modifier,
) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        suggestions.forEach { suggestion ->
            OutlinedButton(onClick = { onSend(suggestion) }, enabled = enabled, size = ButtonSize.Large) { Text(suggestion.label) }
        }
    }
}

/** Guests see the buddy's hello; talking takes an account, which the conversation would start. */
@Composable
internal fun PageAccountPrompt(routes: TutorRoutes) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        FlowRow(
            Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(12.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                stringResource(R.string.tutor_page_sign_up),
                Modifier.padding(end = 12.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            Button(onClick = routes.createAccount) { Text(stringResource(R.string.limit_create_account)) }
        }
    }
}

/** Main's turn signals: a question asked here, then its answer finishing, once each; none for what was already there. */
@Composable
private fun TurnSignals(
    turns: List<TutorTurn>?,
    page: TutorPage,
) {
    val seen = remember { TurnsSeen() }
    val onAsked by rememberUpdatedState(page.onAsked)
    val onAnswered by rememberUpdatedState(page.onAnswered)

    LaunchedEffect(turns) { turns?.let { seen.check(it, onAsked, onAnswered) } }
}

internal class TurnsSeen {
    private var known: MutableSet<String>? = null
    private val waiting = mutableSetOf<String>()

    fun check(
        turns: List<TutorTurn>,
        onAsked: () -> Unit,
        onAnswered: () -> Unit,
    ) {
        val opening = known == null
        val seen = known ?: mutableSetOf<String>().also { known = it }
        turns.forEach { turn ->
            val isNew = seen.add(turn.id)
            if (turn.isInProgress) {
                if (isNew && !opening) onAsked()
                waiting += turn.id
            } else if (waiting.remove(turn.id) && turn.status == TutorTurn.Status.Completed) {
                onAnswered()
            }
        }
    }
}

/** The sheet's header: the buddy's face and name, what it's asked about, and the close button, over a divider. */
@Composable
internal fun TutorSheetHeader(
    scope: TutorScope,
    identity: TutorIdentity,
    onClose: (() -> Unit)?,
) {
    val description = descriptionLabel(scope)
    Row(
        Modifier.padding(start = 16.dp, end = 4.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TutorAvatar(identity, HEADER_AVATAR_SIZE)
        Column(Modifier.weight(1f)) {
            Text(
                text = identity.name,
                modifier =
                    Modifier.semantics {
                        heading()
                        if (scope !is TutorScope.Call) stateDescription = description
                    },
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.titleMedium,
            )
            if (scope is TutorScope.Call) {
                Text(description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }
        }
        if (onClose != null) {
            IconButton(onClick = onClose) {
                Icon(painterResource(R.drawable.ic_close), contentDescription = stringResource(R.string.tutor_close))
            }
        }
    }
    HorizontalDivider()
}

/** A sheet when it can be dismissed, otherwise the second page of a lesson or drill. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun TutorConversation(
    scope: TutorScope,
    app: AppContainer,
    navigator: AppNavigator,
    identity: TutorIdentity,
    lessonSuggestions: List<TutorSuggestion> = emptyList(),
    offer: TutorOffer? = null,
    onOfferTaken: () -> Unit = {},
    quote: TutorQuote? = null,
    asksWhy: Boolean = false,
    onDismiss: (() -> Unit)? = null,
) {
    val vm = rememberTutor(scope, app)
    val access = rememberTutorAccess(app)
    // Taken once, so a sheet made again by a fold keeps what the learner made of it.
    LaunchedEffect(vm, offer) {
        if (offer != null && access == TutorAccess.Ask) {
            if (offer.asked) vm.ask(offer.suggestion) else vm.offer(offer.suggestion)
            onOfferTaken()
        }
    }
    val open: (AppRoute) -> Unit = { route ->
        onDismiss?.invoke()
        navigator.open(route)
    }
    val routes =
        TutorRoutes(
            createAccount = { open(AppRoute.Login) },
            signIn = { open(AppRoute.Login) },
            subscribe = { open(AppRoute.Subscription) },
            open = open,
        )
    val content: @Composable (Modifier, (() -> Unit)?) -> Unit = { modifier, close ->
        Column(modifier.semantics { paneTitle = identity.name }) {
            TutorSheetHeader(scope, identity, onClose = close)
            TutorPanel(vm, access, identity, routes, Modifier.weight(1f), lessonSuggestions, asksWhy = asksWhy, quote = quote)
        }
    }
    if (onDismiss == null) {
        // A key the conversation leaves unhandled must not act on the question behind it.
        content(
            Modifier.fillMaxHeight().padding(top = 12.dp).onKeyEvent {
                val key = it.key
                key == Key.Enter || key == Key.NumPadEnter || key == Key.P || key.pickIndex() != null ||
                    key == Key.DirectionLeft || key == Key.DirectionRight
            },
            null,
        )
        return
    }
    val sheet = rememberExpandedBottomSheetState()
    val coroutines = rememberCoroutineScope()
    val close: () -> Unit = { coroutines.launch { sheet.hide() }.invokeOnCompletion { onDismiss() } }
    val tall = windowAdaptiveInfo().windowSizeClass.isHeightAtLeastBreakpoint(WindowSizeClass.HEIGHT_DP_MEDIUM_LOWER_BOUND)
    val share = if (tall && !WindowInsets.isImeVisible) SHEET_SHARE else 1f
    val minHeight = SHEET_MIN_HEIGHT * LocalDensity.current.fontScale

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet) {
        content(Modifier.heightIn(min = minHeight).fillMaxHeight(share), close)
    }
}

/**
 * Main's `useTutorSuggestions`. Where the learner's goal asks one narrow question and this lesson settles part of it
 * ([asksWhy]), a lesson's screens also offer "Why am I studying this?", which has no id: it goes as the learner's own
 * question, so it's answered for their goal and never shared.
 */
@Composable
private fun tutorSuggestions(
    scope: TutorScope,
    lessonSuggestions: List<TutorSuggestion>,
    asksWhy: Boolean,
): List<TutorSuggestion> =
    when (scope) {
        is TutorScope.Answer -> {
            listOf(suggestion(R.string.tutor_suggest_walk_through)) + lessonSuggestions.filter { it.id == "simpler" }
        }

        is TutorScope.Chapter -> {
            listOf(suggestion(R.string.tutor_suggest_chapter))
        }

        is TutorScope.Lesson, is TutorScope.Step -> {
            if (asksWhy) lessonSuggestions + suggestion(R.string.tutor_suggest_why) else lessonSuggestions
        }

        is TutorScope.Mock -> {
            listOf(suggestion(R.string.tutor_suggest_mock_practice), suggestion(R.string.tutor_suggest_mock_missed))
        }

        is TutorScope.Plan -> {
            listOf(suggestion(R.string.tutor_suggest_why), suggestion(R.string.tutor_suggest_plan_next))
        }

        is TutorScope.Subject -> {
            listOf(suggestion(R.string.tutor_suggest_subject_left), suggestion(R.string.tutor_suggest_subject_cover))
        }

        is TutorScope.Item -> {
            listOf(
                suggestion(if (scope.answered) R.string.tutor_suggest_walk_through else R.string.tutor_suggest_item_asking),
                suggestion(R.string.tutor_suggest_item_idea),
            )
        }

        is TutorScope.Call -> {
            callSuggestions(scope.kind)
        }
    }

/** Main's call suggestions: at most two, the first that apply to what the result shows. */
@Composable
private fun callSuggestions(kind: TutorScope.Call.Kind): List<TutorSuggestion> =
    when (kind) {
        is TutorScope.Call.Kind.Practice -> {
            val feedback = kind.feedback
            if (feedback == null) {
                listOf(suggestion(R.string.tutor_suggest_call_approach))
            } else {
                listOfNotNull(
                    suggestion(R.string.tutor_suggest_call_goals).takeIf { feedback.missedGoal },
                    suggestion(R.string.tutor_suggest_call_fix).takeIf { feedback.fix },
                    feedback.word?.let { TutorSuggestion(stringResource(R.string.tutor_suggest_call_word, it)) },
                    suggestion(R.string.tutor_suggest_call_next),
                ).take(CALL_SUGGESTIONS)
            }
        }

        is TutorScope.Call.Kind.SpeakingMock -> {
            estimateSuggestions(kind.graded)
        }

        is TutorScope.Call.Kind.ExamTask -> {
            estimateSuggestions(kind.graded)
        }
    }

@Composable
private fun estimateSuggestions(graded: Boolean): List<TutorSuggestion> =
    listOfNotNull(suggestion(R.string.tutor_suggest_estimate).takeIf { graded }, suggestion(R.string.tutor_suggest_mock_practice))

@Composable
private fun suggestion(
    @StringRes label: Int,
) = TutorSuggestion((LocalTutorResources.current ?: LocalResources.current).getString(label))

@Composable
fun lessonTutorSuggestions(resources: Resources = LocalResources.current): List<TutorSuggestion> =
    listOf(
        TutorSuggestion(resources.getString(R.string.tutor_suggest_simpler), LessonTutorSuggestion.Id.SIMPLER.value),
        TutorSuggestion(resources.getString(R.string.tutor_suggest_example), LessonTutorSuggestion.Id.EXAMPLE.value),
        TutorSuggestion(resources.getString(R.string.tutor_suggest_deeper), LessonTutorSuggestion.Id.DEEPER.value),
        TutorSuggestion(resources.getString(R.string.tutor_suggest_comparison), LessonTutorSuggestion.Id.COMPARISON.value),
    )

private const val CALL_SUGGESTIONS = 2
private const val SHEET_SHARE = 0.7f
private val SHEET_MIN_HEIGHT = 432.dp
private val HEADER_AVATAR_SIZE = 28.dp

fun List<TutorSuggestion>.withLearnedSuggestion(learned: String?) =
    if (learned == null) {
        this
    } else {
        map {
            if (it.id == LessonTutorSuggestion.Id.COMPARISON.value) TutorSuggestion(learned) else it
        }
    }
