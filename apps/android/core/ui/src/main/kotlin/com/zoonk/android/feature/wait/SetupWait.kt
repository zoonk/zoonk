package com.zoonk.android.feature.wait

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.progress
import com.zoonk.android.feature.session.heldLessonLine
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.rememberGenerationProgress
import com.zoonk.api.models.PathGoal
import kotlinx.coroutines.delay

/** Main's `SetupWait`: what a goal's setup waits on, lesson 1 first, since starting it is what the learner is here for. */
sealed interface SetupWait {
    enum class LessonPhase { Notice, Preparing, Writing }

    /** What holds lesson 1, so nothing here is worth waiting for. */
    data class Held(
        val limit: Limit.Reached,
        val lesson: GenerationFirstLesson?,
    ) : SetupWait

    data class Lesson(
        val phase: LessonPhase,
    ) : SetupWait

    data class LessonReady(
        val lesson: GenerationFirstLesson,
    ) : SetupWait

    data class Plan(
        val notice: Boolean,
    ) : SetupWait

    data object PlanReady : SetupWait

    data class Stopped(
        val failure: GenerationFailure,
        val retry: (() -> Unit)?,
    ) : SetupWait

    /** What a press guard and an arrival compare: the kind of wait, never its run's progress. */
    val key: String
        get() =
            when (this) {
                is Held -> "held"
                is Lesson -> "lesson"
                is LessonReady -> "lessonReady"
                is Plan -> "plan"
                PlanReady -> "planReady"
                is Stopped -> "stopped"
            }

    val readingNotice: Boolean get() = (this as? Lesson)?.phase == LessonPhase.Notice || (this as? Plan)?.notice == true
}

/** A run's stop as a wait shows it: failed or lost, with its way on. */
data class WaitStop(
    val failure: GenerationFailure,
    val retry: (() -> Unit)?,
)

fun GenerationRun.stop(retry: (() -> Unit)?): WaitStop? =
    if (status == GenerationRun.Status.Failed) WaitStop(failure ?: GenerationFailure.Generation, retry) else null

fun setupWait(
    firstLesson: GenerationFirstLesson?,
    planReady: Boolean,
    readingNotice: Boolean,
    stop: WaitStop?,
    planRevealed: Boolean = false,
    limit: Limit.Reached? = null,
): SetupWait {
    val planDone = planReady && !readingNotice
    val over = firstLesson == null || firstLesson.done || firstLesson.stopped
    return when {
        limit != null && !(planDone && planRevealed) -> SetupWait.Held(limit, firstLesson)
        planDone && (planRevealed || over) -> SetupWait.PlanReady
        firstLesson != null && firstLesson.ready && !firstLesson.done -> SetupWait.LessonReady(firstLesson)
        stop != null -> SetupWait.Stopped(stop.failure, stop.retry)
        firstLesson != null && (firstLesson.done || firstLesson.stopped) -> SetupWait.Plan(readingNotice)
        firstLesson != null -> SetupWait.Lesson(SetupWait.LessonPhase.Writing)
        else -> SetupWait.Lesson(if (readingNotice) SetupWait.LessonPhase.Notice else SetupWait.LessonPhase.Preparing)
    }
}

/** How long each kind's first lesson usually takes after its goal is made, or the guide's own estimate when that's longer. */
fun lessonOneSeconds(
    kind: PathGoal.Kind,
    preparationMinutes: Long? = null,
): Int {
    val usual = if (kind == PathGoal.Kind.EXAM) 240 else 120
    return maxOf(usual, (preparationMinutes ?: 0).toInt() * 60)
}

/** When the run began, on this device's clock; null until it reports its first step. */
fun GenerationRun.startedAt(): Long? =
    stepTimes.values
        .mapNotNull { it.started }
        .minOrNull()
        ?.plus(clockOffsetMillis ?: 0)

/** Main's `useAnimatedProgress` toward an estimate: time spent over time expected, never quite full. */
@Composable
fun rememberEstimateShare(
    seconds: Int,
    since: Long?,
): Float {
    val opened = rememberSaveable { System.currentTimeMillis() }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(TICK_MILLIS)
            now = System.currentTimeMillis()
        }
    }
    val spent = (now - (since ?: opened)).coerceAtLeast(0) / 1000f
    return (spent / seconds).coerceAtMost(ESTIMATE_CAP)
}

data class WaitNotice(
    val lastEdition: Boolean,
)

@Composable
fun noticeTitle(notice: WaitNotice): String =
    stringResource(if (notice.lastEdition) R.string.onboarding_reveal_reading_last_title else R.string.onboarding_reveal_reading_title)

fun GenerationKind.seconds(run: GenerationRun): Int = progress(run).phases.sumOf { it.phase.seconds }

/**
 * Main's `SetupStrip`: one line for what the setup waits on. Lesson 1 ready is a way in ([onStartLesson]), guarded as
 * the strip changes by itself; [arrives] lands its mark once.
 */
@Composable
fun SetupStrip(
    wait: SetupWait,
    goalKind: PathGoal.Kind,
    run: GenerationRun,
    modifier: Modifier = Modifier,
    arrives: Boolean = false,
    onStartLesson: ((String) -> Unit)? = null,
) {
    val guard = rememberPressGuard(wait.key, arrives = true)
    when {
        wait is SetupWait.Held -> {
            HeldStrip(wait.lesson?.title ?: stringResource(R.string.wait_lesson_one), heldLessonLine(wait.limit), modifier)
        }

        wait is SetupWait.Lesson -> {
            val seconds = lessonOneSeconds(goalKind)
            val since = run.startedAt()
            val share = rememberEstimateShare(seconds, since)
            val label =
                when (wait.phase) {
                    SetupWait.LessonPhase.Notice -> stringResource(R.string.onboarding_reveal_reading_title)
                    SetupWait.LessonPhase.Preparing -> stringResource(R.string.wait_getting_lesson_one_ready)
                    SetupWait.LessonPhase.Writing -> stringResource(R.string.wait_writing_lesson_one)
                }
            WaitStrip(
                label,
                rememberMinutesLeft(seconds, share, since),
                share,
                steps = { GenerationWait(GenerationKind.Curriculum, run, onRetry = null) },
                modifier = modifier,
            )
        }

        wait is SetupWait.LessonReady -> {
            ReadyStrip(
                wait.lesson.title ?: stringResource(R.string.wait_lesson_one),
                modifier.pressGuard(guard),
                facts = lessonOneFacts(wait.lesson.minutes),
                arrives = arrives,
                onClick = onStartLesson?.let { start -> guard.guarded { start(wait.lesson.id) } },
            )
        }

        wait is SetupWait.Plan -> {
            val share = rememberGenerationProgress(GenerationKind.Curriculum, run)
            WaitStrip(
                stringResource(R.string.onboarding_reveal_building_title),
                rememberMinutesLeft(GenerationKind.Curriculum.seconds(run), share, run.startedAt()),
                share,
                steps = { GenerationWait(GenerationKind.Curriculum, run, onRetry = null, share = share) },
                modifier = modifier,
            )
        }

        wait == SetupWait.PlanReady -> {
            ReadyStrip(stringResource(R.string.wait_plan_ready), modifier, arrives = arrives)
        }

        wait is SetupWait.Stopped -> {
            StoppedStrip(wait.failure, wait.retry, modifier)
        }
    }
}

private const val TICK_MILLIS = 1_000L
private const val ESTIMATE_CAP = 0.95f
