package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.wait.WaitNotice
import com.zoonk.android.feature.wait.WaitStop
import com.zoonk.android.feature.wait.setupWait
import com.zoonk.android.feature.wait.stop
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.Plan
import kotlin.time.Duration

/**
 * The plan once it's ready, and the wait until then. A plan that was ready as this opened shows at once; one that gets
 * ready here waits for the learner's press. Reading the plan starts no work; opening a step is a learner tap.
 */
@Composable
internal fun ColumnScope.PlanRevealStep(
    goal: PathGoal,
    run: GenerationRun,
    onRetryRun: (() -> Unit)?,
    plans: PlanStore,
    store: OnboardingStore,
    navigator: AppNavigator,
    doors: RevealDoors,
    subject: String = goal.displayName,
    tailor: Boolean = false,
    onTailor: (() -> Unit)? = null,
) {
    val reveal = rememberReveal(store, doors, navigator)
    val resource = plans.plan[goal.id]
    val state by resource.collectShown()
    val plan = state.value?.plan
    val readingNotice = plan?.notice == Plan.Notice.READING
    val polls = (plan?.ready != true && !run.isStopped) || readingNotice
    val poll = rememberPoll(active = polls, timeout = Duration.INFINITE) { resource.refreshed() }
    LaunchedEffect(run.planMade) { if (run.planMade && polls) poll.restart() }
    var showsPlan by rememberSaveable { mutableStateOf<Boolean?>(null) }
    if (showsPlan == null && plan != null) SideEffect { showsPlan = plan.ready && !readingNotice }
    when {
        plan == null && polls && !poll.stopped -> {
            StepLoading()
        }

        plan != null && (showsPlan ?: (plan.ready && !readingNotice)) -> {
            val shown = rememberRevealShown(plan, goal, plans, doors.stops, reveal, navigator, onTailor)
            SetupContent(aside = { RevealPathPane(shown) }) {
                RevealContent(shown, pathInline = !LocalWaitBeside.current, goalName = goal.displayName)
                PageActions(note = shown.barNote()) { RevealBar(shown) }
            }
        }

        else -> {
            val followed = run.withPoll(poll.stopped)
            val planStop =
                if (plan?.ready == true) {
                    run.stoppedBy(pollFailed = poll.stopped)?.let { WaitStop(it, if (poll.stopped) poll::restart else onRetryRun) }
                } else {
                    followed.stop(if (poll.stopped) poll::restart else onRetryRun)
                }
            val context = LocalSetupWait.current
            val wait = setupWait(context.firstLesson, plan?.ready == true, readingNotice, planStop ?: context.lessonStop, tailor)
            PlanWait(
                wait,
                followed,
                plan?.let { WaitNotice(it.examDocument, it.examDate?.earlierNotice == true) },
                subject,
                onSeePlan = {
                    showsPlan = true
                    reveal.see(goal.id.toString())
                },
                onRetry = if (poll.stopped) poll::restart else onRetryRun,
            )
        }
    }
}
