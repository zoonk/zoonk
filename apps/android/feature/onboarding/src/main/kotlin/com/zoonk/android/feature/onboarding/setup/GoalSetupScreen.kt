package com.zoonk.android.feature.onboarding.setup

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.TrackDeckReceived
import com.zoonk.android.data.TrackOnboardingQuestion
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.value
import com.zoonk.android.data.withRead
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.focustest.FocusTestFlow
import com.zoonk.android.feature.onboarding.LocalOnboardingAnnounce
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.start.text
import com.zoonk.android.feature.placementtest.PlacementSetup
import com.zoonk.android.feature.placementtest.PlacementSetupEnd
import com.zoonk.android.feature.placementtest.TestSegments
import com.zoonk.android.feature.placementtest.TestTitle
import com.zoonk.android.feature.placementtest.TestWaysOut
import com.zoonk.android.feature.placementtest.closeTest
import com.zoonk.android.feature.placementtest.rememberWaysOut
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.session.DayStep
import com.zoonk.android.feature.session.DayView
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.feature.warmup.rememberWaitQuiz
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.api.models.Goal
import com.zoonk.api.models.Onboarding
import com.zoonk.api.models.OnboardingAnswerInput.OnboardingAnswerInputPlacementValue
import com.zoonk.api.models.OnboardingAnswerInputPlacement
import com.zoonk.api.models.OnboardingPlacement
import com.zoonk.api.models.OnboardingStep
import kotlinx.datetime.toJavaLocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.util.Locale
import java.util.UUID

@Composable
fun GoalSetupScreen(
    route: AppRoute.GoalSetup,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val placementReport = rememberSaveFailureReport(app, "placement-question")
    val levelTestReport = rememberSaveFailureReport(app, "level-test-question")
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session as? SessionState.SignedIn
    val summary by app.learnerSummary.summary.collectShown()
    CompositionLocalProvider(
        LocalSetupDrafts provides signedIn?.session?.let { SetupDrafts(app.drafts, it, app.sessions) },
        LocalSetupSpeech provides app.speech,
        LocalSetupBuddy provides summary.value?.buddy?.look(),
    ) {
        GoalSetupScreen(
            route,
            app.onboarding,
            app.plans,
            isGuest = signedIn?.isGuest == true,
            navigator,
            warmUps = app.warmUps,
            prepareToday = { app.today.today.refresh() },
            openRevealStep = { day, step, goalId -> app.studyOpener.openRow(day, step, goalId) },
            onReportPlacement = placementReport::open,
            onReportLevelTest = levelTestReport::open,
        )
    }
}

@Composable
fun GoalSetupScreen(
    route: AppRoute.GoalSetup,
    store: OnboardingStore,
    plans: PlanStore,
    isGuest: Boolean,
    navigator: AppNavigator,
    warmUps: WarmUpStore? = null,
    prepareToday: suspend () -> Unit = {},
    openRevealStep: (suspend (DayView, DayStep, UUID) -> MutationResult<AppRoute?>)? = null,
    onReportPlacement: () -> Unit = {},
    onReportLevelTest: () -> Unit = {},
) {
    val backDispatcher = LocalOnBackPressedDispatcherOwner.current?.onBackPressedDispatcher
    val drafts = LocalSetupDrafts.current
    val vm =
        viewModel {
            GoalSetupViewModel(
                store,
                drafts,
                createSavedStateHandle(),
                route.goalId,
                RevealDoors(prepareToday, openRevealStep),
            )
        }
    VisitOf(vm.visit)
    ActOn(vm.startedOver) {
        navigator.closeSection()
        navigator.open(AppRoute.StartGoal())
    }
    val state by store.onboardings[vm.goalId].collectShown()
    val run by vm.follower.run.collectAsStateWithLifecycle()
    val first = run.firstLesson.withRead(state.value?.firstLesson, state.value?.generationId, run.id)
    val claimed = state.value?.warmUp
    val deckId = run.warmUpId ?: claimed?.takeIf { it.status.value == "ready" }?.id?.toString()
    val coming =
        (claimed != null || deckId != null) &&
            (run.status == GenerationRun.Status.Waiting || run.status == GenerationRun.Status.Following) &&
            run.steps["warmUpFailed"] != com.zoonk.android.data.StepState.Completed
    val quiz = key(vm.goalId) { rememberWaitQuiz(deckId, warmUps, coming) }
    TrackDeckReceived(
        vm.goalId,
        deckId,
        state.value
            ?.goal
            ?.details
            .text("onboardingId"),
    )
    val view = (state as? LoadState.Loaded)?.value
    val step = vm.flow.current
    rememberPoll(
        active =
            (run.ended || run.isStopped) && (step == OnboardingStep.PLAN || step == OnboardingStep.SCHEDULE) && first != null &&
                !first.ready &&
                !first.done &&
                !first.stopped,
        key = run.id,
    ) { store.onboardings[vm.goalId].refreshed() }
    val inQuestions = step != null && step != OnboardingStep.PLAN
    val testing = vm.placementProgress.takeIf { step == OnboardingStep.PLACEMENT }
    val back = { vm.back() }.takeIf { inQuestions && testing == null && vm.flow.goingBack() != null }

    // The time question keeps what the learner set while a screen after it is open, such as the date they went to change.
    val schedule = rememberSaveableStateHolder()
    val keepsSchedule = step == OnboardingStep.SCHEDULE || OnboardingStep.SCHEDULE in vm.flow.history
    LaunchedEffect(keepsSchedule) { if (!keepsSchedule) schedule.removeState(OnboardingStep.SCHEDULE.value) }

    view?.let { LaunchedEffect(it.goal.id) { vm.begin(it) } }
    if (view?.goal?.kind == Goal.Kind.EXPLAIN) {
        LaunchedEffect(view.goal.id) {
            navigator.closeSection()
            navigator.open(AppRoute.Explain(view.goal.id.toString()))
        }
    }

    // A test's answers are final and saved: its ✕ and Back leave the setup as Finish later does, never a
    // step back, and Start over waits until it ends.
    val tracker = LocalEventTracker.current
    val leave = {
        testing?.asking?.let { tracker.track(it.left) }
        navigator.showRoot(AppTab.Today)
    }
    val waysOut = rememberWaysOut()
    val close = { closeTest(testing, waysOut, leave) }
    BackHandler(enabled = back != null || testing != null) { if (testing != null) close() else back?.invoke() }

    PageScaffold(
        onBack = {
            if (backDispatcher?.hasEnabledCallbacks() == true) backDispatcher.onBackPressed() else navigator.back()
        },
        closes = testing != null,
        middle = {
            when {
                testing != null -> {
                    ProvideTextStyle(MaterialTheme.typography.titleSmall) { TestTitle(testing) }
                }

                else -> {
                    view?.let { setupProgress(vm.flow, it.steps) }?.let { StepDots(it) }
                }
            }
        },
        actions = {
            if (view != null && inQuestions && testing == null) {
                if (step.profileQuestion != null && view.steps.any { it != step && it.profileQuestion != null }) {
                    val skipLabel = stringResource(R.string.profile_questions_skip_all_label)
                    TextButton(
                        onClick = { vm.skipProfiles(false) },
                        enabled = !vm.isSaving && !vm.isStartingOver,
                        modifier =
                            Modifier.semantics {
                                contentDescription =
                                    skipLabel
                            },
                    ) {
                        Text(stringResource(R.string.profile_questions_skip_all))
                    }
                }
                MoreMenu(
                    disabled = vm.isSaving || vm.isStartingOver,
                    onNeverAsk =
                        {
                            vm.skipProfiles(true)
                        }.takeIf { step.profileQuestion != null },
                    onFinishLater = { navigator.showRoot(AppTab.Today) },
                    onStartOver = { vm.startOver(view.goalIds.map { it.toString() }) },
                )
            }
        },
    ) { padding ->
        var span by remember { mutableStateOf<PageSpan?>(null) }
        var announced by remember { mutableStateOf("") }
        val announce = remember { { text: String -> announced = text } }

        BoxWithConstraints(Modifier.padding(padding).consumeWindowInsets(padding).onPageSpan { span = it }) {
            val fold = spreadFold(maxWidth, span)
            val bookFold = pageFold(maxWidth, span)
            CompositionLocalProvider(
                LocalSetupQuiz provides quiz,
                LocalWaitBeside provides (fold != null || supportingPaneBeside(maxWidth)),
                LocalSetupLayout provides
                    SetupLayout(
                        fold,
                        supportingPane = fold == null && (testing == null || bookFold == null),
                        foldAside = testing == null,
                        aside = { view?.let { PlanSoFar(it.goal) } },
                        failure =
                            if (vm.saveFailed && step != OnboardingStep.PLAN) {
                                vm.dayTooShort?.let { dayTooShortWords(it) } ?: stringResource(R.string.onboarding_save_failed)
                            } else {
                                null
                            },
                    ),
            ) {
                Column(Modifier.fillMaxSize()) {
                    TestSegments(testing)
                    when (val shown = state) {
                        is LoadState.Loaded -> {
                            step?.let {
                                val setupStep: @Composable () -> Unit = {
                                    SetupStep(
                                        it,
                                        shown.value,
                                        vm,
                                        store,
                                        plans,
                                        isGuest,
                                        navigator,
                                        openRevealStep,
                                        announce,
                                        run,
                                        onReportPlacement,
                                        onReportLevelTest,
                                    )
                                }
                                if (it == OnboardingStep.SCHEDULE) schedule.SaveableStateProvider(it.value, setupStep) else setupStep()
                            }
                        }

                        is LoadState.Failed -> {
                            SetupContent {
                                if (shown.error == ApiError.NotFound) {
                                    NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) })
                                } else {
                                    LoadFailedMessage(onRetry = { vm.reload() })
                                }
                            }
                        }

                        else -> {}
                    }
                }
            }
            ActivityAnnouncement(announced)
        }
    }
    TestWaysOut(testing, waysOut, leave)
}

@Composable
private fun ColumnScope.SetupStep(
    step: OnboardingStep,
    view: Onboarding,
    vm: GoalSetupViewModel,
    store: OnboardingStore,
    plans: PlanStore,
    isGuest: Boolean,
    navigator: AppNavigator,
    openRevealStep: (suspend (DayView, DayStep, UUID) -> MutationResult<AppRoute?>)?,
    announce: (String) -> Unit,
    run: GenerationRun,
    onReportPlacement: () -> Unit,
    onReportLevelTest: () -> Unit,
) {
    val subject = view.subject(currentLocale())
    val pending = vm.isSaving
    val onRetryRun = vm.follower::retry.takeIf { run.failure == GenerationFailure.Connection || vm.follower.canRestart }
    val onboardingId = view.goal.details.text("onboardingId")
    if (step != OnboardingStep.SCHEDULE && step != OnboardingStep.PLAN &&
        step != OnboardingStep.PLACEMENT
    ) {
        TrackOnboardingQuestion(view.goal.id.toString(), step.value, onboardingId)
    }
    val firstLesson = run.firstLesson.withRead(view.firstLesson, view.generationId, run.id)
    val startFirstLesson = firstLesson?.let { first -> { navigator.open(AppRoute.Lesson(first.id)) } }
    ActOn(vm.startLesson) { startFirstLesson?.invoke() }
    ActOn(vm.revealed) { leadToRevealed(navigator, it) }
    // Placement follows the run itself, so only the questions say it stopped.
    val planStart = PlanStart(run, onRetryRun).takeIf { step != OnboardingStep.PLACEMENT && step != OnboardingStep.PLAN }

    CompositionLocalProvider(
        LocalPlanStart provides planStart,
        LocalSetupAim provides
            SetupAimContext(
                view.languageAim,
                vm.isSaving,
                vm.aimFailed,
                { aim -> vm.changeAim(plans, aim) },
                vm.aimSaved,
                vm.aimSheet,
            ),
        LocalSetupWait provides
            SetupWaitContext(
                view.goal.id.toString(),
                firstLesson,
                startFirstLesson,
                view.planReadiness.ready || run.planMade,
                run.warmUpId,
                view.libraryCourse,
                view.libraryCourse?.let { course -> { navigator.open(AppRoute.CatalogCourse(course.courseId.toString())) } },
            ),
        LocalOnboardingAnnounce provides announce,
    ) {
        QuestionStep(
            step,
            view,
            vm,
            store,
            plans,
            isGuest,
            navigator,
            subject,
            pending,
            run,
            onRetryRun,
            openRevealStep,
            onReportPlacement,
            onReportLevelTest,
        )
    }
}

@Composable
private fun ColumnScope.QuestionStep(
    step: OnboardingStep,
    view: Onboarding,
    vm: GoalSetupViewModel,
    store: OnboardingStore,
    plans: PlanStore,
    isGuest: Boolean,
    navigator: AppNavigator,
    subject: String,
    pending: Boolean,
    run: GenerationRun,
    onRetryRun: (() -> Unit)?,
    openRevealStep: (suspend (DayView, DayStep, UUID) -> MutationResult<AppRoute?>)?,
    onReportPlacement: () -> Unit,
    onReportLevelTest: () -> Unit,
) {
    when (step) {
        OnboardingStep.UNKNOWN_DEFAULT_OPEN_API -> {}

        OnboardingStep.ADDRESS_FORM,
        OnboardingStep.WORK,
        OnboardingStep.TOOLS,
        OnboardingStep.STUDIES,
        OnboardingStep.WATCH,
        OnboardingStep.LISTEN,
        OnboardingStep.PLAY,
        OnboardingStep.READ,
        OnboardingStep.ACTIVITIES,
        OnboardingStep.CONDITIONS,
        OnboardingStep.LEARNING_SUPPORT,
        -> {
            key(step) { ProfileStep(step, view, vm) }
        }

        OnboardingStep.CONTENT_COUNTRY -> {
            CountryStep(subject, view.contentCountry, view.goal.kind == Goal.Kind.EXAM, view.goal.language, pending, vm::answer)
        }

        OnboardingStep.PURPOSE -> {
            PurposeStep(subject, pending, vm::answer)
        }

        OnboardingStep.ROLE -> {
            RoleStep(
                careerChange = view.goal.details.text("purpose") == "careerChange",
                pending,
                rememberUnsentWords(vm.goalId, step.value, count = 2),
                vm::answer,
            )
        }

        OnboardingStep.REASON -> {
            ReasonStep(
                subject,
                view.languageAim,
                certificateExample(view.goal.targetLanguage, view.goal.targetRegion),
                pending,
                rememberUnsentWords(vm.goalId, step.value, count = 2),
                vm::answer,
            )
        }

        OnboardingStep.TARGET -> {
            TextStep(
                when (view.goal.details.text("examTarget")) {
                    "position" -> TextQuestion.Position
                    "score" -> TextQuestion.Score
                    else -> TextQuestion.Admission
                },
                subject,
                pending,
                rememberUnsentWords(vm.goalId, step.value, count = 1),
                vm::answer,
            )
        }

        OnboardingStep.TARGET_DATE -> {
            DateStep(
                subject,
                view.bookedExam,
                view.examDays,
                view.goal.targetDate?.toJavaLocalDate(),
                view.dateProblem,
                view.goal.timezone,
                pending,
                vm::answer,
            )
        }

        OnboardingStep.FOLLOW_UPS -> {
            FollowUpsStep(view.followUps, pending, rememberUnsentWords(vm.goalId, step.value, count = view.followUps.size), vm::answer)
        }

        OnboardingStep.EXAM_CHOICE -> {
            ExamChoiceStep(subject, view.examChoices, pending, vm::answer)
        }

        OnboardingStep.LEVEL -> {
            if (view.examSubjects.size > 1) {
                SubjectsLevelStep(subject, view.examSubjects, view.goal.details.texts("knownSubjects"), pending, vm::answer)
            } else {
                LevelStep(subject, view.goal.levelChoice(), view.quickTestMinutes.toInt(), pending, vm::answer)
            }
        }

        OnboardingStep.SCHEDULE -> {
            ScheduleStep(
                view.goal,
                view.recommendedMinutes.toInt(),
                view.timeChoices,
                view.planReadiness,
                run,
                store,
                vm,
                pending,
                startsOnRecommended = view.startsOnRecommended,
            )
        }

        OnboardingStep.BUDDY -> {
            BuddyStep(pending, vm::answer)
        }

        OnboardingStep.PLACEMENT -> {
            fun placementAnswer(attemptId: UUID? = null) =
                OnboardingAnswerInputPlacementValue(
                    OnboardingAnswerInputPlacement(OnboardingAnswerInputPlacement.Question.PLACEMENT, attemptId),
                )
            val placed = {
                vm.answer(placementAnswer(), from = OnboardingStep.PLACEMENT, showFailure = false)
            }
            if (view.goal.kind == Goal.Kind.EXAM) {
                FocusTestFlow(
                    goalId = view.goal.id.toString(),
                    subject = subject,
                    store = store,
                    plans = plans,
                    run = run,
                    onRetryRun = onRetryRun,
                    onSitting = { vm.placementProgress = it },
                    handBack = { placed()?.await() ?: WriteOutcome.Obsolete },
                    asked = view.placement?.mode == OnboardingPlacement.Mode.DIRECT,
                    firstLesson = view.firstLesson?.title,
                    onReportSaveFailure = onReportPlacement,
                )
            } else {
                PlacementSetup(
                    goalId = view.goal.id,
                    subject = subject,
                    language =
                        view.goal.details
                            .text("nativeLanguage")
                            ?.takeIf(String::isNotBlank) ?: view.goal.language,
                    targetLanguage = view.goal.targetLanguage.takeIf { view.goal.kind == Goal.Kind.LANGUAGE },
                    placement = view.placement,
                    firstLesson = view.firstLesson?.title,
                    store = store,
                    plans = plans,
                    navigator = navigator,
                    end =
                        PlacementSetupEnd(
                            saving = pending,
                            continueWith = { vm.answer(placementAnswer(it), from = OnboardingStep.PLACEMENT) },
                        ),
                    onSitting = { vm.placementProgress = it },
                    onReportSaveFailure = if (view.goal.kind == Goal.Kind.LANGUAGE) onReportLevelTest else onReportPlacement,
                )
            }
        }

        OnboardingStep.PLAN -> {
            PlanRevealStep(
                view.goal,
                isGuest,
                run,
                onRetryRun,
                plans,
                navigator,
                onReveal = vm::reveal,
                startStepFailed = vm.startStepFailed,
                onOpenStep = openRevealStep?.let { { day, step -> vm.openRevealStep(day, step) } },
                saving = vm.isSaving,
                saveFailed = vm.saveFailed,
                onUseNoticeDay = { vm.useNoticeDay(plans, it) },
                today = store.revealToday[view.goal.id.toString()],
            )
        }
    }
}

@Composable
private fun StepDots(progress: SetupProgress) {
    val (answered, total) = progress
    val ink = MaterialTheme.colorScheme.onSurface
    MeterParts(
        parts =
            (0 until total).map { index ->
                MeterPart(
                    when {
                        index < answered -> MeterPart.Fill.Solid(ink.copy(alpha = DONE_ALPHA))
                        index == answered -> MeterPart.Fill.Solid(ink)
                        else -> MeterPart.Fill.Track
                    },
                )
            },
        modifier = Modifier.width(BAR_PROGRESS_WIDTH),
        height = BAR_PROGRESS_HEIGHT,
        gap = STEP_DOTS_GAP,
        contentDescription = stringResource(R.string.onboarding_step_of, answered + 1, total),
    )
}

@Composable
private fun MoreMenu(
    disabled: Boolean,
    onNeverAsk: (() -> Unit)? = null,
    onFinishLater: () -> Unit,
    onStartOver: () -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    var confirming by rememberSaveable { mutableStateOf(false) }

    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.onboarding_more), enabled = !disabled)
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (onNeverAsk != null) {
                DropdownMenuItem(text = {
                    MenuText(
                        R.string.profile_questions_never_ask,
                        R.string.profile_questions_never_ask_help,
                    )
                }, onClick = {
                    open = false
                    onNeverAsk()
                })
            }
            DropdownMenuItem(
                text = { MenuText(R.string.onboarding_finish_later, R.string.onboarding_finish_later_description) },
                onClick = {
                    open = false
                    onFinishLater()
                },
            )
            DropdownMenuItem(
                text = { MenuText(R.string.onboarding_start_over, R.string.onboarding_start_over_description) },
                onClick = {
                    open = false
                    confirming = true
                },
            )
        }
    }

    if (confirming) {
        AlertDialog(
            onDismissRequest = { confirming = false },
            title = { Text(stringResource(R.string.onboarding_start_over_title)) },
            text = { Text(stringResource(R.string.onboarding_start_over_confirm)) },
            confirmButton = {
                TextButton(
                    onClick = {
                        confirming = false
                        onStartOver()
                    },
                ) { Text(stringResource(R.string.onboarding_start_over)) }
            },
            dismissButton = { TextButton(onClick = { confirming = false }) { Text(stringResource(R.string.onboarding_cancel)) } },
        )
    }
}

@Composable
private fun MenuText(
    title: Int,
    description: Int,
) {
    Column {
        Text(stringResource(title))
        Text(stringResource(description), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

/** Written to sit mid-sentence ("inglês"); the chip starts a line, so it starts with a capital. */
private fun Onboarding.subject(locale: Locale): String =
    goal.details.text("subject")?.replaceFirstChar { it.titlecase(locale) } ?: goal.displayName

private fun Goal.levelChoice(): LevelChoice? {
    val level =
        details.text("level")?.let { saved ->
            com.zoonk.api.models.OnboardingAnswerInputLevel.Level.entries.find {
                it.value ==
                    saved
            }
        }
    if (level != null) return LevelChoice.Own(level)
    val answered = (details["answered"] as? JsonArray)?.any { (it as? JsonPrimitive)?.contentOrNull == "level" } == true
    return LevelChoice.QuickTest.takeIf { answered }
}

private fun Map<String, kotlinx.serialization.json.JsonElement>.texts(key: String): List<String> =
    (get(key) as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }

private const val DONE_ALPHA = 0.25f

private val STEP_DOTS_GAP = 3.dp

@Composable
private fun dayTooShortWords(short: Refusal.DayTooShort): String =
    pluralStringResource(R.plurals.onboarding_day_too_short, short.goals, formatMinutes(short.minutes, currentLocale()), short.goals)
