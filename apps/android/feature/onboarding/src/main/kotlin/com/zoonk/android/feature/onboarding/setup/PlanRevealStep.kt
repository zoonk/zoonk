package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.WaitNotice
import com.zoonk.android.feature.wait.WaitStop
import com.zoonk.android.feature.wait.setupWait
import com.zoonk.android.feature.wait.stop
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.Plan
import kotlin.time.Duration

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
    planRevealed: Boolean = false,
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
    // The exam's documents can bring a question that comes before the plan.
    val waits = plan != null && polls
    var waited by remember { mutableStateOf(false) }
    LaunchedEffect(waits) {
        if (waited && !waits) store.onboarding(goal.id.toString(), tailor).refresh()
        waited = waits
    }
    val followed = run.withPoll(poll.stopped)
    val planStop =
        if (plan?.ready == true) {
            run.stoppedBy(pollFailed = poll.stopped)?.let { WaitStop(it, if (poll.stopped) poll::restart else onRetryRun) }
        } else {
            followed.stop(if (poll.stopped) poll::restart else onRetryRun)
        }
    val context = LocalSetupWait.current
    val wait =
        setupWait(
            context.firstLesson,
            plan?.ready == true,
            readingNotice,
            planStop ?: context.lessonStop,
            planRevealed,
            context.lessonLimit,
        )
    val story = rememberPlanStory(goal, context.story)
    var showsPlan by rememberSaveable { mutableStateOf<Boolean?>(null) }
    val show = showsPlan ?: (wait == SetupWait.PlanReady)
    if (showsPlan == null && plan != null) SideEffect { showsPlan = show }
    when {
        plan == null && polls && !poll.stopped -> {
            StepLoading()
        }

        plan != null && show -> {
            val shown = rememberRevealShown(plan, goal, plans, doors.stops, reveal, onTailor, story)
            key(shown.tellsStory) {
                SetupContent(aside = { RevealPathPane(shown) }) {
                    RevealContent(shown, pathInline = !LocalWaitBeside.current, goalName = goal.displayName)
                    PageActions(note = shown.barNote()) { RevealBar(shown) }
                }
            }
        }

        else -> {
            PlanWait(
                wait,
                followed,
                plan?.let { WaitNotice(it.examDate?.earlierNotice == true) },
                subject,
                story.story,
                onSeePlan = {
                    showsPlan = true
                    reveal.see(goal.id.toString())
                },
                navigate = navigator::open,
            )
        }
    }
}
