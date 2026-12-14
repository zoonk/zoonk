package com.zoonk.android.feature.player

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.data.stepLabel
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.model.LessonOutline
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.warmup.WaitContent
import com.zoonk.android.feature.warmup.WaitQuizAction
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.feature.warmup.rememberReadyHold
import com.zoonk.android.feature.warmup.rememberWaitQuiz
import com.zoonk.android.feature.warmup.watchTouches
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.freeLessonReady
import com.zoonk.android.ui.components.layoutPart
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.ReadyAlternative
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.seconds

/** The lesson read can lag readiness by a moment, so it's read again, for about 20 s, until it shows. */
private val OPEN_RETRY = 2.seconds
private const val OPEN_TRIES = 10

private enum class WaitMoment { NotReady, GettingReady, Ready, Stopped }

/**
 * A lesson not ready yet (main's `LessonWaiting`): "Prepare", then the wait, which goes on if
 * the learner leaves, and a lesson or review that is ready now to do meanwhile.
 */
@Composable
fun LessonWaitingScreen(
    outline: LessonOutline,
    viewModel: LessonWritingViewModel,
    warmUps: WarmUpStore,
    exits: LessonPlayerExits,
    readLesson: suspend () -> Unit,
    goalId: String? = null,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    buddy: LearnerSummaryBuddy? = null,
    freeLessons: FreeLessons? = null,
) {
    val writing by viewModel.writing.collectAsStateWithLifecycle()
    val run by viewModel.run.collectAsStateWithLifecycle()
    val alternative by viewModel.alternative.collectAsStateWithLifecycle()
    val warmUpId by viewModel.warmUpId.collectAsStateWithLifecycle()
    val kind by viewModel.kind.collectAsStateWithLifecycle()
    val current = writing
    val waits = current == LessonWriting.Writing || current == LessonWriting.Ready
    // A run's own "done" is a claim (an old run replays to its end): only readiness opens the lesson.
    val hold = rememberReadyHold(current == LessonWriting.Ready)
    val quiz = rememberWaitQuiz(warmUpId, warmUps)
    if (waits) TrackVisibleWait("lessonWait", "lesson", goalId)
    val opens = hold.over
    var openRound by remember { mutableIntStateOf(0) }
    var stuck by remember { mutableStateOf(false) }
    LaunchedEffect(opens, openRound) {
        stuck = false
        if (!opens) return@LaunchedEffect
        repeat(OPEN_TRIES) {
            readLesson()
            delay(OPEN_RETRY)
        }
        // Written, but the lesson read hasn't shown it yet: Start asks once more.
        stuck = true
    }
    val holding = hold.holding || stuck

    val shown = if (current == LessonWriting.Ready) GenerationRun(status = GenerationRun.Status.Ready) else run
    val showsStart = current == LessonWriting.NotStarted || current == LessonWriting.Starting
    val moment =
        when {
            showsStart -> WaitMoment.NotReady
            holding -> WaitMoment.Ready
            current == LessonWriting.Failed -> WaitMoment.Stopped
            waits && shown.status == GenerationRun.Status.Failed && shown.failure != GenerationFailure.Connection -> WaitMoment.Stopped
            waits -> WaitMoment.GettingReady
            else -> null
        }
    val words = lessonWaitWords(kind)
    val retry = if (current == LessonWriting.Failed) viewModel::start else viewModel::retry
    val refused =
        (current as? LessonWriting.Refused)?.refusal?.takeIf {
            it == LessonRefusal.NotFound || it == LessonRefusal.Failed
        }

    LessonFrame(
        // A lesson that isn't there has no name or description to show, only its notice and the way out, as the player does.
        title = outline.title.takeUnless { refused == LessonRefusal.NotFound },
        blockSkip = blockSkip,
        onClose = { if (quiz.showingProgress && quiz.hasQuiz) quiz.back() else exits.close() },
        modifier = if (waits) Modifier.watchTouches(hold) else Modifier,
        bottomBar =
            when {
                showsStart -> {
                    {
                        Button(
                            busy = current == LessonWriting.Starting,
                            onClick = viewModel::start,
                            modifier = Modifier.fillMaxWidth(),
                            enabled = current == LessonWriting.NotStarted,
                        ) { Text(stringResource(R.string.player_get_it_ready)) }
                    }
                }

                moment == WaitMoment.Stopped -> {
                    { Button(onClick = retry, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.player_try_again)) } }
                }

                holding -> {
                    {
                        val start: () -> Unit = { if (stuck) openRound++ else hold.moveOn() }
                        hold.MainAction(start)
                        Button(
                            onClick = start,
                            modifier = Modifier.fillMaxWidth(),
                        ) { Text(stringResource(words.start)) }
                    }
                }

                waits && quiz.hasQuiz && (quiz.showingProgress || quiz.hasNext) -> {
                    { WaitQuizAction(quiz, hold) }
                }

                refused != null -> {
                    lessonAccessBar(refused, viewModel::start, exits)
                }

                else -> {
                    null
                }
            },
    ) {
        LessonColumnBeforeFold {
            if (moment != null) {
                WaitNote(moment, words)
            } else if (refused != LessonRefusal.NotFound) {
                Text(outline.description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
            }

            when (current) {
                null -> {
                    CircularProgressIndicator()
                }

                LessonWriting.Writing, LessonWriting.Ready -> {
                    if (moment != WaitMoment.Stopped) {
                        quiz.open()
                        val share =
                            com.zoonk.android.ui.components
                                .rememberGenerationProgress(kind, shown)
                        val sentence = if (holding) words.ready else words.gettingReady
                        val step = kind.stepLabel(if (holding) GenerationRun(status = GenerationRun.Status.Ready) else shown)
                        WaitContent(
                            quiz,
                            hold,
                            AnalyticsEvent.WarmUpSurface.LessonWait,
                            kind,
                            shown,
                            stringResource(step ?: sentence),
                            goalId = goalId,
                            progressShare = share,
                            onRetry = viewModel::retry,
                        ) {
                            LessonWritingProgress(kind, shown, viewModel::retry, note = null, progressShare = share)
                        }
                    }
                }

                LessonWriting.SetAside, is LessonWriting.Refused -> {
                    if (refused != null) {
                        LessonAccessScreen(refused, viewModel::start, buddy, freeLessons)
                    } else {
                        LessonNotWrittenNotice(current, viewModel::start, exits::open)
                    }
                }

                else -> {}
            }

            if (!holding) alternative?.let { ReadyNow(it, exits) }
        }
    }
}

/** Main's `useWaitWords`: a challenge's wait names a challenge, since the learner tapped one on the Plan or Today. */
data class LessonWaitWords(
    @StringRes val notReady: Int,
    @StringRes val gettingReady: Int,
    @StringRes val ready: Int,
    @StringRes val stopped: Int,
    @StringRes val start: Int,
)

fun lessonWaitWords(kind: GenerationKind): LessonWaitWords =
    if (kind == GenerationKind.Challenge) {
        LessonWaitWords(
            notReady = R.string.player_challenge_not_written_title,
            gettingReady = R.string.player_getting_challenge_ready,
            ready = R.string.player_challenge_ready,
            stopped = R.string.player_challenge_wait_stopped,
            start = R.string.player_start_this_challenge,
        )
    } else {
        LessonWaitWords(
            notReady = R.string.player_not_written_title,
            gettingReady = R.string.player_getting_lesson_ready,
            ready = R.string.player_lesson_ready,
            stopped = R.string.player_wait_stopped,
            start = R.string.player_start_this_lesson,
        )
    }

@Composable
private fun WaitNote(
    moment: WaitMoment,
    words: LessonWaitWords,
) {
    val title =
        when (moment) {
            WaitMoment.NotReady -> words.notReady
            WaitMoment.GettingReady -> words.gettingReady
            WaitMoment.Ready -> words.ready
            WaitMoment.Stopped -> words.stopped
        }
    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(title), modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall)
        val note =
            when (moment) {
                WaitMoment.NotReady -> R.string.player_start_note
                WaitMoment.GettingReady -> R.string.player_writing_note
                WaitMoment.Ready, WaitMoment.Stopped -> null
            }
        if (note != null) {
            Text(
                stringResource(note),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

/** A lesson's run while it's written, and what that takes, on the lesson page and the session's next stop; [note] sits over its bar, as main's does. */
@Composable
fun LessonWritingProgress(
    kind: GenerationKind,
    run: GenerationRun,
    onRetry: (() -> Unit)?,
    note: String?,
    progressShare: Float? = null,
) {
    val shown = note?.takeUnless { run.status == GenerationRun.Status.Failed }
    GenerationWait(
        kind,
        run,
        onRetry,
        share = progressShare,
        header =
            if (shown == null) {
                null
            } else {
                {
                    Text(
                        shown,
                        modifier =
                            Modifier.layoutPart(LayoutPart.GENERATION_WAIT, LayoutPart.Part.Note).semantics {
                                liveRegion = LiveRegionMode.Polite
                            },
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            },
    )
}

/**
 * Main's `LessonNotWrittenNotice`: a lesson its checks set aside, the shared limit notice with a
 * slow-down's Try again; other refusals show nothing here.
 */
@Composable
fun LessonNotWrittenNotice(
    writing: LessonWriting,
    onRetry: () -> Unit,
    onOpen: (AppRoute) -> Unit,
) {
    val limit =
        ((writing as? LessonWriting.Refused)?.refusal as? LessonRefusal.Limited)?.limit
    when {
        limit != null -> {
            val retry =
                when {
                    limit is Limit.SlowDown -> R.string.player_try_again
                    freeLessonReady(limit) -> R.string.player_start_the_lesson
                    else -> null
                }
            LimitNotice(
                limit = limit,
                subject = LimitSubject.Lessons,
                onCreateAccount = { onOpen(AppRoute.Login) },
                onSubscribe = { onOpen(AppRoute.Subscription) },
                action = retry?.let { { OutlinedButton(onClick = onRetry, size = ButtonSize.Small) { Text(stringResource(it)) } } },
            )
        }

        else -> {
            if (writing == LessonWriting.SetAside) {
                Notice(stringResource(R.string.player_set_aside_title), stringResource(R.string.player_set_aside_description))
            }
        }
    }
}

@Composable
private fun Notice(
    title: String,
    description: String,
) {
    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall)
        Text(description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun ReadyNow(
    alternative: ReadyAlternative,
    exits: LessonPlayerExits,
) {
    val (label, open) =
        when (alternative) {
            is ReadyAlternative.ReadyAlternativeUnknownValue -> {
                return
            }

            is ReadyAlternative.ReadyAlternativeLessonValue -> {
                alternative.value.title to { exits.replace(AppRoute.Lesson(alternative.value.lessonId.toString())) }
            }

            is ReadyAlternative.ReadyAlternativeReviewValue -> {
                val skills = alternative.value.dueSkills.toInt()
                pluralStringResource(R.plurals.player_review_ideas, skills, count(skills)) to { exits.replace(AppRoute.Today) }
            }
        }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(R.string.player_ready_now),
            modifier = Modifier.semantics { heading() },
            style = MaterialTheme.typography.labelLarge,
        )
        Surface(color = MaterialTheme.colorScheme.surfaceContainerHigh, shape = MaterialTheme.shapes.medium) {
            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .heightIn(
                            min = 48.dp,
                        ).clickable(onClick = open)
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(label, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                Icon(
                    painterResource(R.drawable.ic_chevron_right),
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}
