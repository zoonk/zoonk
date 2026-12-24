package com.zoonk.android.feature.focustest

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.TestContext
import com.zoonk.android.data.TrackOnboardingQuestion
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.setup.PlacementQuestion
import com.zoonk.android.feature.onboarding.setup.PlacementUnavailable
import com.zoonk.android.feature.onboarding.setup.PlacementWaiting
import com.zoonk.android.feature.onboarding.setup.SetupContent
import com.zoonk.android.feature.onboarding.setup.StepLoading
import com.zoonk.android.feature.onboarding.setup.rememberPoll
import com.zoonk.android.feature.onboarding.setup.withPoll
import com.zoonk.android.feature.placementtest.Sitting
import com.zoonk.android.feature.placementtest.TestStop
import com.zoonk.android.feature.placementtest.TrackFirstQuestion
import com.zoonk.android.feature.placementtest.asking
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.questions.fillsPage
import com.zoonk.android.feature.questions.hasPassage
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.api.models.FocusTestSitting
import kotlinx.coroutines.launch

/** The test opened on a plan the learner already has: its focus sheet once the goal is set up, and whether Today's "Start the test" opened it. */
internal class OnPlan(
    val onChangeFocus: (() -> Unit)?,
    val startOnOpen: Boolean,
)

/**
 * An exam goal's Focus test, the same in onboarding's placement step and opened from the plan.
 * Leaving it saves [handBack] (onboarding's step), then [onLeft] goes on (a plan goes back to it).
 * [plan] is set when the plan is already the learner's. [asked]: the learner asked for the test on
 * the level question, so it starts without its offer. [firstLesson]: onboarding's first lesson by its name, where it's
 * known.
 */
@Composable
internal fun ColumnScope.FocusTestFlow(
    goalId: String,
    subject: String,
    store: OnboardingStore,
    plans: PlanStore,
    run: GenerationRun,
    onRetryRun: (() -> Unit)?,
    onSitting: (Sitting?) -> Unit,
    handBack: LeaveTest = { WriteOutcome.Done(Unit) },
    plan: OnPlan? = null,
    asked: Boolean = false,
    firstLesson: String? = null,
    onReportSaveFailure: () -> Unit = {},
    onLeft: () -> Unit = {},
) {
    val vm =
        viewModel(key = "focus-test:$goalId") {
            FocusTestViewModel(goalId, store, plans, createSavedStateHandle(), askedFor = plan?.startOnOpen == true || asked, handBack)
        }
    VisitOf(vm.visit)
    ActOn(vm.left) { onLeft() }
    val resource = store.placements[goalId]
    val placement by resource.collectShown()
    val phase = vm.phase(placement)
    val sittingShown = placement.value?.focusTest?.sitting
    val scope = rememberCoroutineScope()
    val waiting = phase is FocusTestPhase.Waiting
    val poll = rememberPoll(active = waiting && !run.isStopped) { vm.check() }
    // Questions that arrive while the learner waits here wait for their Start; ones ready as it opened open at once.
    var waited by rememberSaveable { mutableStateOf<Boolean?>(null) }
    var started by rememberSaveable { mutableStateOf(false) }
    if (waiting && waited != true) SideEffect { waited = true }
    val arrived =
        waited == true && !started && !waiting &&
            phase != FocusTestPhase.Loading && phase != FocusTestPhase.LoadFailed && phase != FocusTestPhase.StartFailed &&
            phase != FocusTestPhase.Unavailable
    val shown = if (arrived) FocusTestPhase.Waiting(answered = false) else phase
    val onboarding = plan == null
    val question = shown as? FocusTestPhase.Question
    val test =
        TestContext(
            goalId = goalId,
            test = TestContext.Kind.Focus,
            surface = if (onboarding) TestContext.Surface.Onboarding else TestContext.Surface.Plan,
            questions = question?.sitting?.questions ?: (shown as? FocusTestPhase.Offer)?.test?.offer?.questions,
            attemptId = question?.sitting?.id,
        )
    val title = question?.let { it.sitting.subject?.name ?: subject }
    val stopHint = stringResource(R.string.focustest_many_unknown)
    val open =
        shown != FocusTestPhase.Loading && shown != FocusTestPhase.Starting && shown != FocusTestPhase.LoadFailed &&
            shown !is FocusTestPhase.Offer
    val held = question?.let(vm::held)
    LaunchedEffect(question?.sitting?.id, question?.item?.itemId) { question?.let { vm.restore(it) } }
    LaunchedEffect(question?.sitting, question?.item?.itemId, title, open, vm.busy, held) {
        onSitting(
            when {
                question != null && title != null -> {
                    val sitting = question.sitting
                    asking(
                        test,
                        title,
                        sitting.answered,
                        sitting.questions,
                        hasPassage = question.item.hasPassage,
                        fillsPage = question.item.fillsPage,
                        stop =
                            TestStop(
                                stopHint.takeIf { sitting.hint == FocusTestSitting.Hint.MANY_UNKNOWN },
                                enabled = !vm.busy && held == null,
                                onStop = { vm.stop(question) },
                            ).takeIf { sitting.answered > 0 },
                    )
                }

                open -> {
                    Sitting()
                }

                else -> {
                    null
                }
            },
        )
    }
    DisposableEffect(Unit) { onDispose { onSitting(null) } }
    val tracker = LocalEventTracker.current
    if (shown == FocusTestPhase.Starting) LaunchedEffect(vm.busy) { vm.startAsked() }

    when {
        shown == FocusTestPhase.Loading || shown == FocusTestPhase.Starting -> {
            StepLoading(starting = shown == FocusTestPhase.Starting)
        }

        shown == FocusTestPhase.LoadFailed -> {
            SetupContent { LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }) }
        }

        shown is FocusTestPhase.Waiting -> {
            PlacementWaiting(
                run = run.withPoll(poll.stopped),
                onRetry = if (poll.stopped) poll::restart else onRetryRun,
                ready = arrived,
                onStart = { started = true },
                pending = vm.busy,
                failed = vm.failed,
                onSkip = { vm.leave(closes = shown.answered || onboarding, sitting = sittingShown) },
                onboarding = onboarding,
                skipLabel = stringResource(R.string.focustest_see_my_result).takeIf { shown.answered },
            )
        }

        shown == FocusTestPhase.StartFailed -> {
            PlacementWaiting(
                startFailed = true,
                run = GenerationRun(GenerationRun.Status.Failed, GenerationFailure.Generation),
                onRetry = vm::start,
                ready = false,
                onStart = {},
                pending = vm.busy,
                failed = vm.failedOn(Pressed.Other),
                onSkip = { vm.leave(closes = onboarding, sitting = sittingShown) },
                onboarding = onboarding,
            )
        }

        shown == FocusTestPhase.Unavailable -> {
            PlacementUnavailable(
                pending = vm.pressed != null,
                failed = vm.failed,
                onContinue = { vm.leave(closes = onboarding, sitting = sittingShown) },
            )
        }

        shown is FocusTestPhase.Offer -> {
            if (onboarding) TrackOnboardingQuestion(goalId, "placement")
            FocusTestOffer(
                test = shown.test,
                minutes = shown.minutes,
                onPlan = !onboarding,
                firstLesson = firstLesson,
                pressed = vm.pressed,
                failed = vm.failed,
                onStart = vm::start,
                onSkip = {
                    if (!onboarding) tracker.track(AnalyticsEvent.TestSkipped(test))
                    vm.leave(closes = onboarding, sitting = sittingShown)
                },
                analytics = test,
            )
        }

        shown is FocusTestPhase.Question -> {
            TrackFirstQuestion(vm.sitting, test, shown.sitting.answered + 1, shown.sitting.id)
            TestQuestion(shown, vm, onReportSaveFailure)
        }

        shown is FocusTestPhase.Ended -> {
            FocusTestEnded(pending = vm.pressed == Pressed.Main, failed = vm.failed, onFinish = { vm.finish(shown.sitting) })
        }

        shown is FocusTestPhase.Checkpoint -> {
            FocusTestCheckpoint(
                test = shown.test,
                plan =
                    plan?.let {
                        PlanControls(
                            vm.proposalAnswer,
                            vm.repricedProposal,
                            vm.deciding,
                            vm.decisionFailed,
                            vm::decide,
                            it.onChangeFocus,
                        )
                    },
                canContinue = shown.test.offer != null,
                pressed = vm.pressed,
                failed = vm.failed,
                onDone = vm::done,
                onContinueTest = vm::continueTest,
            )
        }
    }
}

@Composable
private fun ColumnScope.TestQuestion(
    question: FocusTestPhase.Question,
    vm: FocusTestViewModel,
    onReportSaveFailure: () -> Unit,
) {
    SetupContent {
        key(question.sitting.id, question.item.itemId) {
            PlacementQuestion(
                item = question.item,
                labels = question.labels,
                pending = vm.answering,
                saveFailures = if (vm.held(question) != null) vm.saveFailures else 0,
                heldAnswer = vm.held(question)?.answer,
                onRetry = vm.held(question)?.let { { vm.retry(question) } },
                onReportSaveFailure = onReportSaveFailure,
                onAnswer = { answer, durationMs -> vm.answer(question, answer, durationMs) },
            )
        }
    }
}
