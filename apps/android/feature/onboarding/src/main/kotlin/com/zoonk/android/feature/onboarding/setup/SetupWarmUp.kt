package com.zoonk.android.feature.onboarding.setup

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.feature.warmup.ReadyHold
import com.zoonk.android.feature.warmup.WaitContent
import com.zoonk.android.feature.warmup.WaitQuizAction
import com.zoonk.android.feature.warmup.WaitQuizState
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.feature.warmup.rememberWaitQuiz
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.layoutPart
import com.zoonk.android.ui.scaffold.barNoteTextAlign
import com.zoonk.android.ui.scaffold.pageMargin

internal val LocalSetupWarmUp = compositionLocalOf<WarmUpStore?> { null }
internal val LocalSetupWait = compositionLocalOf { SetupWaitContext() }
internal val LocalSetupQuiz = compositionLocalOf<WaitQuizState?> { null }
internal val LocalWaitBeside = compositionLocalOf { false }

internal data class SetupWaitContext(
    val goalId: String? = null,
    val firstLesson: GenerationFirstLesson? = null,
    val onStartLesson: (() -> Unit)? = null,
    val planReady: Boolean = false,
    val warmUpId: String? = null,
    val course: com.zoonk.api.models.PathOnboardingLibraryCourse? = null,
    val onOpenCourse: (() -> Unit)? = null,
) {
    val startFirstLesson: (() -> Unit)?
        get() = onStartLesson?.takeIf { firstLesson?.ready == true && !planReady }
}

@Composable
internal fun androidx.compose.foundation.layout.ColumnScope.SetupWait(
    run: GenerationRun,
    kind: GenerationKind,
    surface: AnalyticsEvent.WarmUpSurface,
    title: String,
    hold: ReadyHold,
    readyAction: String,
    onRetry: (() -> Unit)? = null,
    next: PlanNext? = null,
    waitSurface: String = surface.value,
    retryInBar: Boolean = false,
    skipNote: (@Composable () -> Unit)? = null,
    skip: (@Composable () -> Unit)? = null,
    progress: @Composable (Float) -> Unit,
) {
    val context = LocalSetupWait.current
    val quiz = LocalSetupQuiz.current ?: rememberWaitQuiz(run.warmUpId ?: context.warmUpId, LocalSetupWarmUp.current)
    quiz.open()
    val canShowAside = quiz.canShowQuiz && quiz.visitedQuiz
    val first = context.firstLesson
    val share =
        com.zoonk.android.ui.components
            .rememberGenerationProgress(kind, run)
    val shownProgress: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(WAIT_GAP)) {
            progress(share)
            first?.let {
                Column(Modifier.layoutPart(LayoutPart.WAIT, LayoutPart.Part.Row)) {
                    HorizontalDivider()
                    Column(Modifier.layoutPart(LayoutPart.LIST, LayoutPart.Part.Group)) { FirstLessonRow(it) }
                }
            }
        }
    }
    val layout = LocalSetupLayout.current
    val aside: (@Composable () -> Unit)? =
        if (canShowAside && layout != null) {
            {
                Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                    Box(Modifier.padding(horizontal = pageMargin(), vertical = 16.dp)) { shownProgress() }
                    layout.aside()
                }
            }
        } else {
            null
        }
    val opensFirst = first?.ready == true && !context.planReady && hold.isOverFor(true)
    LaunchedEffect(opensFirst) {
        if (opensFirst) {
            context.onStartLesson?.let { start ->
                // Back from the lesson keeps this wait open.
                hold.guess()
                start()
            }
        }
    }
    val line =
        first?.takeUnless { it.done }?.let {
            if (it.ready) {
                it.title ?: stringResource(R.string.warm_up_first_lesson_ready)
            } else if (it.stopped) {
                stringResource(R.string.generation_failed_description)
            } else {
                it.title?.let { name -> stringResource(R.string.warm_up_first_lesson_writing, name) }
            }
        }
    TrackVisibleWait(waitSurface, "curriculum", context.goalId)
    val startFirstLesson = context.startFirstLesson
    SetupContent(aside = aside, reversed = canShowAside) {
        val beside = LocalWaitBeside.current && canShowAside
        WaitContent(
            quiz,
            hold,
            surface,
            kind,
            run,
            title,
            goalId = context.goalId,
            lessonLine = line,
            lessonReady = first?.ready == true,
            progressBeside = beside,
            progressShare = share,
            onRetry = onRetry,
            progress = shownProgress,
        )
        val course = context.course?.takeIf { !context.planReady && first?.ready != true }
        // A run that failed waits for nothing: its Try again is the way on, never the quiz. A lost connection still waits.
        val failed = run.status == GenerationRun.Status.Failed && run.failure != GenerationFailure.Connection
        val retry = onRetry?.takeIf { retryInBar && failed }
        val actionsVisible =
            hold.holding || startFirstLesson != null || course != null || skip != null || retry != null ||
                (!failed && quiz.canShowQuiz && ((quiz.showingProgress && !beside) || quiz.hasNext))
        val note =
            when {
                hold.holding -> null
                startFirstLesson != null -> waitNote(R.string.warm_up_plan_waiting.takeUnless { run.status == GenerationRun.Status.Failed })
                else -> skipNote
            }
        // Try again after a failed start must not reopen the wait whose questions already arrived.
        PageActions(hold.takeUnless { it.over }, visible = actionsVisible, note = note) {
            when {
                hold.holding -> {
                    hold.MainAction(hold::moveOn)
                    Button(onClick = hold::moveOn, modifier = Modifier.fillMaxWidth()) { Text(readyAction) }
                }

                startFirstLesson != null -> {
                    hold.MainAction(startFirstLesson)
                    Button(
                        onClick = startFirstLesson,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(stringResource(R.string.onboarding_start_lesson_one))
                    }
                }

                retry != null -> {
                    Button(onClick = retry, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.generation_try_again)) }
                }

                else -> {
                    if (course != null && context.onOpenCourse != null) LibraryCourseOffer(course, context.onOpenCourse)
                    if (!failed) WaitQuizAction(quiz, hold, progressBeside = beside)
                }
            }
            if (!hold.holding) skip?.invoke()
        }
    }
}

internal fun waitNote(
    @StringRes message: Int?,
): (@Composable () -> Unit)? =
    message?.let {
        {
            Text(
                text = stringResource(it),
                modifier = Modifier.fillMaxWidth(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = barNoteTextAlign(),
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }

@Composable
private fun FirstLessonRow(lesson: GenerationFirstLesson) {
    val settled = lesson.ready || lesson.done
    val label = stringResource(R.string.warm_up_first_lesson)
    val note =
        when {
            lesson.done -> R.string.lessons_done
            lesson.ready -> null
            lesson.stopped -> R.string.generation_failed_description
            else -> R.string.warm_up_first_lesson_screens
        }
    val title = lesson.title
    if (title != null) SectionHeader(label, Modifier.padding(top = 16.dp))
    com.zoonk.android.ui.components.ListRow(
        headline = { Text(title ?: label) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        leading = {
            if (settled) {
                val announcement =
                    if (lesson.ready && !lesson.done) {
                        val ready = stringResource(R.string.warm_up_first_lesson_ready)
                        Modifier.semantics {
                            contentDescription = ready
                            liveRegion = LiveRegionMode.Polite
                        }
                    } else {
                        Modifier
                    }
                com.zoonk.android.ui.components
                    .DoneMark(announcement)
            } else if (!lesson.stopped) {
                androidx.compose.material3.CircularProgressIndicator(
                    modifier = Modifier.size(16.dp),
                    strokeWidth = 2.dp,
                    color = MaterialTheme.colorScheme.tertiary,
                )
            }
        },
        supporting = note?.let { { Text(stringResource(it)) } },
    )
}

private val WAIT_GAP = 24.dp
