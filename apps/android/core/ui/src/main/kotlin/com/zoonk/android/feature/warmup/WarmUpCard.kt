package com.zoonk.android.feature.warmup

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.progress
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.ForwardIcon
import com.zoonk.android.ui.components.GenerationFailureNotice
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.MediaPending
import com.zoonk.android.ui.components.NumberKeys
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PickKeyOptions
import com.zoonk.android.ui.components.VerdictAnswer
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.layoutPart
import com.zoonk.android.ui.components.rememberMoveFocus
import com.zoonk.android.ui.scaffold.BottomBarBand
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.api.models.WarmUpDeck
import com.zoonk.api.models.WarmUpDeckCardsInner
import com.zoonk.api.models.WarmUpDeckCardsInnerOptionsInner

@Stable
class WaitQuizState internal constructor(
    warmUpId: String?,
    private val warmUps: WarmUpStore?,
    index: Int,
    picked: String? = null,
    showingProgress: Boolean,
    visitedQuiz: Boolean = !showingProgress,
    opened: Boolean = false,
) {
    var warmUpId by mutableStateOf(warmUpId)
        internal set
    var index by mutableIntStateOf(index)
        private set
    var picked by mutableStateOf(picked)
        private set
    var showingProgress by mutableStateOf(showingProgress)
        private set
    var visitedQuiz by mutableStateOf(visitedQuiz)
        private set
    internal var opened by mutableStateOf(opened)
        private set
    var deck by mutableStateOf<WarmUpDeck?>(null)
        internal set
    var coming by mutableStateOf(false)
        internal set
    val card get() = deck?.cards?.getOrNull(index)
    val hasQuiz get() = card != null
    val canShowQuiz get() = hasQuiz || coming
    val hasNext get() = picked != null && index + 1 < (deck?.cards?.size ?: 0)

    internal fun claimShown(): Boolean {
        val id = warmUpId ?: return false
        return warmUps?.claimShown(id) ?: false
    }

    fun open() {
        if (opened) return
        opened = true
        if (picked == null) index = maxOf(index, warmUpId?.let { warmUps?.next(it) } ?: 0)
        showingProgress = !canShowQuiz
        visitedQuiz = canShowQuiz
    }

    internal fun receive(
        loaded: WarmUpDeck?,
        coming: Boolean,
    ) {
        val wasComing = this.coming
        deck = loaded
        this.coming = coming && loaded == null
        if (wasComing && !this.coming && !hasQuiz) showingProgress = true
    }

    fun showProgress(hold: ReadyHold) {
        hold.guess()
        opened = true
        showingProgress = true
    }

    fun showQuiz(hold: ReadyHold) {
        hold.guess()
        opened = true
        showingProgress = false
        visitedQuiz = true
    }

    fun back() {
        showingProgress = false
    }

    /** The run failed, so the wait is over: the quiz goes whole, and a retry's wait offers the next card afresh. */
    internal fun end() {
        showingProgress = true
        if (picked != null) {
            picked = null
            index = maxOf(index + 1, warmUpId?.let { warmUps?.next(it) } ?: 0)
        }
    }

    fun pick(
        option: WarmUpDeckCardsInnerOptionsInner,
        hold: ReadyHold,
    ) {
        picked = option.id
        warmUpId?.let { warmUps?.answered(it, index) }
        hold.guess()
    }

    fun next() {
        index = maxOf(index + 1, warmUpId?.let { warmUps?.next(it) } ?: 0)
        picked = null
    }
}

@Composable
fun rememberWaitQuiz(
    warmUpId: String?,
    warmUps: WarmUpStore?,
    coming: Boolean = false,
): WaitQuizState {
    val saver =
        remember(warmUps) {
            listSaver<WaitQuizState, Any>(
                save = {
                    listOf(
                        it.index,
                        it.picked.orEmpty(),
                        it.showingProgress,
                        it.visitedQuiz,
                        it.warmUpId.orEmpty(),
                        it.opened,
                    )
                },
                restore = {
                    val id = (it[4] as String).ifEmpty { null }
                    WaitQuizState(
                        id,
                        warmUps,
                        it[0] as Int,
                        (it[1] as String).ifEmpty { null },
                        it[2] as Boolean,
                        it[3] as Boolean,
                        it[5] as Boolean,
                    )
                },
            )
        }
    val quiz =
        rememberSaveable(saver = saver) {
            WaitQuizState(warmUpId, warmUps, warmUpId?.let { warmUps?.next(it) } ?: 0, showingProgress = true)
        }
    val id = warmUpId ?: quiz.warmUpId
    val read = if (id != null && warmUps != null) warmUps.decks[id].collectShown().value else null
    val loading = read == LoadState.Idle || read == LoadState.Loading
    quiz.warmUpId = id
    quiz.receive(read?.value, coming || loading)
    return quiz
}

@Composable
fun WaitContent(
    quiz: WaitQuizState,
    hold: ReadyHold,
    surface: AnalyticsEvent.WarmUpSurface,
    kind: GenerationKind,
    run: GenerationRun,
    title: String,
    modifier: Modifier = Modifier,
    goalId: String? = null,
    lessonLine: String? = null,
    lessonReady: Boolean = false,
    progressBeside: Boolean = false,
    progressShare: Float? = null,
    onRetry: (() -> Unit)? = null,
    progress: @Composable () -> Unit,
) {
    quiz.open()
    // A failed run ends the wait and its quiz with it; a lost connection may still finish, so its quiz stays.
    val ended = run.status == GenerationRun.Status.Failed && run.failure != GenerationFailure.Connection
    LaunchedEffect(ended) { if (ended) quiz.end() }
    val share =
        progressShare ?: com.zoonk.android.ui.components
            .rememberGenerationProgress(kind, run)
    val stripFocus = remember { FocusRequester() }
    val progressFocus = remember { FocusRequester() }
    val moveFocus = rememberMoveFocus()
    var previousView by remember { mutableStateOf(quiz.showingProgress) }
    LaunchedEffect(quiz.showingProgress) {
        if (previousView != quiz.showingProgress) moveFocus(if (quiz.showingProgress) progressFocus else stripFocus)
        previousView = quiz.showingProgress
    }
    val showingProgress = quiz.showingProgress && quiz.canShowQuiz && !progressBeside
    BackHandler(enabled = showingProgress) { quiz.back() }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        if (!ended && !progressBeside && quiz.canShowQuiz && !quiz.showingProgress) {
            val failure = run.failure
            if (failure != null) {
                GenerationFailureNotice(failure, onRetry)
            } else {
                WaitStrip(
                    title,
                    share,
                    run.status == GenerationRun.Status.Ready,
                    lessonLine,
                    lessonReady,
                    Modifier.focusMoveTarget(stripFocus),
                ) {
                    quiz.showProgress(hold)
                }
            }
            HorizontalDivider()
        }
        AnimatedContent(
            targetState = ended || (!progressBeside && (quiz.showingProgress || !quiz.canShowQuiz)),
            transitionSpec = {
                fadeIn(tween(150, easing = ZoonkMotion.EaseOut)) togetherWith
                    fadeOut(tween(150, easing = ZoonkMotion.EaseOut)) using
                    null
            },
            label = "wait view",
        ) { progressShown ->
            // Beside its progress, an ended wait has nothing to show here: the progress pane says it failed.
            if (progressShown && !(ended && progressBeside)) {
                Column(
                    Modifier
                        .layoutPart(LayoutPart.WAIT, LayoutPart.Part.Group, gap = WAIT_GAP)
                        .focusMoveTarget(progressFocus)
                        .focusable()
                        .semantics { contentDescription = title },
                ) { progress() }
            } else if (!progressShown) {
                QuizCard(quiz, surface, hold, WaitPresentation(ready = run.status == GenerationRun.Status.Ready), goalId)
            }
        }
    }
}

@Composable
private fun WaitStrip(
    title: String,
    share: Float,
    ready: Boolean,
    lessonLine: String?,
    lessonReady: Boolean,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val readyLabel = stringResource(R.string.warm_up_first_lesson_ready)
    Column(
        modifier
            .fillMaxWidth()
            .then(if (ready) Modifier else Modifier.clickable(onClick = onClick))
            .semantics(mergeDescendants = true) {
                liveRegion = LiveRegionMode.Polite
                if (lessonReady && lessonLine != null && lessonLine != readyLabel) stateDescription = readyLabel
            }.padding(vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Crossfade(ready, animationSpec = tween(200), label = "wait ready") { done ->
                if (done) {
                    Icon(painterResource(R.drawable.ic_check), null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.tertiary)
                } else {
                    CircularProgressIndicator(
                        progress = { share },
                        modifier = Modifier.size(16.dp).clearAndSetSemantics {},
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.tertiary,
                        trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                    )
                }
            }
            Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            if (!ready) {
                com.zoonk.android.ui.components
                    .ListRowChevron()
            }
        }
        lessonLine?.let {
            Row(
                Modifier.padding(start = 26.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (lessonReady) {
                    Icon(
                        painterResource(R.drawable.ic_check),
                        null,
                        Modifier.size(16.dp),
                        tint = MaterialTheme.colorScheme.tertiary,
                    )
                }
                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

/** Main's `WaitSlot`: the quiz's way on in the bar, on a line of its own on a phone. */
@Composable
fun WaitQuizAction(
    quiz: WaitQuizState,
    hold: ReadyHold,
    modifier: Modifier = Modifier,
    progressBeside: Boolean = false,
) {
    val label =
        when {
            !quiz.canShowQuiz -> return
            quiz.showingProgress && !progressBeside -> if (quiz.visitedQuiz) R.string.warm_up_back_to_quiz else R.string.warm_up_play_quiz
            quiz.hasNext -> R.string.warm_up_next
            else -> return
        }
    OutlinedButton(
        onClick = { if (quiz.showingProgress && !progressBeside) quiz.showQuiz(hold) else quiz.next() },
        modifier = modifier.fillMaxWidth(),
        trailingIcon = ForwardIcon.takeIf { label == R.string.warm_up_next },
    ) { Text(stringResource(label)) }
}

@Composable
private fun QuizCard(
    quiz: WaitQuizState,
    surface: AnalyticsEvent.WarmUpSurface,
    hold: ReadyHold,
    wait: WaitPresentation,
    goalId: String? = null,
) {
    val card = quiz.card
    if (card == null) {
        if (quiz.coming) QuizSkeleton(wait)
        return
    }
    val tracker = LocalEventTracker.current
    LifecycleResumeEffect(quiz.warmUpId) {
        if (quiz.claimShown()) {
            tracker.track(AnalyticsEvent.WarmUpShown(surface, quiz.deck?.cards?.size ?: 0, quiz.warmUpId, goalId))
        }
        onPauseOrDispose {}
    }
    val firstAnswer = remember { FocusRequester() }
    NumberKeys {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Title(wait)
            Guess(card, quiz.picked, firstAnswer) { option ->
                quiz.pick(option, hold)
                tracker.track(AnalyticsEvent.WarmUpAnswered(surface, card.id, quiz.index + 1, option.correct))
            }
        }
    }
}

@Composable
private fun QuizSkeleton(wait: WaitPresentation) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Title(wait)
        MediaPending(
            Modifier.fillMaxWidth().heightIn(min = 80.dp).semantics { progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate },
        ) {}
        repeat(3) { MediaPending(Modifier.fillMaxWidth().heightIn(min = 56.dp)) {} }
        Text(
            stringResource(R.string.warm_up_guess_hint),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

@Composable
private fun Title(wait: WaitPresentation) {
    Eyebrow(stringResource(wait.quizTitle), Modifier.semantics(mergeDescendants = true) { heading() })
}

/**
 * The answers lock at the first tap or number key, which shows the right one and why; a guess is never wrong, only shown
 * its answer.
 */
@Composable
private fun Guess(
    card: WarmUpDeckCardsInner,
    picked: String?,
    firstAnswer: FocusRequester,
    onPick: (WarmUpDeckCardsInnerOptionsInner) -> Unit,
) {
    val arrives = remember(card.id) { picked == null }
    Text(card.question, style = MaterialTheme.typography.titleMedium)
    PickKeyOptions(card.options.size, enabled = picked == null, onPick = { onPick(card.options[it]) }) {
        AnswerOptionGroup(Modifier.semantics { contentDescription = card.question }) {
            card.options.forEachIndexed { index, option ->
                val chosen = picked == option.id
                AnswerOption(
                    marker = index + 1,
                    picked = chosen,
                    result =
                        when {
                            picked == null -> null
                            option.correct -> AnswerResult.Right
                            chosen -> AnswerResult.Guess
                            else -> null
                        },
                    onClick = { onPick(option) },
                    modifier = if (index == 0) Modifier.focusRequester(firstAnswer) else Modifier,
                    enabled = picked == null,
                    keepsEnter = true,
                    guessed = true,
                ) { Text(option.text, style = MaterialTheme.typography.bodyLarge) }
            }
        }
    }

    if (picked == null) {
        Text(
            stringResource(R.string.warm_up_guess_hint),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        return
    }

    QuizVerdict(card, picked, arrives)
}

/** Main's `QuizVerdict`: a guess's verdict in the wait's bar as a lesson's is, the answer when the guess missed it, then the reveal. */
@Composable
private fun QuizVerdict(
    card: WarmUpDeckCardsInner,
    picked: String,
    arrives: Boolean,
) {
    val answer = card.options.firstOrNull { it.correct }
    val right = answer?.id == picked
    val tone = if (right) FeedbackTone.Right else FeedbackTone.Neutral
    BottomBarBand(tone, arrives) {
        VerdictBar(tone, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
            VerdictHeader(stringResource(if (right) R.string.player_verdict_guess_right else R.string.player_verdict_guess))
            if (!right && answer != null) VerdictAnswer(answer.text)
            VerdictReason(card.reveal)
        }
    }
}

/**
 * Main's `wait-content` (`gap-6`) between the wait's progress and what follows it, such as the first lesson's row.
 * The layout capture holds this column to it; the column itself doesn't space its items yet.
 */
private val WAIT_GAP = 24.dp
