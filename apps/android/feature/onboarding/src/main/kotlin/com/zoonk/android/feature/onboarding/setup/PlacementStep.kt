package com.zoonk.android.feature.onboarding.setup

import android.os.SystemClock
import androidx.annotation.StringRes
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.TrackOnboardingQuestion
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.progress
import com.zoonk.android.data.recode
import com.zoonk.android.feature.focustest.Pressed
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.start.OnboardingActions
import com.zoonk.android.feature.onboarding.start.OnboardingHeading
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.NotSureButton
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionAnswer
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.android.feature.questions.TrackQuestionTime
import com.zoonk.android.feature.questions.fillsPage
import com.zoonk.android.feature.questions.hasPassage
import com.zoonk.android.feature.wait.Announced
import com.zoonk.android.feature.wait.PlayLessonNow
import com.zoonk.android.feature.wait.ReadyStrip
import com.zoonk.android.feature.wait.StoppedStrip
import com.zoonk.android.feature.wait.WaitStrip
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberMinutesLeft
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.feature.wait.startedAt
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.rememberGenerationProgress
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.android.ui.scaffold.readingBeside
import com.zoonk.api.models.TrueFalseLabels
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlin.time.Duration.Companion.seconds

/** [onRetry] is the way on when the wait can't go on by itself: answers before it that didn't go through. */
@Composable
internal fun ColumnScope.StepLoading(
    onRetry: (() -> Unit)? = null,
    starting: Boolean = false,
) {
    SetupContent {
        Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(modifier = if (starting) Modifier.focusOnShow().focusable() else Modifier)
        }
        if (onRetry != null) {
            PageActions {
                Button(
                    onClick = onRetry,
                    modifier = Modifier.fillMaxWidth(),
                ) { Text(stringResource(R.string.generation_try_again)) }
            }
        }
    }
}

/**
 * Main's `PlacementWaiting`: the wait for a test's questions, with its way out there from the start: "Skip" with where
 * the test waits in [onboarding], "Not now" on the plan. [skipLabel] replaces it where leaving does more, as the Focus
 * test's "See my result" does for a learner with answers. Questions that arrive here wait for [onStart]; the caller opens
 * questions ready as this opened at once.
 */
@Composable
internal fun ColumnScope.PlacementWaiting(
    run: GenerationRun,
    onRetry: (() -> Unit)?,
    ready: Boolean,
    onStart: () -> Unit,
    pending: Boolean,
    failed: Boolean,
    onSkip: () -> Unit,
    onboarding: Boolean,
    existingPlan: Boolean = !onboarding,
    skipLabel: String? = null,
    startFailed: Boolean = false,
) {
    val kind = if (existingPlan) GenerationKind.PlacementQuestions else GenerationKind.Placement
    val readyOnOpen = rememberSaveable { ready }
    val guard = rememberPressGuard(ready, arrives = true)
    val title = stringResource(if (ready) R.string.onboarding_placement_ready else R.string.generation_placement)
    if (!ready) TrackVisibleWait("placementWait", "curriculum", LocalSetupWait.current.goalId)
    val strip =
        @Composable {
            val share = rememberGenerationProgress(kind, run)
            when {
                ready -> {
                    ReadyStrip(title, arrives = !readyOnOpen)
                }

                run.status == GenerationRun.Status.Failed -> {
                    StoppedStrip(run.failure ?: GenerationFailure.Generation, onRetry)
                }

                else -> {
                    WaitStrip(
                        title,
                        rememberMinutesLeft(kind.estimateSeconds(run), share, run.startedAt()),
                        share,
                        { GenerationWait(kind, run, null, share = share) },
                    )
                }
            }
        }
    SetupContent {
        OnboardingHeading(title)
        when {
            ready -> strip()
            run.status == GenerationRun.Status.Failed -> strip()
            else -> GenerationWait(kind, run, onRetry, focusRetry = startFailed)
        }
        val note: (@Composable () -> Unit)? =
            if (failed && !pending) ({ BarError(stringResource(R.string.onboarding_save_failed)) }) else null
        PageActions(note = note) {
            if (ready) {
                Announced(stringResource(R.string.onboarding_placement_ready).takeIf { !readyOnOpen }) {
                    Button(onClick = guard.guarded(onStart), modifier = Modifier.fillMaxWidth().pressGuard(guard)) {
                        Text(stringResource(R.string.wait_start))
                    }
                }
            } else {
                TaskActions { main ->
                    QuietAction(busy = pending, onClick = onSkip) {
                        Text(skipLabel ?: stringResource(if (onboarding) R.string.onboarding_skip else R.string.placementtest_not_now))
                    }
                    LocalSetupWait.current.lessons?.let { PlayLessonNow(it, main) }
                }
            }
        }
    }
}

private fun GenerationKind.estimateSeconds(run: GenerationRun): Int = progress(run).phases.sumOf { it.phase.seconds }

private enum class PlacementSender { Confirm, DontKnow }

/**
 * The bar's second button where it does more than "I don't know yet": its [label] now, every label it can change to
 * ([labels], so it holds the widest one's width), and what it does instead of answering ([onClick]).
 */
internal class SecondAction(
    val label: String,
    val labels: List<String> = emptyList(),
    val busy: Boolean = false,
    val onClick: (() -> Unit)? = null,
)

/**
 * Shared with the Focus test, the plan's tests and the language level test. Every format takes practice's question and
 * controls, so a test looks and answers like the lessons it places. What it tests and where the learner is are the
 * test's top; a save that's out for the question ([pending]) with no button of its own, such as a stop, shows on
 * Confirm.
 */
@Composable
internal fun ColumnScope.PlacementQuestion(
    item: Question,
    labels: TrueFalseLabels,
    pending: Boolean,
    saveFailures: Int,
    onAnswer: (Answer, Long) -> Unit,
    heldAnswer: Answer? = null,
    onRetry: (() -> Unit)? = null,
    onReportSaveFailure: () -> Unit = {},
    second: SecondAction = SecondAction(stringResource(R.string.onboarding_placement_dont_know)),
    media: @Composable () -> Unit = {},
) {
    var draftJson by rememberSaveable { mutableStateOf<String?>(null) }
    val locked = pending || onRetry != null
    val answer = if (onRetry != null) heldAnswer else draftJson?.let { Json.decodeFromString(Answer.serializer(), it) }
    val setAnswer = { picked: Answer? -> draftJson = picked?.let { Json.encodeToString(Answer.serializer(), it) } }
    var sender by rememberSaveable { mutableStateOf<PlacementSender?>(null) }
    val clock = remember(item.itemId) { QuestionClock(SystemClock::elapsedRealtime) }
    TrackQuestionTime(clock)
    val send = { chosen: Answer, pressed: PlacementSender ->
        if (!locked) {
            setAnswer(chosen)
            sender = pressed
            onAnswer(chosen, clock.durationMs())
        }
    }
    val confirm: () -> Unit = { answer?.let { send(it, PlacementSender.Confirm) } }
    val ask: @Composable (StepPart) -> Unit = { part ->
        QuestionAnswer(
            question = item,
            words = labels.recode(),
            allowBlank = false,
            check = null,
            draft = answer.takeUnless { it == Answer.DontKnow },
            enabled = !locked,
            onAnswer = setAnswer,
            onSubmit = { send(it, PlacementSender.Confirm) },
            part = part,
        )
    }

    QuestionPages(
        questionId = item.itemId,
        readsBeside = readingBeside(hasPassage = item.hasPassage, fillsPage = item.fillsPage),
        read = {
            media()
            ItemSupport(item)
            // Across an open book's fold a statement's card stays on the page before it, as in practice.
            if (LocalSetupPage.current?.fold != null) ask(StepPart.Screen)
        },
        answer = { ask(if (LocalSetupPage.current?.fold != null) StepPart.Turn else StepPart.Whole) },
    ) {
        if (saveFailures > 0 && !pending) {
            SaveErrorText(
                failures = saveFailures,
                onRetry = onRetry,
                firstFailureMessage = stringResource(R.string.onboarding_placement_answer_failed),
                onReport = onReportSaveFailure,
            )
        }
        val skipped = if (onRetry != null) heldAnswer == Answer.DontKnow else sender == PlacementSender.DontKnow
        TaskActions { main ->
            NotSureButton(
                onClick = { second.onClick?.invoke() ?: send(Answer.DontKnow, PlacementSender.DontKnow) },
                busy = second.busy || (pending && skipped),
                enabled = !locked && !second.busy,
                focusableWhenDisabled = pending || second.busy,
                label = second.label,
                labels = second.labels,
            )
            Button(
                onClick = { confirm() },
                busy = pending && !skipped && !second.busy,
                modifier = main,
                enabled = answer != null && !locked && !second.busy,
                focusableWhenDisabled = pending,
            ) {
                Text(stringResource(R.string.onboarding_placement_confirm))
            }
        }
    }
}

@Composable
internal fun ColumnScope.PlacementDone(
    pending: Boolean,
    failed: Boolean,
    onContinue: () -> Unit,
) {
    PlacementOutcome(
        title = stringResource(R.string.focustest_answers_saved_title),
        failureMessage = R.string.mock_step_failed,
        pending = pending,
        failed = failed,
        onContinue = onContinue,
    )
}

/** [action] is "Done" where nothing is left to go on with, as on the plan when no test can open. */
@Composable
internal fun ColumnScope.PlacementUnavailable(
    pending: Boolean,
    failed: Boolean,
    onContinue: () -> Unit,
    action: String = stringResource(R.string.onboarding_continue),
) {
    PlacementOutcome(
        title = stringResource(R.string.onboarding_placement_unavailable_title),
        failureMessage = R.string.onboarding_save_failed,
        pending = pending,
        failed = failed,
        onContinue = onContinue,
        action = action,
    )
}

@Composable
private fun ColumnScope.PlacementOutcome(
    title: String,
    @StringRes failureMessage: Int,
    pending: Boolean,
    failed: Boolean,
    onContinue: () -> Unit,
    action: String = stringResource(R.string.onboarding_continue),
) {
    SetupContent {
        OnboardingHeading(title)
        OnboardingActions {
            FinishFailed(failed, failureMessage)
            Button(
                busy = pending,
                onClick = onContinue,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(action)
            }
        }
    }
}

@Composable
internal fun FinishFailed(
    failed: Boolean,
    @StringRes message: Int = R.string.onboarding_save_failed,
) {
    if (!failed) return
    Text(
        text = stringResource(message),
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

internal fun String.labelCase() = replaceFirstChar { it.uppercase() }
