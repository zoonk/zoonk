package com.zoonk.android.feature.wait

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.READING_RUN
import com.zoonk.android.data.progress
import com.zoonk.android.feature.onboarding.setup.StepHeading
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.rememberGenerationProgress
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.PathGoal
import kotlinx.coroutines.delay

/** Main's `SetupWait`: what a goal's setup waits on, lesson 1 first, since starting it is what the learner is here for. */
sealed interface SetupWait {
    enum class LessonPhase { Notice, Preparing, Writing }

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

/**
 * Main's `getSetupWait`. Lesson 1 comes first: it's written before the rest of the plan. One who asked to [tailor] the
 * plan is here for the plan. A [stop] shows wherever lesson 1 is still awaited, a done plan or not, so its Reconnect is
 * never out of reach.
 */
fun setupWait(
    firstLesson: GenerationFirstLesson?,
    planReady: Boolean,
    readingNotice: Boolean,
    stop: WaitStop?,
    tailor: Boolean,
): SetupWait {
    val planDone = planReady && !readingNotice
    val over = firstLesson == null || firstLesson.done || firstLesson.stopped
    return when {
        planDone && (tailor || over) -> SetupWait.PlanReady
        firstLesson != null && firstLesson.ready && !firstLesson.done -> SetupWait.LessonReady(firstLesson)
        stop != null -> SetupWait.Stopped(stop.failure, stop.retry)
        firstLesson != null && (firstLesson.done || firstLesson.stopped) -> SetupWait.Plan(readingNotice)
        firstLesson != null -> SetupWait.Lesson(SetupWait.LessonPhase.Writing)
        else -> SetupWait.Lesson(if (readingNotice) SetupWait.LessonPhase.Notice else SetupWait.LessonPhase.Preparing)
    }
}

/** How long each kind's first lesson takes after its goal is made: the measured medians. */
fun lessonOneSeconds(kind: PathGoal.Kind): Int =
    when (kind) {
        PathGoal.Kind.EXAM -> 240
        PathGoal.Kind.LANGUAGE -> 60
        else -> 120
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
    val document: ExamDocument,
    val lastEdition: Boolean,
)

@Composable
private fun noticeTitle(notice: WaitNotice?): String =
    stringResource(
        if (notice?.lastEdition == true) R.string.onboarding_reveal_reading_last_title else R.string.onboarding_reveal_reading_title,
    )

private val WaitNotice?.kind: GenerationKind
    get() = if (this?.document == ExamDocument.GUIDE) GenerationKind.GuideReading else GenerationKind.NoticeReading

private fun GenerationKind.seconds(run: GenerationRun): Int = progress(run).phases.sumOf { it.phase.seconds }

/** The documents' own reading, after the plan they're fitted into: what the notice's wait times itself by. */
private val GenerationKind.readingSeconds: Int get() = phases.last().seconds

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
    notice: WaitNotice? = null,
    onStartLesson: ((String) -> Unit)? = null,
    children: @Composable ColumnScope.() -> Unit = {},
) {
    val guard = rememberPressGuard(wait.key, arrives = true)
    when {
        notice != null && wait.readingNotice -> {
            val kind = notice.kind
            val share = rememberGenerationProgress(kind, READING_RUN)
            WaitStrip(
                noticeTitle(notice),
                rememberMinutesLeft(kind.seconds(READING_RUN), share, since = null, runsFor = kind.readingSeconds),
                share,
                steps = { GenerationWait(kind, READING_RUN, onRetry = null, share = share) },
                modifier = modifier,
                children = children,
            )
        }

        wait is SetupWait.Lesson -> {
            val seconds = lessonOneSeconds(goalKind)
            val since = run.startedAt()
            val share = rememberEstimateShare(seconds, since)
            val label =
                when (wait.phase) {
                    SetupWait.LessonPhase.Notice -> noticeTitle(notice)
                    SetupWait.LessonPhase.Preparing -> stringResource(R.string.wait_getting_lesson_one_ready)
                    SetupWait.LessonPhase.Writing -> stringResource(R.string.wait_writing_lesson_one)
                }
            WaitStrip(
                label,
                rememberMinutesLeft(seconds, share, since),
                share,
                steps = { GenerationWait(GenerationKind.Curriculum, run, onRetry = null) },
                modifier = modifier,
                children = children,
            )
        }

        wait is SetupWait.LessonReady -> {
            ReadyStrip(
                wait.lesson.title ?: stringResource(R.string.wait_lesson_one),
                modifier.pressGuard(guard),
                facts = lessonOneFacts(wait.lesson.minutes),
                arrives = arrives,
                onClick = onStartLesson?.let { start -> guard.guarded { start(wait.lesson.id) } },
                children = children,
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
                children = children,
            )
        }

        wait == SetupWait.PlanReady -> {
            ReadyStrip(stringResource(R.string.wait_plan_ready), modifier, arrives = arrives, children = children)
        }

        wait is SetupWait.Stopped -> {
            StoppedStrip(wait.failure, wait.retry, modifier, children)
        }
    }
}

/**
 * Main's `WaitLessons`: the strip over "Try a lesson" and its rows. Where no lesson can be played meanwhile, the column
 * holds the wait's [own] progress instead. [subject] is what the learner waits for, where no other title says it.
 */
@Composable
fun ColumnScope.WaitLessons(
    strip: @Composable () -> Unit,
    subject: String?,
    lessons: TryLessons?,
    own: @Composable ColumnScope.() -> Unit,
) {
    if (lessons == null || lessons.lessons.isEmpty()) {
        own()
        return
    }
    strip()
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StepHeading(stringResource(R.string.wait_try_lesson), subject = subject)
        SampleLessonRows(lessons.lessons, lessons.play, playing = lessons.playing)
    }
}

private const val TICK_MILLIS = 1_000L
private const val ESTIMATE_CAP = 0.95f
