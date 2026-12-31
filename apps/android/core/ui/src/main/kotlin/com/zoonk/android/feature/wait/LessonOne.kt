package com.zoonk.android.feature.wait

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.isStopped
import com.zoonk.android.data.withRead
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.setup.PollStatus
import com.zoonk.android.feature.onboarding.setup.refreshed
import com.zoonk.android.feature.onboarding.setup.rememberPoll
import com.zoonk.android.feature.onboarding.setup.status
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.reached
import com.zoonk.api.models.OnboardingFirstLesson
import com.zoonk.api.models.PathOnboarding

/** Lesson 1 as a goal's wait offers it, [stop] once the run or the reads after it stopped, and the [limit] that holds it. */
class LessonOne(
    val lesson: GenerationFirstLesson?,
    val stop: WaitStop?,
    val limit: Limit.Reached?,
)

/**
 * Main's `useFirstLesson`: the goal's [view] names lesson 1, and [run] says only when that lesson is ready. A lesson the
 * run names that the read didn't is read again, once for each thing the run says about it, and once the run's updates
 * are over the goal is read until lesson 1 is ready. Reads that keep failing stop the wait as a lost connection, whose
 * Reconnect reads again without starting the run over; the run's own stop has [onRetry].
 */
@Composable
fun rememberLessonOne(
    onboarding: Resource<PathOnboarding>,
    view: PathOnboarding?,
    run: GenerationRun,
    onRetry: (() -> Unit)?,
): LessonOne {
    val saved = view?.firstLesson
    val playable = saved?.status == OnboardingFirstLesson.Status.READY || saved?.status == OnboardingFirstLesson.Status.DONE
    val unread = run.firstLesson?.takeIf { it.id != saved?.id?.toString() || (it.ready && !playable) }?.let { "${it.id}:${it.ready}" }
    var readFor by remember(view?.goal?.id, run.id) { mutableStateOf<String?>(null) }
    val pending = unread != null && unread != readFor
    val lesson = run.firstLesson.takeUnless { pending }.withRead(saved, view?.generationId, run.id)
    val over = run.ended || run.status == GenerationRun.Status.Ready || run.isStopped
    val writing = lesson == null || !(lesson.ready || lesson.done || lesson.stopped)
    val hold =
        view
            ?.guide
            ?.lesson
            ?.hold
            ?.limit
            ?.reached()
    val limit = hold.takeUnless { limitLifted(it) }
    val active = view != null && (pending || (over && writing && limit == null))
    val poll =
        rememberPoll(active, key = "${run.id ?: view?.generationId}:$unread", readsAtOnce = true) {
            val asked = unread
            onboarding.refreshed().also { if (it) readFor = asked }
        }
    val lost = WaitStop(GenerationFailure.Connection, poll::restart).takeIf { poll.status(active) == PollStatus.Failed }
    return LessonOne(lesson, lost ?: run.stop(onRetry), limit)
}

/** Lesson 1 of a goal set up elsewhere, as Learn and a tried lesson's ending wait on it: they follow its run themselves. */
@Composable
fun rememberFollowedLessonOne(
    store: OnboardingStore,
    goalId: String,
    view: PathOnboarding?,
    kind: GenerationKind,
): FollowedLessonOne {
    val vm = viewModel(key = "lesson-one:$goalId") { LessonOneRun(store, goalId, kind) }
    view?.let { LaunchedEffect(goalId) { vm.follow(it.generationId) } }
    val run by vm.follower.run.collectAsStateWithLifecycle()
    val onRetry = vm.follower::retry.takeIf { run.failure == GenerationFailure.Connection || vm.follower.canRestart }
    return FollowedLessonOne(run, rememberLessonOne(store.onboardings[goalId], view, run, onRetry))
}

class FollowedLessonOne(
    val run: GenerationRun,
    val lessonOne: LessonOne,
)

private class LessonOneRun(
    store: OnboardingStore,
    goalId: String,
    kind: GenerationKind,
) : ViewModel() {
    val follower =
        GenerationFollower(
            kind = kind,
            scope = viewModelScope,
            source = store.generations,
            readGenerationId = {
                store.generationRuns[goalId].run {
                    refresh()
                    (state.value as? LoadState.Loaded)?.value?.generationId
                }
            },
            restart = { (store.writeGoal(goalId) as? WriteOutcome.Done)?.value ?: error("Lesson 1 couldn't start again") },
        )

    private var followed = false

    fun follow(generationId: String?) {
        if (followed) return
        followed = true
        follower.follow(generationId)
    }
}
