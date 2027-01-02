package com.zoonk.android.feature.home

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.shell.rememberGoalSelection
import com.zoonk.android.app.shell.rememberGoalSelectionModel
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.VisitorWelcome
import com.zoonk.android.feature.brands.FollowTarget
import com.zoonk.android.feature.brands.route
import com.zoonk.android.feature.howitworks.storyFacts
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.OnboardingLeft
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.left
import com.zoonk.android.feature.onboarding.setup.RevealFrame
import com.zoonk.android.feature.onboarding.setup.RevealViewModel
import com.zoonk.android.feature.onboarding.setup.TabPlanReveal
import com.zoonk.android.feature.onboarding.setup.rememberTabReveal
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.PaperclipButton
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.feature.onboarding.start.SignUpPrompt
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.session.Cover
import com.zoonk.android.feature.session.CoverAction
import com.zoonk.android.feature.session.CoverShelf
import com.zoonk.android.feature.session.HeldLessonCover
import com.zoonk.android.feature.session.LearnCover
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.startLabel
import com.zoonk.android.feature.stages.ActiveGoalsMenu
import com.zoonk.android.feature.stages.ResumeFailure
import com.zoonk.android.feature.subscription.PaidByNote
import com.zoonk.android.feature.wait.LessonOneReadyStatus
import com.zoonk.android.feature.wait.LocalTryLessons
import com.zoonk.android.feature.wait.PlayLessonNow
import com.zoonk.android.feature.wait.SetupStrip
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.TryLessonEntry
import com.zoonk.android.feature.wait.playsReady
import com.zoonk.android.feature.wait.rememberEntryTries
import com.zoonk.android.feature.wait.rememberFollowedLessonOne
import com.zoonk.android.feature.wait.rememberGoalTries
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.feature.wait.setupWait
import com.zoonk.android.navigation.AccountUnavailable
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.GateAsk
import com.zoonk.android.navigation.GatePage
import com.zoonk.android.navigation.LearnerAccess
import com.zoonk.android.navigation.SignInGate
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.OnVisitEnd
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.GenerationFailureNotice
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.RowPicture
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.OnboardingResumeResume.OnboardingResumeResumeDraftValue
import com.zoonk.api.models.PathOnboarding
import kotlinx.coroutines.launch

/** Learn's tab: the day's session, or what stands in for it (no goal, a paused goal, a plan being built). */
@Composable
fun LearnScreen(
    app: AppContainer,
    navigator: AppNavigator,
    stageId: Long? = null,
) {
    val access by app.learnerAccess.collectAsStateWithLifecycle()
    val viewModel = viewModel { LearnViewModel(app.goalStops, app.home, app.plans, app.focusTests, app.onboardingMissions) }
    // A visitor's send signs a guest in, which would swap the welcome out while the words are read: its send belongs to
    // Learn, and the welcome stays until goal setup opens from it or its failure shows under its box.
    val welcome = viewModel(key = "visitor-welcome") { GoalSenderViewModel(app.onboarding, app.analytics) }
    val welcomeWords = rememberTextFieldState()
    // A ready plan's Start: Learn drops its reveal as soon as the plan is marked seen, so Start leads on from here.
    val reveal = rememberTabReveal(app, navigator)
    SentGoalOpens(welcome, welcomeWords, navigator)
    val shownAccess = if (welcome.isSending || welcome.error != null) LearnerAccess.Visitor else access
    val language = currentLocale().language

    // A suggestion answered off the day (no goal yet) ends its visit here, where no day does.
    OnVisitEnd(viewModel, onEnd = viewModel::endVisit)
    ActOn(viewModel.route) { tapped ->
        // A goal switch or a new day since the tap: what it opened belongs to the day no longer shown.
        val shown = app.home.learn.state.value.value as? LearnRead.Day
        val same = tapped.goalId == null || (shown?.learn?.goal?.id == tapped.goalId && shown.week.today == tapped.localDate)
        if (same && app.goalSwitch.pending.value == null) navigator.open(tapped.route)
    }

    CompositionLocalProvider(LocalTryLessons provides rememberEntryTries(app)) {
        TabRootScaffold { padding ->
            when (shownAccess) {
                LearnerAccess.Visitor -> {
                    TrackShown(AnalyticsEvent.HomeViewed)
                    VisitorWelcome(
                        goal = welcomeWords,
                        navigator = navigator,
                        contentPadding = padding,
                        isSending = welcome.isSending,
                        error = welcome.error,
                        onSend = { words -> welcome.send(words, language) },
                        onPasteMaterial = { welcome.pasteToStart(it, welcomeWords.text.toString()) },
                    )
                }

                LearnerAccess.SessionEnded -> {
                    SignInGate(
                        ask = GateAsk.LogInAgain,
                        navigator,
                        padding,
                        page = GatePage(R.string.learn_title),
                    )
                }

                LearnerAccess.Unavailable -> {
                    AccountUnavailable(app, Modifier.padding(padding))
                }

                LearnerAccess.Restoring -> {
                    LearnPlaceholder(padding)
                }

                LearnerAccess.SignedIn, is LearnerAccess.Learner -> {
                    LearnRead(app, navigator, viewModel, reveal, padding, stageId)
                }
            }
        }
    }
}

@Composable
private fun LearnRead(
    app: AppContainer,
    navigator: AppNavigator,
    viewModel: LearnViewModel,
    reveal: RevealViewModel,
    padding: PaddingValues,
    stageId: Long?,
) {
    val selection = rememberGoalSelectionModel(app, "mission-step")
    ActOn(selection.selected) { destination ->
        val current = app.learnerSummary.summary.state.value.value
        if (current?.activeGoalId == destination.goalId) {
            navigator.open(destination.route)
        } else {
            app.snackbars.show(R.string.goal_switcher_failed)
        }
    }
    val skips = viewModel(key = "learn-stop-skip") { StopSkipViewModel(app) }
    val state by app.home.learn.collectShown()
    val summary by app.learnerSummary.summary.collectShown()
    val switchingTo by app.goalSwitch.pending.collectAsStateWithLifecycle()
    val saving by app.goalSwitch.saving.collectAsStateWithLifecycle()
    val refreshing by app.home.learn.isRefreshing
        .collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val shown = state.value

    LaunchedEffect(shown) {
        if (shown != null && shown !is LearnRead.GoalNotActive) viewModel.keepResumeFor(null)
    }
    LaunchedEffect(shown, switchingTo) { switchingTo?.takeIf { app.home.shows(it) }?.let(app.goalSwitch::settle) }

    when (val shown = state) {
        LoadState.Idle, LoadState.Loading -> {
            LearnPlaceholder(padding)
        }

        is LoadState.Failed, LoadState.Empty -> {
            LoadFailedMessage(
                onRetry = { scope.launch { app.home.learn.refresh() } },
                modifier = Modifier.padding(padding),
            )
        }

        is LoadState.Loaded -> {
            when (val read = shown.value) {
                is LearnRead.Day -> {
                    val behind = switchingTo != null && read.learn.goal.id != switchingTo

                    // The switch saved but Learn couldn't read the new goal's day: never offer the old one's.
                    if (behind && !saving && !refreshing) {
                        LoadFailedMessage(onRetry = { scope.launch { app.home.learn.refresh() } }, modifier = Modifier.padding(padding))
                        return
                    }

                    val buddy = summary.value?.buddy?.look() ?: BuddyLook()
                    val language =
                        if (read.learn.quiet?.kind == com.zoonk.api.models.LearnQuietRow.Kind.PRONUNCIATION) {
                            app.home.language[read.learn.goal.id]
                                .collectShown()
                                .value
                        } else {
                            null
                        }
                    LearnGoalPage(
                        read = read,
                        learn = app.home.learn,
                        switching = behind,
                        openStep = { target ->
                            val required = target.requiresActiveGoal
                            if (required != null && required != summary.value?.activeGoalId) {
                                selection.select(required, then = target.route)
                            } else {
                                navigator.open(target.route)
                            }
                        },
                        viewModel = viewModel,
                        skips = skips,
                        navigator = navigator,
                        padding = padding,
                        buddy = buddy,
                        buddyName = buddyName(buddy.kind, summary.value?.buddy?.name),
                        picked =
                            stageId
                                ?.takeUnless {
                                    it ==
                                        read.learn.road
                                            ?.current
                                            ?.id
                                }?.let { app.home.picked[read.learn.goal.id to it] },
                        snackbars = app.snackbars,
                        weeklyRecap = app.recap.weeklyRecap[read.learn.goal.id to read.week.today],
                        loadLesson = { id ->
                            val lesson = app.lessonPlayer.lesson(id)
                            if (lesson.state.value.value is LessonLoad.NotGenerated) lesson.refresh() else lesson.load()
                        },
                        refreshIfChanged = app.home::refreshIfChanged,
                        refreshIfLessonsMoved = app.home::refreshIfLessonsMoved,
                        language = language,
                        onboarding = app.onboarding,
                        company =
                            summary.value
                                ?.goals
                                ?.firstOrNull { it.id == read.learn.goal.id }
                                ?.company,
                        news =
                            app.brands.news[currentLocale().language]
                                .collectShown()
                                .value.value,
                        onOpenNews = { brand ->
                            scope.launch { app.brands.openNews(FollowTarget(brand.id, FollowTarget.Kind.Brand)) }
                            navigator.open(brand.route)
                        },
                        page = summary.value?.pageOffer(app),
                    )
                }

                LearnRead.NoGoal -> {
                    FirstGoal(summary.value, app, navigator, padding)
                }

                is LearnRead.Preparing -> {
                    Preparing(app, navigator, reveal, read, padding, summary.value?.buddy?.look() ?: BuddyLook())
                }

                LearnRead.GoalNotActive -> {
                    GoalAtRest(app, navigator, viewModel, summary.value, padding)
                }
            }
        }
    }
}

/**
 * A signed-in learner without a goal states one here, as main's Learn runs its start flow: their send reads the words
 * at once, and goal setup opens on the draft it saved, already reading them. An unfinished quick explanation or goal
 * comes first.
 */
@Composable
private fun FirstGoal(
    summary: LearnerSummary?,
    app: AppContainer,
    navigator: AppNavigator,
    padding: PaddingValues,
) {
    val sender = viewModel(key = "learn-first-goal") { GoalSenderViewModel(app.onboarding, app.analytics) }
    val goal = rememberTextFieldState()
    // The words are the draft's once sent, which the unfinished goal above the box offers back.
    SentGoalOpens(sender, goal, navigator)
    val language = currentLocale().language
    val allowance by app.subscriptions.allowance.collectShown()
    val explanation =
        summary?.goals?.lastOrNull {
            it.kind == LearnerSummaryGoal.Kind.EXPLAIN && it.status != LearnerSummaryGoal.Status.COMPLETED &&
                it.status != LearnerSummaryGoal.Status.ARCHIVED
        }

    FirstGoalPage(
        padding = padding,
        goal = goal,
        explanation = explanation,
        guest = summary?.identity?.isAnonymous == true,
        isSending = sender.isSending,
        error = sender.error,
        coveredBy = allowance.value?.coveredBy,
        onSend = { words -> sender.send(words, language) },
        onPasteMaterial = { sender.pasteToStart(it, goal.text.toString()) },
        navigate = navigator::open,
        page = { summary?.pageOffer(app)?.let { FirstGoalPageMission(it, navigator::open) } },
        unfinished = { UnfinishedGoal(app.onboarding, navigator::open) },
    )
}

/** Null for a guest, who has no page until there's an account to keep it. */
private fun LearnerSummary.pageOffer(app: AppContainer): PageOffer? =
    if (identity.isAnonymous) null else PageOffer(app.ownPage, account.name, account.image)

/** Filling one's own page, on a Learn with no missions for its row to follow. */
@Composable
private fun FirstGoalPageMission(
    offer: PageOffer,
    navigate: (AppRoute) -> Unit,
) {
    val state by offer.store.mission.collectShown()
    var open by rememberSaveable { mutableStateOf(false) }
    val mission = state.value?.known() ?: return
    PageMissionRow(mission, offer, Modifier.bleed(LIST_ITEM_INSET)) { open = true }
    if (open) PageMissionSheet(mission, offer, navigate, onDismiss = { open = false })
}

/**
 * Main's Learn before any goal: the box and an example both read the words at their tap. The paperclip takes the
 * words to Start with its menu open (a guest's says under the box that material needs an account), and a long paste or
 * a lone link takes them there with it, since material is added there.
 */
@Composable
internal fun FirstGoalPage(
    padding: PaddingValues,
    goal: TextFieldState,
    explanation: LearnerSummaryGoal?,
    guest: Boolean,
    isSending: Boolean,
    error: GoalError?,
    onSend: (String) -> Unit,
    navigate: (AppRoute) -> Unit,
    coveredBy: String? = null,
    page: @Composable () -> Unit = {},
    unfinished: @Composable () -> Unit = {},
    onPasteMaterial: ((PastedMaterial) -> Boolean)? = null,
) {
    // A guest's material needs an account: their paperclip says so under the box, as main's does.
    var signUpAsked by rememberSaveable { mutableStateOf(false) }
    Box(Modifier.padding(padding)) {
        LearnPage(PaddingValues()) {
            LearnPageHeader(stringResource(R.string.learn_title))
            if (explanation != null) ExplanationContinue(explanation, navigate)
            page()
            unfinished()
            // A titled section above it, so the box's title keeps them apart.
            PageSection(
                if (explanation != null) stringResource(R.string.learn_start_goal) else null,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                GoalBox(
                    state = goal,
                    onSubmit = onSend,
                    isSubmitting = isSending,
                    onPasteMaterial = onPasteMaterial,
                    leading = {
                        PaperclipButton(
                            onClick = {
                                if (guest) {
                                    signUpAsked = true
                                } else {
                                    val words = goal.text.trim().toString()
                                    navigate(AppRoute.StartGoal(goal = words.ifEmpty { null }, attach = true))
                                }
                            },
                            enabled = !isSending,
                        )
                    },
                )
                if (guest && signUpAsked) SignUpPrompt { navigate(AppRoute.Login) }
                coveredBy?.let { PaidByNote(it) }
            }
            GoalErrorAlert(error, navigate)
            LocalTryLessons.current?.let { TryLessonEntry(it, enabled = !isSending) }
        }
    }
}

@Composable
private fun ExplanationContinue(
    explanation: LearnerSummaryGoal,
    navigate: (AppRoute) -> Unit,
) {
    PageSection(stringResource(R.string.learn_quick_explanation)) {
        ListRow(
            headline = { Text(explanation.displayName) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            highlighted = true,
            leading = { MarkIcon(R.drawable.ic_play_arrow) },
            supporting = listRowDescription(stringResource(R.string.learn_continue_draft)),
            onClick = { navigate(AppRoute.Explain(explanation.id.toString())) },
        )
    }
}

/** Main's `UnfinishedGoalNotice`: a goal typed after the learner's newest goal and not confirmed yet, offered back where it was left. */
@Composable
internal fun UnfinishedGoal(
    onboarding: OnboardingStore,
    navigate: (AppRoute) -> Unit,
) {
    val state by onboarding.resume.collectShown()
    val draft = (state.value?.resume as? OnboardingResumeResumeDraftValue)?.value ?: return

    val words = draft.prompt.labelCased(currentLocale())

    ListRow(
        headline = { Text(words, maxLines = 2, overflow = TextOverflow.Ellipsis) },
        supporting = listRowDescription(stringResource(R.string.learn_unfinished_setup)),
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        leading = { RowPicture { PlaceMark(R.drawable.ic_edit) } },
        onClick = { navigate(AppRoute.StartGoal(draftId = draft.draftId.toString())) },
    )
}

/** Pausing or finishing a goal never swaps the page for another. */
@Composable
private fun GoalAtRest(
    app: AppContainer,
    navigator: AppNavigator,
    viewModel: LearnViewModel,
    summary: LearnerSummary?,
    padding: PaddingValues,
) {
    val selectGoal = rememberGoalSelection(app)
    val goal = summary?.goals?.firstOrNull { it.id == summary.activeGoalId }
    if (summary != null) {
        LaunchedEffect(goal?.id, goal?.status) {
            viewModel.keepResumeFor(goal?.takeIf { it.status == LearnerSummaryGoal.Status.PAUSED }?.id)
        }
    }
    GoalAtRestPage(
        goal = goal,
        activeGoals = { modifier -> ActiveGoalsMenu(summary?.goals.orEmpty(), selectGoal, modifier) },
        viewModel = viewModel,
        padding = padding,
        navigate = navigator::open,
        banner = { UnfinishedGoal(app.onboarding, navigator::open) },
        buddy = summary?.buddy?.look() ?: BuddyLook(),
    )
}

/** [goal] is the active one, finished or paused: a paused one sleeps under "Paused", with Resume in the bar. */
@Composable
internal fun GoalAtRestPage(
    goal: LearnerSummaryGoal?,
    activeGoals: @Composable (Modifier) -> Unit,
    viewModel: LearnViewModel,
    padding: PaddingValues,
    navigate: (AppRoute) -> Unit,
    banner: @Composable () -> Unit = {},
    buddy: BuddyLook = BuddyLook(),
) {
    val newGoal = { navigate(AppRoute.StartGoal()) }

    if (goal?.status == LearnerSummaryGoal.Status.COMPLETED) {
        LearnAtRest(
            padding = padding,
            icon = R.drawable.ic_flag,
            sentence = stringResource(R.string.learn_finished_goal, goal.displayName),
            banner = banner,
        ) { main -> Button(onClick = newGoal, modifier = main) { Text(stringResource(R.string.gate_start_goal)) } }
        return
    }

    val refusal = viewModel.resumeFailure(goal?.id)
    val failure =
        when (refusal) {
            ResumeFailure.GoalLimit -> stringResource(R.string.plan_goal_limit_reached)
            ResumeFailure.Failed -> stringResource(R.string.learn_save_failed)
            null -> null
        }
    val limited = refusal == ResumeFailure.GoalLimit
    val other: (@Composable () -> Unit)? =
        if (goal != null && !limited) {
            ({ OutlinedButton(onClick = newGoal) { Text(stringResource(R.string.gate_start_goal)) } })
        } else {
            null
        }

    PausedPage(padding, buddy, failure, allStages = goal?.let { { navigate(AppRoute.Plan()) } }, banner = banner, other = other) { main ->
        if (limited) {
            activeGoals(main)
        } else if (goal != null) {
            Button(busy = viewModel.resuming != null, onClick = { viewModel.resume(goal.id) }, modifier = main) {
                Text(stringResource(R.string.learn_resume))
            }
        } else {
            Button(onClick = newGoal, modifier = main) { Text(stringResource(R.string.gate_start_goal)) }
        }
    }
}

/** Main's paused Learn: the sleeping buddy over "Paused", the ways to practice anytime, and Resume in the bar. */
@Composable
internal fun PausedPage(
    padding: PaddingValues,
    buddy: BuddyLook,
    failure: String?,
    allStages: (() -> Unit)?,
    banner: @Composable () -> Unit = {},
    other: (@Composable () -> Unit)? = null,
    main: @Composable (Modifier) -> Unit,
) {
    LearnPage(
        padding,
        note = failure?.let { { BarError(it) } },
        bottomBar = { TaskActions(back = other) { modifier -> main(modifier) } },
    ) {
        banner()
        LearnPageHeader(
            stringResource(R.string.learn_paused_title),
            buddy = buddy,
            expression = BuddyExpression.Sleepy,
            allStages = allStages,
        )
    }
}

@Composable
private fun Preparing(
    app: AppContainer,
    navigator: AppNavigator,
    reveal: RevealViewModel,
    read: LearnRead.Preparing,
    padding: PaddingValues,
    buddy: BuddyLook,
) {
    val allStages = { navigator.open(AppRoute.Plan()) }
    val setup by app.onboarding.onboardings[read.goalId.toString()].collectShown()
    val onboarding = setup.value
    val left = onboarding?.left()

    val goalId = read.goalId.toString()
    var waited by rememberSaveable(goalId) { mutableStateOf(false) }
    if (onboarding != null && onboarding.required.isNotEmpty()) {
        LaunchedEffect(goalId) {
            if (waited && !navigator.isTaskOpen) navigator.open(AppRoute.GoalSetup(goalId))
            waited = false
        }
        LearnPage(
            padding,
            bottomBar = {
                TaskActions { main ->
                    Button(onClick = { navigator.open(AppRoute.GoalSetup(goalId)) }, modifier = main) {
                        Text(stringResource(R.string.learn_continue_draft))
                    }
                }
            },
        ) { LearnPageHeader(read.displayName, buddy = buddy, allStages = allStages) }
        return
    }
    if (onboarding != null) SideEffect { waited = true }
    val preparing: @Composable () -> Unit = { onboarding?.let { LearnPreparing(app, navigator, it, padding, allStages) } }
    if (onboarding != null && left != null) {
        if (left == OnboardingLeft.Reveal) {
            TabPlanReveal(
                app.plans,
                app.goalStops,
                reveal,
                onboarding.goal,
                buddy,
                frame = learnRevealFrame(padding, allStages),
                fallback = preparing,
                facts = onboarding.storyFacts(),
                onTailor = { navigator.open(AppRoute.GoalSetup(goalId, tailor = true)) }.takeIf { onboarding.canTailor },
            )
        } else {
            SetupLeft(left, buddy, padding, allStages) { navigator.open(AppRoute.GoalSetup(goalId)) }
        }
        return
    }

    val scope = rememberCoroutineScope()

    if (setup is LoadState.Failed) {
        LearnPage(padding) {
            LearnPageHeader(read.displayName, allStages = allStages)
            LoadFailedMessage(onRetry = { scope.launch { app.onboarding.onboardings[goalId].refresh() } })
        }
        return
    }

    val poll = pollWhile(active = onboarding != null, read = app.home.learn, context = read.goalId)

    if (poll.stalled || onboarding == null) {
        LearnPage(padding) {
            LearnPageHeader(stringResource(R.string.learn_title), allStages = allStages)
            if (poll.stalled) GenerationFailureNotice(GenerationFailure.Connection, poll.restart) else LearnPlanWait(read.displayName)
        }
    } else {
        preparing()
    }
}

@Composable
private fun LearnPreparing(
    app: AppContainer,
    navigator: AppNavigator,
    onboarding: PathOnboarding,
    padding: PaddingValues,
    allStages: () -> Unit,
) {
    val goalId = onboarding.goal.id.toString()
    val followed = rememberFollowedLessonOne(app.onboarding, goalId, onboarding, GenerationKind.FirstLesson)
    val lessonOne = followed.lessonOne
    val wait =
        setupWait(lessonOne.lesson, planReady = false, readingNotice = false, stop = lessonOne.stop, limit = lessonOne.limit)
    val opened = rememberSaveable(goalId) { wait.key }
    val ready = wait as? SetupWait.LessonReady
    val guard = rememberPressGuard(wait.key, arrives = true)
    val start = { lessonId: String -> navigator.open(AppRoute.Lesson(lessonId, goalId = goalId)) }
    val lessons = rememberGoalTries(app, goalId)
    val lesson = ready?.lesson ?: lessonOne.lesson
    val title = lesson?.title
    val held = wait is SetupWait.Held
    val waits = ready == null && !held
    val offersTry = waits || (held && lessons.playsReady(onboarding.guide.lesson.hold))
    LearnPage(
        padding,
        columnWidth = Dp.Unspecified,
        bottomBar =
            if (offersTry) {
                {
                    TaskActions { main ->
                        PlayLessonNow(lessons, main)
                    }
                }
            } else {
                null
            },
    ) {
        val name = stringResource(R.string.wait_lesson_one)
        LearnHeading(name.takeIf { title != null || !waits }, allStages)
        val cover = Cover(title ?: name, lesson?.line.orEmpty(), LearnKind.Lesson, lesson?.picture)
        val action = ready?.let { CoverAction(cover.startLabel(), guard.guarded { start(it.lesson.id) }) }
        when {
            wait is SetupWait.Held -> CoverShelf(emptyList()) { HeldLessonCover(cover, wait.limit, navigator::open) }
            title != null -> CoverShelf(emptyList()) { LearnCover(cover, action) }
        }
        if (waits) {
            LessonOneReadyStatus(false) {
                SetupStrip(wait, onboarding.goal.kind, followed.run, arrives = opened != wait.key, onStartLesson = start)
            }
        }
    }
}

/**
 * The plan's reveal itself, in Learn's frame: one press ends it and opens lesson 1. What was chosen goes in a pane
 * beside it where the window has room, as on the setup's reveal.
 */
internal fun learnRevealFrame(
    padding: PaddingValues,
    allStages: () -> Unit,
): RevealFrame =
    { note, bar, aside, content ->
        PageWithSupportingPane(supportingPane = aside, modifier = Modifier.padding(padding).consumeWindowInsets(padding)) { beside ->
            LearnPage(PaddingValues(), note = note, bottomBar = bar) {
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) { AllStagesLink(allStages) }
                Column(verticalArrangement = Arrangement.spacedBy(24.dp)) { content(beside) }
            }
        }
    }

@Composable
internal fun LearnPlanWait(goalTitle: String) {
    Column(
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(text = stringResource(R.string.learn_building_plan_goal, goalTitle), style = MaterialTheme.typography.titleMedium)
        Text(
            text = stringResource(R.string.learn_building_plan_detail),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        androidx.compose.material3.LinearProgressIndicator(modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
    }
}

/** Main's `LearnOnboardingLeft`: a plan that isn't running yet, the buddy over where setup stands, and the bar to go on. */
@Composable
internal fun SetupLeft(
    left: OnboardingLeft,
    buddy: BuddyLook,
    padding: PaddingValues,
    allStages: () -> Unit,
    onContinue: () -> Unit,
) {
    val reveal = left == OnboardingLeft.Reveal

    LearnPage(
        padding,
        bottomBar = {
            TaskActions { main ->
                Button(onClick = onContinue, modifier = main) {
                    Text(
                        stringResource(
                            when (left) {
                                OnboardingLeft.Result -> R.string.focustest_see_your_result
                                OnboardingLeft.Reveal -> R.string.onboarding_see_plan
                                else -> R.string.learn_continue_draft
                            },
                        ),
                    )
                }
            }
        },
    ) {
        LearnPageHeader(
            stringResource(
                when (left) {
                    OnboardingLeft.Test -> R.string.placementtest_resume
                    OnboardingLeft.Result -> R.string.placementtest_result_ready
                    OnboardingLeft.Reveal -> R.string.learn_plan_ready_title
                },
            ),
            buddy = buddy,
            expression = if (reveal) BuddyExpression.Cheer else null,
            allStages = allStages,
        )
    }
}

/** A goal with no day: what it is in the page, what to do about it in the bottom bar, the main action last. */
@Composable
internal fun LearnAtRest(
    padding: PaddingValues,
    @DrawableRes icon: Int,
    sentence: String,
    banner: @Composable () -> Unit = {},
    main: @Composable (Modifier) -> Unit,
) {
    LearnPage(
        padding,
        bottomBar = { TaskActions(content = main) },
    ) {
        banner()
        LearnPageHeader(stringResource(R.string.learn_title))
        LearnStatusLine(icon = icon, sentence = sentence, clause = null)
    }
}

/**
 * One readable column, scrolled, as main's `Page`, over the page's [bottomBar] when it has one. With no [columnWidth] it's as
 * wide as the page.
 */
@Composable
internal fun LearnPage(
    padding: PaddingValues,
    columnWidth: Dp = PAGE_WIDTH,
    note: (@Composable () -> Unit)? = null,
    bottomBar: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    val noteRoom = rememberBarNoteRoom()
    BeforeFold { beforeFold ->
        // Where the day's page has its aside beside it, its column starts on the pane's edge: so does this one, so the
        // title and content keep the search field's edge from state to state.
        BoxWithConstraints(beforeFold.fillMaxSize().padding(padding)) {
            val atStart = supportingPaneBeside(maxWidth)
            Column(Modifier.fillMaxSize()) {
                Box(
                    modifier =
                        Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .barNoteViewport(noteRoom)
                            .verticalScroll(rememberBarScrollState()),
                    contentAlignment = if (atStart) Alignment.TopStart else Alignment.TopCenter,
                ) {
                    Column(
                        modifier =
                            Modifier
                                .widthIn(max = columnWidth)
                                .fillMaxWidth()
                                .padding(pagePadding())
                                .padding(bottom = noteRoom.height),
                        verticalArrangement = Arrangement.spacedBy(20.dp),
                    ) {
                        content()
                        BarNoteInPage(noteRoom)
                    }
                }
                if (bottomBar != null) {
                    BottomBar(note = note, columnWidth = columnWidth, columnAtStart = atStart, noteRoom = noteRoom, content = bottomBar)
                }
            }
        }
    }
}

internal val PAGE_WIDTH = 720.dp
