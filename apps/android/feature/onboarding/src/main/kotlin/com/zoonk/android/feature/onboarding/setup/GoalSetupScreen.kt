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
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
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
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.focustest.FocusTestFlow
import com.zoonk.android.feature.howitworks.storyFacts
import com.zoonk.android.feature.missions.celebrate
import com.zoonk.android.feature.onboarding.LocalOnboardingAnnounce
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.guide.GuideActions
import com.zoonk.android.feature.onboarding.guide.GuideChoice
import com.zoonk.android.feature.onboarding.guide.GuideOverview
import com.zoonk.android.feature.onboarding.guide.guideWhy
import com.zoonk.android.feature.onboarding.start.text
import com.zoonk.android.feature.placementtest.PlacementSetup
import com.zoonk.android.feature.placementtest.PlacementSetupEnd
import com.zoonk.android.feature.placementtest.TestSegments
import com.zoonk.android.feature.placementtest.TestTitle
import com.zoonk.android.feature.placementtest.TestWaysOut
import com.zoonk.android.feature.placementtest.closeTest
import com.zoonk.android.feature.placementtest.rememberWaysOut
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.feature.wait.LessonOne
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.feature.wait.rememberGoalTries
import com.zoonk.android.feature.wait.rememberLessonOne
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.BusyContent
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.ProvideContentFoot
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.readingBeside
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.api.models.BuddyInput
import com.zoonk.api.models.OnboardingGuideStepsInner
import com.zoonk.api.models.OnboardingPlacement
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathOnboarding
import com.zoonk.api.models.PathOnboardingAnswerInput.PathOnboardingAnswerInputPlacementValue
import com.zoonk.api.models.PathOnboardingAnswerInputPlacement
import com.zoonk.api.models.PathOnboardingStep
import kotlinx.datetime.toJavaLocalDate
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
            navigator,
            tries = rememberGoalTries(app, route.goalId),
            prepareLearn = { app.home.learn.refresh() },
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
    navigator: AppNavigator,
    tries: TryLessons? = null,
    prepareLearn: suspend () -> Unit = {},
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
    ActOn(vm.missionsDone, navigator::celebrate)
    ActOn(vm.lessonFirst) { first -> first.lessonId?.let { navigator.open(AppRoute.Lesson(it, goalId = vm.goalId)) } }
    ActOn(vm.startedOver) {
        navigator.closeSection()
        navigator.open(AppRoute.StartGoal())
    }
    val state by store.onboarding(vm.goalId, vm.tailor).collectShown()
    val run by vm.follower.run.collectAsStateWithLifecycle()
    val view = (state as? LoadState.Loaded)?.value
    val onRetryRun = vm.follower::retry.takeIf { run.failure == GenerationFailure.Connection || vm.follower.canRestart }
    val lessonOne = rememberLessonOne(store.onboarding(vm.goalId, vm.tailor), view, run, onRetryRun)
    val step = vm.flow.current
    val inQuestions = step != null && step != PathOnboardingStep.PLAN
    val frame = view?.let { setupFrame(it, step, vm, route.personalize) } ?: SetupFrame.Required
    // A test's offer is one of the questions; only the test itself, once open, takes the bar.
    val testing = if (step == PathOnboardingStep.PLACEMENT) vm.placementProgress else null
    val questionBack = inQuestions && vm.flow.history.isNotEmpty()
    val fromCard = navigator.previousRoute is AppRoute.StartGoal
    val pastCard = fromCard && (step == PathOnboardingStep.PLAN || vm.goalId != route.goalId)

    // Lesson 1 started elsewhere leaves only the plan: the setup opens on what the server says now, never a kept read.
    val fresh by store.onboarding(vm.goalId, vm.tailor).freshState.collectAsStateWithLifecycle()
    val begins = vm.flow.current != null || fresh is LoadState.Loaded || fresh is LoadState.Failed
    view?.takeIf { begins }?.let { LaunchedEffect(it.goal.id) { vm.begin(it) } }
    view?.let { LaunchedEffect(it.steps, it.required) { vm.read(it) } }
    // A plan is revealed once: opened with nothing left to ask, its goal lives on Learn, unless lesson 1's "See plan" led
    // here to its reveal. Decided on the read the screen opened with, so Start on this reveal still opens its lesson.
    var openedRevealed by rememberSaveable(vm.goalId) { mutableStateOf<Boolean?>(null) }
    view?.takeIf { fresh is LoadState.Loaded }?.let { opened ->
        SideEffect {
            if (openedRevealed == null) {
                val onPlan = (opened.steps.firstOrNull() ?: PathOnboardingStep.PLAN) == PathOnboardingStep.PLAN
                openedRevealed = opened.planRevealed && onPlan && !vm.tailor && !route.reveal
            }
        }
    }
    if (openedRevealed == true) {
        LaunchedEffect(Unit) {
            navigator.closeSection()
            navigator.showRoot(AppTab.Learn)
        }
    }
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
            navigator.showRoot(AppTab.Learn)
        }
    }
    val waysOut = rememberWaysOut()
    val saveBlocked = vm.flow.queue.failed || vm.flow.queue.refusedAnswer != null
    LaunchedEffect(saveBlocked) { if (saveBlocked) waysOut.value = false }
    val back: () -> Unit = {
        when {
            vm.answerPending -> Unit
            testing != null -> closeTest(testing, waysOut, leaveTest)
            questionBack -> vm.back()
            else -> vm.requestExit(SetupExit.Back)
        }
    }
    val handlesBack =
        questionBack || testing != null || vm.answerPending || pastCard ||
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
        // The waits and the plan are where the questions led: leaving, not going back.
        closes = testing != null || step == PathOnboardingStep.PLAN || (!questionBack && (pastCard || (inQuestions && !fromCard))),
        middle = {
            when {
                testing != null -> {
                    ProvideTextStyle(MaterialTheme.typography.titleSmall) { TestTitle(testing) }
                }

                // Only behind Personalize, whose card counted the questions: not on coming back to them later, on the
                // overview, which asks nothing yet, or on a required question, which has nothing to skip.
                view != null && (vm.tailor || route.personalize || vm.overviewPassed) &&
                    (frame == SetupFrame.Optional || frame == SetupFrame.AboutYou) -> {
                    vm.progress(view)?.let { StepDots(it.total, it.answered) }
                }
            }
        },
        actions = {
            // A question with no way past it has Back only. The exam's job is required too, but a learner can leave to look it up.
            val offersMore =
                when (frame) {
                    SetupFrame.Required -> step == PathOnboardingStep.TARGET
                    SetupFrame.Overview -> false
                    else -> true
                }
            if (view != null && step != null && testing == null && offersMore) {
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
        val stepGuard = rememberPressGuard(step?.let { it to frame }, afterOwnPress = true)
        var announced by remember { mutableStateOf("") }
        val announce = remember { { text: String -> announced = text } }

        ProvideContentFoot(padding) {
            BoxWithConstraints(Modifier.padding(padding).consumeWindowInsets(padding).onPageSpan { span = it }) {
                val fold = spreadFold(maxWidth, span)
                val bookFold = pageFold(maxWidth, span)
                val testSplits = testing?.asking?.let { readingBeside(it.hasPassage, it.fillsPage) } == true
                CompositionLocalProvider(
                    LocalWaitBeside provides (fold != null || supportingPaneBeside(maxWidth)),
                    LocalSetupLayout provides
                        SetupLayout(
                            fold = fold,
                            previousAnswer = if (questionBack && !vm.answerPending) ({ vm.back() }) else null,
                            supportingPane = fold == null && !testSplits && (testing == null || bookFold == null),
                            foldAside = testing?.asking == null,
                            aside = { view?.let { PlanSoFar(it.goal, it.instrument) } },
                            failure = setupFailure(vm, step, navigator, onReportAnswers),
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
                                        navigator,
                                        RevealDoors(prepareLearn, stops),
                                        announce,
                                        run,
                                        lessonOne,
                                        tries,
                                        frame,
                                        onReportPlacement,
                                        onReportLevelTest,
                                    )
                                }
                            }

                            is LoadState.Failed -> {
                                SetupContent {
                                    if (shown.error == ApiError.NotFound) {
                                        NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Learn) })
                                    } else {
                                        LoadFailedMessage(onRetry = { vm.reload() })
                                    }
                                }
                            }

                            LoadState.Idle, LoadState.Loading -> {
                                PageLoading()
                            }

                            LoadState.Empty -> {
                                SetupContent { NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Learn) }) }
                            }
                        }
                    }
                }
                ActivityAnnouncement(announced)
            }
        }
    }
    TestWaysOut(testing?.asking?.stop, waysOut, busy = vm.leaving == SetupExit.CloseTest, leave = leaveTest)
}

@Composable
private fun ColumnScope.SetupStep(
    step: PathOnboardingStep,
    view: PathOnboarding,
    vm: GoalSetupViewModel,
    store: OnboardingStore,
    plans: PlanStore,
    navigator: AppNavigator,
    doors: RevealDoors,
    announce: (String) -> Unit,
    run: GenerationRun,
    lessonOne: LessonOne,
    tries: TryLessons?,
    frame: SetupFrame,
    onReportPlacement: () -> Unit,
    onReportLevelTest: () -> Unit,
) {
    // One name for a goal, as the overview, the switcher, Learn and Plan show it.
    val subject = view.goal.displayName
    val pending = vm.answerPending
    val onRetryRun = vm.follower::retry.takeIf { run.failure == GenerationFailure.Connection || vm.follower.canRestart }
    val onboardingId = view.goal.details.text("onboardingId")
    if (step != PathOnboardingStep.PLAN && step != PathOnboardingStep.PLACEMENT) {
        TrackOnboardingQuestion(view.goal.id.toString(), step.value, onboardingId)
    }
    val goalId = view.goal.id.toString()
    val firstLesson = lessonOne.lesson
    val startLesson = { lessonId: String -> navigator.open(AppRoute.Lesson(lessonId, goalId = goalId)) }
    // Placement follows the run itself, and the strip says the plan stopped over a question.
    val planStart =
        PlanStart(run, onRetryRun).takeIf {
            !view.planReadiness.ready && step != PathOnboardingStep.PLACEMENT &&
                step != PathOnboardingStep.PLAN
        }

    CompositionLocalProvider(
        LocalPlanStart provides planStart,
        LocalSetupWait provides
            SetupWaitContext(
                goalId,
                view.goal.kind,
                firstLesson,
                startLesson,
                tries,
                lessonOne.stop,
                lessonOne.limit,
                view.guide,
                view.storyFacts(firstLesson?.title),
            ),
        LocalOnboardingAnnounce provides announce,
        // The exam's job is required, yet a learner may not know it, so its question keeps its second answer.
        LocalRequired provides
            (frame == SetupFrame.Required && step != PathOnboardingStep.TARGET && vm.isRequired(step, view)),
    ) {
        val questions = rememberSaveableStateHolder()
        when {
            // A screen that reads the server opens once the answers before it are saved: about a second.
            vm.flow.waitsForAnswers -> {
                StepLoading(onRetry = vm::retry.takeIf { vm.flow.queue.failed })
            }

            frame == SetupFrame.Overview -> {
                SetupContent {
                    val buddy = LocalOwnBuddy.current
                    val name = buddyName(BuddyKind.of(buddy?.kind?.value ?: BuddyKind.Zu.key), buddy?.name)
                    GuideOverview(subject, view.guide, guideWhy(view.guide, view.goal.kind.value, name), view.instrument)
                    GuideActions(
                        view.guide,
                        busy = GuideChoice.LessonFirst.takeIf { vm.puttingOff },
                        enabled = !pending,
                    ) { choice ->
                        when (choice) {
                            GuideChoice.Personalize -> vm.passOverview()
                            GuideChoice.LessonFirst -> vm.putQuestionsOff(firstLesson?.takeIf { it.ready && !it.done }?.id)
                        }
                    }
                }
            }

            frame == SetupFrame.AboutYou -> {
                AboutYouIntro(view.guide.aboutYouQuestions.toInt(), pending, onLater = { vm.skipProfiles(false) }, onNow = vm::passAboutYou)
            }

            else -> {
                questions.SaveableStateProvider(step) {
                    // A question left for another starts afresh when it comes back.
                    DisposableEffect(step) { onDispose { questions.removeState(step) } }
                    QuestionStep(
                        step,
                        view,
                        vm,
                        store,
                        plans,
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
}

/** How the setup frames its step: a required question, the overview, About you's intro, or an optional screen. */
internal enum class SetupFrame { Required, Overview, AboutYou, Optional }

/**
 * Required questions come first, with Back only. The visit that answers them shows the overview next, unless the learner
 * pressed Personalize on it before the goal was made ([personalize]) or asked for every question (`tailor`); coming back
 * later opens on the questions. The About-you questions open behind their intro.
 */
private fun setupFrame(
    view: PathOnboarding,
    step: PathOnboardingStep?,
    vm: GoalSetupViewModel,
    personalize: Boolean,
): SetupFrame {
    val personalizing =
        view.guide.steps.any { it.key == OnboardingGuideStepsInner.Key.PERSONALIZE && it.state == OnboardingGuideStepsInner.State.CURRENT }
    return when {
        step == null || step == PathOnboardingStep.BUDDY || vm.isRequired(step, view) -> SetupFrame.Required
        step == PathOnboardingStep.PLAN -> SetupFrame.Optional
        personalizing && vm.overviewOwed && !view.guide.questionsLater && !vm.tailor && !personalize -> SetupFrame.Overview
        step.profileQuestion != null && !vm.aboutYouPassed && view.guide.aboutYouQuestions > 0 -> SetupFrame.AboutYou
        else -> SetupFrame.Optional
    }
}

@Composable
private fun ColumnScope.QuestionStep(
    step: PathOnboardingStep,
    view: PathOnboarding,
    vm: GoalSetupViewModel,
    store: OnboardingStore,
    plans: PlanStore,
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
                view.contentCountry,
                view.goal.kind == PathGoal.Kind.EXAM,
                view.goal.language,
                pending,
                vm::answer,
                given = given,
            )
        }

        PathOnboardingStep.REASON -> {
            val words = rememberUnsentWords(vm.goalId, step.value, count = 2, openingReason(given, details))
            ReasonStep(
                view.languageAim,
                certificateExample(view.goal.targetLanguage, view.goal.targetRegion),
                pending,
                words,
            ) { vm.answer(it, words = words.values) }
        }

        PathOnboardingStep.TARGET -> {
            if (view.examJobs.isEmpty()) {
                val words = rememberUnsentWords(vm.goalId, step.value, count = 1, openingTarget(given, details))
                TextStep(
                    when (details.text("examTarget")) {
                        "position" -> TextQuestion.Position
                        "score" -> TextQuestion.Score
                        else -> TextQuestion.Admission
                    },
                    pending,
                    words,
                ) { vm.answer(it, words = words.values) }
            } else {
                val words = rememberUnsentWords(vm.goalId, step.value, count = 2, openingJob(given, details, view.examJobs))
                JobStep(view.examJobs, pending, words) { vm.answer(it, words = words.values) }
            }
        }

        PathOnboardingStep.TARGET_DATE -> {
            DateStep(
                view.bookedExam,
                view.examDays,
                openingDate(given, view.goal)?.toJavaLocalDate(),
                view.dateProblem,
                view.goal.timezone,
                pending,
                vm::answer,
            )
        }

        PathOnboardingStep.EXAM_CHOICE -> {
            ExamChoiceStep(view.examChoices, pending, vm::answer)
        }

        PathOnboardingStep.LEVEL -> {
            if (view.examSubjects.size > 1) {
                SubjectsLevelStep(view.examSubjects, openingKnownSubjects(given, details), pending, vm::answer)
            } else {
                LevelStep(
                    openingLevel(given, view.goal),
                    view.quickTestMinutes.toInt(),
                    pending,
                    vm::answer,
                    view.instrument,
                    isLanguage = view.goal.kind == PathGoal.Kind.LANGUAGE,
                )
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
                run,
                onRetryRun,
                plans,
                store,
                navigator,
                doors,
                subject = subject,
                planRevealed = view.planRevealed,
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

/**
 * What didn't go through, over the bar: answers that didn't reach the server (kept, with "Try again"), a refused answer
 * back on its question, or Start over.
 */
@Composable
private fun setupFailure(
    vm: GoalSetupViewModel,
    step: PathOnboardingStep?,
    navigator: AppNavigator,
    onReport: () -> Unit,
): (@Composable () -> Unit)? {
    val queue = vm.flow.queue
    val refused = queue.refusedAnswer?.takeIf { it.step == step }
    val limit = queue.refusedLimit?.takeIf { refused != null }
    return when {
        queue.failed -> {
            { SaveErrorText(queue.failures, onRetry = vm::retry, onReport = onReport) }
        }

        limit != null -> {
            {
                LimitNotice(
                    limit,
                    LimitSubject.Help,
                    onCreateAccount = { navigator.open(AppRoute.Login) },
                    onSubscribe = { navigator.open(AppRoute.Subscription) },
                )
            }
        }

        refused != null || (vm.saveFailed && step != PathOnboardingStep.PLAN) -> {
            ({ BarError(stringResource(R.string.onboarding_save_failed)) })
        }

        else -> {
            null
        }
    }
}
