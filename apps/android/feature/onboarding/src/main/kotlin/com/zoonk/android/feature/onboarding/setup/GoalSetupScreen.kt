package com.zoonk.android.feature.onboarding.setup

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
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
import com.zoonk.android.data.SessionState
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
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.start.text
import com.zoonk.android.feature.placementtest.PlacementSetup
import com.zoonk.android.feature.placementtest.PlacementSetupEnd
import com.zoonk.android.feature.placementtest.Sitting
import com.zoonk.android.feature.placementtest.TestSegments
import com.zoonk.android.feature.placementtest.TestTitle
import com.zoonk.android.feature.placementtest.TestWaysOut
import com.zoonk.android.feature.placementtest.closeTest
import com.zoonk.android.feature.placementtest.rememberWaysOut
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.feature.wait.except
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.feature.wait.rememberSampleLessons
import com.zoonk.android.feature.wait.setupWait
import com.zoonk.android.feature.wait.stop
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.BusyContent
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.api.models.BuddyInput
import com.zoonk.api.models.OnboardingPlacement
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathOnboarding
import com.zoonk.api.models.PathOnboardingAnswerInput.PathOnboardingAnswerInputPlacementValue
import com.zoonk.api.models.PathOnboardingAnswerInputPlacement
import com.zoonk.api.models.PathOnboardingStep
import com.zoonk.api.models.SampleLesson
import kotlinx.datetime.toJavaLocalDate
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
    val answersReport = rememberSaveFailureReport(app, "onboarding-answers")
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session as? SessionState.SignedIn
    val summary by app.learnerSummary.summary.collectShown()
    CompositionLocalProvider(
        LocalSetupDrafts provides signedIn?.session?.let { SetupDrafts(app.drafts, it, app.sessions) },
        LocalSetupSpeech provides app.speech,
        LocalSetupBuddy provides summary.value?.buddy?.look(),
        LocalOwnBuddy provides
            summary.value?.buddy?.let { own ->
                BuddyInput.Kind.entries
                    .find { it.value == own.kind.value }
                    ?.let { BuddyInput(kind = it, name = own.name) }
            },
    ) {
        GoalSetupScreen(
            route,
            app.onboarding,
            app.plans,
            isGuest = signedIn?.isGuest == true,
            navigator,
            sampleLessons = rememberSampleLessons(app.sampleLessons),
            prepareToday = { app.today.today.refresh() },
            stops = app.goalStops,
            onReportPlacement = placementReport::open,
            onReportLevelTest = levelTestReport::open,
            onReportAnswers = answersReport::open,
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
    sampleLessons: List<SampleLesson> = emptyList(),
    prepareToday: suspend () -> Unit = {},
    stops: GoalStopStore? = null,
    onReportPlacement: () -> Unit = {},
    onReportLevelTest: () -> Unit = {},
    onReportAnswers: () -> Unit = {},
) {
    val backDispatcher = LocalOnBackPressedDispatcherOwner.current?.onBackPressedDispatcher
    val drafts = LocalSetupDrafts.current
    val vm =
        viewModel {
            GoalSetupViewModel(store, drafts, createSavedStateHandle(), route.goalId, route.tailor)
        }
    VisitOf(vm.visit)
    ActOn(vm.startedOver) {
        navigator.closeSection()
        navigator.open(AppRoute.StartGoal())
    }
    val state by store.onboarding(vm.goalId, vm.tailor).collectShown()
    val run by vm.follower.run.collectAsStateWithLifecycle()
    val first = run.firstLesson.withRead(state.value?.firstLesson, state.value?.generationId, run.id)
    val view = (state as? LoadState.Loaded)?.value
    // The run names a lesson the goal's read doesn't offer: read the goal's opening again before offering any.
    val streamed = run.firstLesson
    val readOpening = view?.firstLesson?.id?.toString()
    LaunchedEffect(streamed?.id, streamed?.ready, readOpening, view != null) {
        if (view != null && streamed != null && streamed.id != readOpening) store.onboarding(vm.goalId, vm.tailor).refresh()
    }
    val step = vm.flow.current
    rememberPoll(
        active =
            (run.ended || run.isStopped) && step == PathOnboardingStep.PLAN && first != null &&
                !first.ready &&
                !first.done &&
                !first.stopped,
        key = run.id,
    ) { store.onboarding(vm.goalId, vm.tailor).refreshed() }
    val inQuestions = step != null && step != PathOnboardingStep.PLAN
    val showsLessons = vm.showsLessons && inQuestions && step != PathOnboardingStep.PLACEMENT
    val testing = if (step == PathOnboardingStep.PLACEMENT) vm.placementProgress ?: Sitting() else null
    val questionBack = inQuestions && (vm.flow.history.isNotEmpty() || vm.followUpIndex > 0)
    val fromCard = navigator.previousRoute is AppRoute.StartGoal
    val pastCard = fromCard && (step == PathOnboardingStep.PLAN || vm.goalId != route.goalId)

    // Lesson 1 started elsewhere leaves only the plan: the setup opens on what the server says now, never a kept read.
    val fresh by store.onboarding(vm.goalId, vm.tailor).freshState.collectAsStateWithLifecycle()
    val begins = vm.flow.current != null || fresh is LoadState.Loaded || fresh is LoadState.Failed
    view?.takeIf { begins }?.let { LaunchedEffect(it.goal.id) { vm.begin(it) } }
    view?.let { LaunchedEffect(it.steps) { vm.read(it) } }
    if (view?.goal?.kind == PathGoal.Kind.EXPLAIN) {
        LaunchedEffect(view.goal.id) {
            navigator.closeSection()
            navigator.open(AppRoute.Explain(view.goal.id.toString()))
        }
    }

    // A test's answers are final and saved: its ✕ and Back leave the setup as Finish later does, never a
    // step back, and Start over waits until it ends.
    val tracker = LocalEventTracker.current
    val leaveTest = { vm.requestExit(SetupExit.CloseTest) }
    ActOn(vm.readyToLeave) { exit ->
        if (exit == SetupExit.Back) {
            if (pastCard) navigator.closeSection() else navigator.back()
        } else {
            if (exit == SetupExit.CloseTest) testing?.asking?.let { tracker.track(it.left) }
            navigator.showRoot(AppTab.Today)
        }
    }
    val waysOut = rememberWaysOut()
    val saveBlocked = vm.flow.queue.failed || vm.flow.queue.refused != null
    LaunchedEffect(saveBlocked) { if (saveBlocked) waysOut.value = false }
    val back: () -> Unit = {
        when {
            showsLessons -> vm.showLessons(false)
            vm.answerPending -> Unit
            testing != null -> closeTest(testing, waysOut, leaveTest)
            questionBack -> vm.back()
            else -> vm.requestExit(SetupExit.Back)
        }
    }
    val handlesBack =
        showsLessons || questionBack || testing != null || vm.answerPending || pastCard ||
            vm.flow.queue.answers
                .isNotEmpty()
    BackHandler(enabled = handlesBack, onBack = back)
    val backBusy = vm.leaving == SetupExit.Back || (vm.leaving == SetupExit.CloseTest && !waysOut.value)

    PageScaffold(
        columnWidth = if (testing == null) SETUP_COLUMN_WIDTH else Dp.Unspecified,
        supportingPane = testing == null,
        onBack = {
            if (backDispatcher?.hasEnabledCallbacks() == true) backDispatcher.onBackPressed() else back()
        },
        backEnabled = !vm.answerPending || backBusy,
        backBusy = backBusy,
        // The lessons to try cover a question: Back returns to it.
        closes = !showsLessons && (testing != null || (!questionBack && (pastCard || (inQuestions && !fromCard)))),
        middle = {
            when {
                testing != null -> {
                    ProvideTextStyle(MaterialTheme.typography.titleSmall) { TestTitle(testing) }
                }

                else -> {
                    view
                        ?.takeIf { vm.tailor && !showsLessons }
                        ?.let { setupProgress(vm.flow, it.followUps.size, vm.followUpIndex) }
                        ?.let { StepDots(it.total, it.answered) }
                }
            }
        },
        actions = {
            if (view != null && inQuestions && testing == null) {
                val profile = step.profileQuestion != null
                MoreMenu(
                    enabled = !vm.isStartingOver && vm.leaving == null,
                    answersPending = vm.answerPending,
                    finishingLater = vm.leaving == SetupExit.FinishLater,
                    onSkipAll =
                        { vm.skipProfiles(false) }
                            .takeIf { profile && vm.flow.stepsAhead.any { it != step && it.profileQuestion != null } },
                    onNeverAsk = { vm.skipProfiles(true) }.takeIf { profile },
                    onFinishLater = { vm.requestExit(SetupExit.FinishLater) },
                    onStartOver = { vm.startOver(view.goalIds.map { it.toString() }) },
                )
            }
        },
    ) { padding ->
        var span by remember { mutableStateOf<PageSpan?>(null) }
        val stepGuard = rememberPressGuard(step?.let { Triple(it, vm.followUpIndex, showsLessons) }, afterOwnPress = true)
        var announced by remember { mutableStateOf("") }
        val announce = remember { { text: String -> announced = text } }

        BoxWithConstraints(Modifier.padding(padding).consumeWindowInsets(padding).onPageSpan { span = it }) {
            val fold = spreadFold(maxWidth, span)
            val bookFold = pageFold(maxWidth, span)
            CompositionLocalProvider(
                LocalWaitBeside provides (fold != null || supportingPaneBeside(maxWidth)),
                LocalSetupLayout provides
                    SetupLayout(
                        fold = fold,
                        previousAnswer = if (questionBack && !vm.answerPending) ({ vm.back() }) else null,
                        supportingPane = fold == null && (testing == null || bookFold == null),
                        foldAside = testing?.asking == null,
                        aside = { view?.let { PlanSoFar(it.goal) } },
                        failure = setupFailure(vm, step, onReportAnswers),
                    ),
                LocalStepPressGuard provides stepGuard,
            ) {
                Column(Modifier.fillMaxSize()) {
                    TestSegments(testing)
                    when (val shown = state) {
                        is LoadState.Loaded -> {
                            if (step == null) PageLoading()
                            step?.let {
                                SetupStep(
                                    it,
                                    shown.value,
                                    vm,
                                    store,
                                    plans,
                                    isGuest,
                                    navigator,
                                    RevealDoors(prepareToday, stops),
                                    announce,
                                    run,
                                    sampleLessons,
                                    showsLessons,
                                    onReportPlacement,
                                    onReportLevelTest,
                                )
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

                        LoadState.Idle, LoadState.Loading -> {
                            PageLoading()
                        }

                        LoadState.Empty -> {
                            SetupContent { NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }) }
                        }
                    }
                }
            }
            ActivityAnnouncement(announced)
        }
    }
    TestWaysOut(testing, waysOut, busy = vm.leaving == SetupExit.CloseTest, leave = leaveTest)
}

@Composable
private fun ColumnScope.SetupStep(
    step: PathOnboardingStep,
    view: PathOnboarding,
    vm: GoalSetupViewModel,
    store: OnboardingStore,
    plans: PlanStore,
    isGuest: Boolean,
    navigator: AppNavigator,
    doors: RevealDoors,
    announce: (String) -> Unit,
    run: GenerationRun,
    sampleLessons: List<SampleLesson>,
    showsLessons: Boolean,
    onReportPlacement: () -> Unit,
    onReportLevelTest: () -> Unit,
) {
    val subject = view.subject(currentLocale())
    val pending = vm.answerPending
    val onRetryRun = vm.follower::retry.takeIf { run.failure == GenerationFailure.Connection || vm.follower.canRestart }
    val onboardingId = view.goal.details.text("onboardingId")
    if (step != PathOnboardingStep.PLAN && step != PathOnboardingStep.PLACEMENT) {
        TrackOnboardingQuestion(view.goal.id.toString(), step.value, onboardingId)
    }
    val goalId = view.goal.id.toString()
    val firstLesson = run.firstLesson.withRead(view.firstLesson, view.generationId, run.id)
    val startLesson = { lessonId: String -> navigator.open(AppRoute.Lesson(lessonId)) }
    val lessons =
        TryLessons(
            sampleLessons.except(view.goal.primaryCourseId?.toString(), view.goal.targetLanguage),
            play = { navigator.open(AppRoute.Lesson(it.lesson.id.toString(), tried = AppRoute.Lesson.Tried(goalId))) },
        )
    // A learner who passed a ready lesson 1 to tailor the plan first has chosen already, so their questions don't offer it again.
    val openedReady = rememberSaveable(goalId) { firstLesson?.ready == true && firstLesson.done.not() }
    val wait = setupWait(firstLesson, view.planReadiness.ready, view.planReadiness.readingNotice, run.stop(onRetryRun), tailor = false)
    val question = step != PathOnboardingStep.PLAN && step != PathOnboardingStep.PLACEMENT
    val waitShown =
        wait is SetupWait.Stopped ||
            ((wait is SetupWait.Lesson || wait is SetupWait.LessonReady) && !(vm.tailor && openedReady))
    val questionWait =
        if (question && waitShown) {
            QuestionWait(
                wait,
                view.goal.kind,
                run,
                answersFirst = vm.answersFirst,
                tailor = vm.tailor,
                offersLessons = lessons.lessons.isNotEmpty(),
                onAnswerFirst = vm::answerFirst,
                onTry = { vm.showLessons(true) },
                onStartLesson = startLesson,
            )
        } else {
            null
        }
    // Placement follows the run itself, and the strip says the plan stopped over a question.
    val planStart =
        PlanStart(run, onRetryRun).takeIf {
            !view.planReadiness.ready && step != PathOnboardingStep.PLACEMENT && step != PathOnboardingStep.PLAN && questionWait == null
        }

    CompositionLocalProvider(
        LocalPlanStart provides planStart,
        LocalSetupWait provides SetupWaitContext(goalId, view.goal.kind, firstLesson, startLesson, lessons),
        LocalQuestionWait provides questionWait,
        LocalOnboardingAnnounce provides announce,
    ) {
        val questions = rememberSaveableStateHolder()
        if (showsLessons && questionWait != null && lessons.lessons.isNotEmpty()) {
            QuestionWaitLessons(subject, questionWait, lessons)
        } else if (vm.flow.waitsForAnswers) {
            // A screen that reads the server opens once the answers before it are saved: about a second.
            StepLoading(onRetry = vm::retry.takeIf { vm.flow.queue.failed })
        } else {
            // The lessons to try only cover a question: what was picked or typed in it is there when the learner comes back.
            val key = step
            questions.SaveableStateProvider(key) {
                // Kept only while the lessons cover it: a question left for another starts afresh, as it always did.
                DisposableEffect(key) { onDispose { if (!vm.showsLessons) questions.removeState(key) } }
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
                    doors,
                    onReportPlacement,
                    onReportLevelTest,
                )
            }
        }
    }
}

@Composable
private fun ColumnScope.QuestionStep(
    step: PathOnboardingStep,
    view: PathOnboarding,
    vm: GoalSetupViewModel,
    store: OnboardingStore,
    plans: PlanStore,
    isGuest: Boolean,
    navigator: AppNavigator,
    subject: String,
    pending: Boolean,
    run: GenerationRun,
    onRetryRun: (() -> Unit)?,
    doors: RevealDoors,
    onReportPlacement: () -> Unit,
    onReportLevelTest: () -> Unit,
) {
    val given = vm.flow.given(step)
    val details = view.goal.details
    when (step) {
        PathOnboardingStep.UNKNOWN_DEFAULT_OPEN_API -> {}

        PathOnboardingStep.ADDRESS_FORM,
        PathOnboardingStep.WORK,
        PathOnboardingStep.TOOLS,
        PathOnboardingStep.STUDIES,
        PathOnboardingStep.WATCH,
        PathOnboardingStep.LISTEN,
        PathOnboardingStep.PLAY,
        PathOnboardingStep.READ,
        PathOnboardingStep.ACTIVITIES,
        PathOnboardingStep.CONDITIONS,
        PathOnboardingStep.LEARNING_SUPPORT,
        -> {
            key(step) { ProfileStep(step, view, vm) }
        }

        PathOnboardingStep.CONTENT_COUNTRY -> {
            CountryStep(
                subject,
                view.contentCountry,
                view.goal.kind == PathGoal.Kind.EXAM,
                view.goal.language,
                pending,
                vm::answer,
                given = given,
            )
        }

        PathOnboardingStep.PURPOSE -> {
            PurposeStep(subject, openingPurpose(given, details), pending, vm::answer)
        }

        PathOnboardingStep.ROLE -> {
            val words = rememberUnsentWords(vm.goalId, step.value, count = 2, openingRole(given, details))
            RoleStep(
                subject,
                careerChange = details.text("purpose") == "careerChange",
                pending,
                words,
            ) { vm.answer(it, words = words.values) }
        }

        PathOnboardingStep.REASON -> {
            val words = rememberUnsentWords(vm.goalId, step.value, count = 2, openingReason(given, details))
            ReasonStep(
                subject,
                view.languageAim,
                certificateExample(view.goal.targetLanguage, view.goal.targetRegion),
                pending,
                words,
            ) { vm.answer(it, words = words.values) }
        }

        PathOnboardingStep.TARGET -> {
            val words = rememberUnsentWords(vm.goalId, step.value, count = 1, openingTarget(given, details))
            TextStep(
                when (details.text("examTarget")) {
                    "position" -> TextQuestion.Position
                    "score" -> TextQuestion.Score
                    else -> TextQuestion.Admission
                },
                subject,
                pending,
                words,
            ) { vm.answer(it, words = words.values) }
        }

        PathOnboardingStep.TARGET_DATE -> {
            DateStep(
                subject,
                view.bookedExam,
                view.examDays,
                openingDate(given, view.goal)?.toJavaLocalDate(),
                view.dateProblem,
                view.goal.timezone,
                pending,
                vm::answer,
            )
        }

        PathOnboardingStep.FOLLOW_UPS -> {
            val answered = openingFollowUps(given, details, view.followUps)
            val words = rememberUnsentWords(vm.goalId, step.value, view.followUps.size, answered)
            FollowUpsStep(subject, view.followUps, vm.followUpIndex, pending, words, vm::nextFollowUp) {
                vm.answer(it, words = words.values)
            }
        }

        PathOnboardingStep.EXAM_CHOICE -> {
            ExamChoiceStep(subject, view.examChoices, pending, vm::answer)
        }

        PathOnboardingStep.LEVEL -> {
            if (view.examSubjects.size > 1) {
                SubjectsLevelStep(subject, view.examSubjects, openingKnownSubjects(given, details), pending, vm::answer)
            } else {
                LevelStep(subject, openingLevel(given, view.goal), view.quickTestMinutes.toInt(), pending, vm::answer)
            }
        }

        PathOnboardingStep.BUDDY -> {
            BuddyStep(openingBuddy(given, LocalOwnBuddy.current), pending, vm::answer)
        }

        PathOnboardingStep.PLACEMENT -> {
            fun placementAnswer(attemptId: UUID? = null) =
                PathOnboardingAnswerInputPlacementValue(
                    PathOnboardingAnswerInputPlacement(PathOnboardingAnswerInputPlacement.Question.PLACEMENT, attemptId),
                )
            val placed = { vm.answer(placementAnswer()) }
            if (view.goal.kind == PathGoal.Kind.EXAM) {
                FocusTestFlow(
                    goalId = view.goal.id.toString(),
                    subject = subject,
                    store = store,
                    plans = plans,
                    run = run,
                    onRetryRun = onRetryRun,
                    onSitting = { vm.placementProgress = it },
                    handBack = { if (placed()) WriteOutcome.Done(Unit) else WriteOutcome.Obsolete },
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
                    targetLanguage = view.goal.targetLanguage.takeIf { view.goal.kind == PathGoal.Kind.LANGUAGE },
                    placement = view.placement,
                    firstLesson = view.firstLesson?.title,
                    store = store,
                    plans = plans,
                    navigator = navigator,
                    end =
                        PlacementSetupEnd(
                            saving = pending,
                            continueWith = { vm.answer(placementAnswer(it)) },
                        ),
                    onSitting = { vm.placementProgress = it },
                    onReportSaveFailure = if (view.goal.kind == PathGoal.Kind.LANGUAGE) onReportLevelTest else onReportPlacement,
                )
            }
        }

        PathOnboardingStep.PLAN -> {
            PlanRevealStep(
                view.goal,
                isGuest,
                run,
                onRetryRun,
                plans,
                store,
                navigator,
                doors,
                subject = subject,
                tailor = vm.tailor,
                onTailor =
                    { navigator.open(AppRoute.GoalSetup(view.goal.id.toString(), tailor = true)) }
                        .takeIf { view.canTailor && !vm.tailor },
            )
        }
    }
}

@Composable
private fun MoreMenu(
    enabled: Boolean,
    answersPending: Boolean,
    finishingLater: Boolean,
    onSkipAll: (() -> Unit)? = null,
    onNeverAsk: (() -> Unit)? = null,
    onFinishLater: () -> Unit,
    onStartOver: () -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    var confirming by rememberSaveable { mutableStateOf(false) }
    var finishPressed by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(finishPressed, finishingLater) {
        if (finishPressed && !finishingLater) {
            open = false
            finishPressed = false
        }
    }

    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.onboarding_more), enabled = enabled)
        DropdownMenu(expanded = open, onDismissRequest = { if (!finishingLater) open = false }) {
            DropdownMenuItem(
                text = { MenuText(R.string.onboarding_finish_later, R.string.onboarding_finish_later_description) },
                enabled = enabled && !finishingLater,
                trailingIcon = { BusyContent(finishingLater) { Spacer(Modifier.size(ButtonDefaults.IconSize)) } },
                onClick = {
                    finishPressed = true
                    onFinishLater()
                },
            )
            if (onSkipAll != null) {
                DropdownMenuItem(
                    text = { MenuText(R.string.profile_questions_skip_all, R.string.profile_questions_skip_all_label) },
                    enabled = !answersPending,
                    onClick = {
                        open = false
                        onSkipAll()
                    },
                )
            }
            if (onNeverAsk != null) {
                DropdownMenuItem(
                    text = { MenuText(R.string.profile_questions_never_ask, R.string.profile_questions_never_ask_help) },
                    enabled = !answersPending,
                    onClick = {
                        open = false
                        onNeverAsk()
                    },
                )
            }
            DropdownMenuItem(
                text = { MenuText(R.string.onboarding_start_over, R.string.onboarding_start_over_description) },
                enabled = !answersPending,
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
private fun PathOnboarding.subject(locale: Locale): String =
    goal.details.text("subject")?.replaceFirstChar { it.titlecase(locale) } ?: goal.displayName

/**
 * What didn't go through, over the bar: answers that didn't reach the server (kept, with "Try again"), a refused answer
 * back on its question, or Start over.
 */
@Composable
private fun setupFailure(
    vm: GoalSetupViewModel,
    step: PathOnboardingStep?,
    onReport: () -> Unit,
): (@Composable () -> Unit)? {
    val queue = vm.flow.queue
    val refused = queue.refused?.takeIf { it.answer.step == step }
    return when {
        queue.failed -> {
            { SaveErrorText(queue.failures, onRetry = vm::retry, onReport = onReport) }
        }

        refused != null || (vm.saveFailed && step != PathOnboardingStep.PLAN) -> {
            val words = stringResource(R.string.onboarding_save_failed)
            ({ FailureLine(words) })
        }

        else -> {
            null
        }
    }
}

@Composable
private fun FailureLine(words: String) {
    Text(
        words,
        color = MaterialTheme.colorScheme.error,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}
