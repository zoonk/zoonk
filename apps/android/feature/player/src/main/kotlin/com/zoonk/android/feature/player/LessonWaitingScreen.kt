package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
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
import com.zoonk.android.data.awaited
import com.zoonk.android.data.progress
import com.zoonk.android.data.stepLabel
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.model.LessonOutline
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.wait.LessonOneReadyStatus
import com.zoonk.android.feature.wait.PlayLessonNow
import com.zoonk.android.feature.wait.ReadyStrip
import com.zoonk.android.feature.wait.StoppedStrip
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.feature.wait.WaitStrip
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberMinutesLeft
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.feature.wait.startedAt
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.rememberGenerationProgress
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
    exits: LessonPlayerExits,
    readLesson: suspend () -> Unit,
    goalId: String? = null,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    buddy: LearnerSummaryBuddy? = null,
    freeLessons: FreeLessons? = null,
    /** Lessons to try while a goal's own lesson 1 is written; none for any other lesson. */
    lessons: TryLessons? = null,
) {
    val writing by viewModel.writing.collectAsStateWithLifecycle()
    val run by viewModel.run.collectAsStateWithLifecycle()
    val alternative by viewModel.alternative.collectAsStateWithLifecycle()
    val current = writing
    val waits = current == LessonWriting.Writing || current == LessonWriting.Ready
    val tries = lessons
    val offersLessons = tries != null
    // Lesson 1 beside lessons to try waits for Start, so nothing opens over the one the learner is about to pick.
    var started by rememberSaveable { mutableStateOf(false) }
    if (waits && current != LessonWriting.Ready) TrackVisibleWait("lessonWait", "lesson", goalId)
    // A run's own "done" is a claim (an old run replays to its end): only readiness opens the lesson.
    val opens = current == LessonWriting.Ready && (!offersLessons || started)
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
    val holding = stuck
    val firstLessonWait = offersLessons && (waits || current == LessonWriting.Failed)
    val readyGuard = rememberPressGuard(current == LessonWriting.Ready, arrives = true)

    // Only readiness says whether the lesson's writing stopped, as on main.
    val shown =
        when (current) {
            LessonWriting.Ready -> GenerationRun(status = GenerationRun.Status.Ready)
            LessonWriting.Failed -> GenerationRun(status = GenerationRun.Status.Failed, failure = GenerationFailure.Generation)
            else -> run.awaited
        }
    val showsStart = current == LessonWriting.NotStarted || current == LessonWriting.Starting
    val moment =
        when {
            showsStart -> WaitMoment.NotReady
            holding -> WaitMoment.Ready
            current == LessonWriting.Failed -> WaitMoment.Stopped
            waits -> WaitMoment.GettingReady
            else -> null
        }
    val retry = if (current == LessonWriting.Failed) viewModel::start else viewModel::retry
    val refused =
        (current as? LessonWriting.Refused)?.refusal?.takeIf {
            it == LessonRefusal.NotFound || it == LessonRefusal.Failed
        }

    LessonFrame(
        // A lesson that isn't there has no name or description to show, only its notice and the way out, as the player does.
        title = outline.title.takeUnless { refused == LessonRefusal.NotFound },
        blockSkip = blockSkip,
        onClose = exits::close,
        bottomBar =
            when {
                firstLessonWait && current == LessonWriting.Ready && !holding -> {
                    {
                        Button(
                            onClick = readyGuard.guarded { started = true },
                            modifier = Modifier.fillMaxWidth().pressGuard(readyGuard),
                        ) { Text(stringResource(R.string.player_start_this_lesson)) }
                    }
                }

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

                moment == WaitMoment.Stopped && !firstLessonWait -> {
                    { Button(onClick = retry, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.player_try_again)) } }
                }

                holding -> {
                    {
                        Button(
                            onClick = { openRound++ },
                            modifier = Modifier.fillMaxWidth(),
                        ) { Text(stringResource(R.string.player_start_this_lesson)) }
                    }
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
            if (firstLessonWait) {
                FirstLessonWait(outline, shown, current == LessonWriting.Ready, retry, tries)
                return@LessonColumnBeforeFold
            }
            if (moment != null) {
                WaitNote(moment)
            } else if (refused != LessonRefusal.NotFound) {
                Text(outline.description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
            }

            when (current) {
                null -> {
                    CircularProgressIndicator()
                }

                LessonWriting.Writing, LessonWriting.Ready -> {
                    if (moment != WaitMoment.Stopped) GenerationWait(GenerationKind.Lesson, shown, viewModel::retry)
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

@Composable
private fun WaitNote(moment: WaitMoment) {
    val title =
        when (moment) {
            WaitMoment.NotReady -> R.string.player_not_written_title
            WaitMoment.GettingReady -> R.string.player_getting_lesson_ready
            WaitMoment.Ready -> R.string.player_lesson_ready
            WaitMoment.Stopped -> R.string.player_wait_stopped
        }
    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        StepTitle(stringResource(title))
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

    val kind = if (alternative is ReadyAlternative.ReadyAlternativeLessonValue) LearnKind.Lesson else LearnKind.Review
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.player_ready_now))
        ListRow(
            headline = { Text(label) },
            modifier = Modifier.bleed(LIST_ITEM_INSET).fillMaxWidth(),
            onClick = open,
            leading = { KindMark(kind) },
        )
    }
}

/** Main's `FirstLessonWait`: lesson 1's strip, with "Play a lesson now" under it while it's written; Start in the bar once it's ready. */
@Composable
private fun ColumnScope.FirstLessonWait(
    outline: LessonOutline,
    run: GenerationRun,
    ready: Boolean,
    onRetry: () -> Unit,
    lessons: TryLessons,
) {
    val readyOnOpen = rememberSaveable { ready }
    val kind = GenerationKind.Lesson
    val share = rememberGenerationProgress(kind, run)
    val strip: @Composable () -> Unit = {
        LessonOneReadyStatus(ready) {
            when {
                ready -> {
                    ReadyStrip(outline.title, arrives = !readyOnOpen)
                }

                run.status == GenerationRun.Status.Failed -> {
                    StoppedStrip(run.failure ?: GenerationFailure.Generation, onRetry)
                }

                else -> {
                    WaitStrip(
                        stringResource(R.string.wait_writing_lesson_one),
                        rememberMinutesLeft(kind.progress(run).phases.sumOf { it.phase.seconds }, share, run.startedAt()),
                        share,
                        { GenerationWait(kind, run, onRetry = null, share = share) },
                    )
                }
            }
        }
    }
    strip()
    if (!ready) PlayLessonNow(lessons, Modifier.fillMaxWidth())
}
