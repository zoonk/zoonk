package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.data.awaited
import com.zoonk.android.data.progress
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.model.LessonOutline
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopTile
import com.zoonk.android.feature.session.StopWriting
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.session.kindName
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
import com.zoonk.android.ui.components.GenerationFailureNotice
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StageUnderTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WritingSteps
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.rememberGenerationProgress
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.ReadyAlternative
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.seconds

/** The lesson read can lag readiness by a moment, so it's read again, for about 20 s, until it shows. */
private val OPEN_RETRY = 2.seconds

private const val OPEN_TRIES = 10

/** How an unwritten lesson stands on its stage; null is a limit or a set-aside lesson, whose notice has its own way on. */
private enum class LessonMoment { Unwritten, Opening, Writing, Written, Failed }

/**
 * A lesson nobody has written yet (main's `LessonWaiting`): the lesson and Start, whose press writes it, then the wait on
 * the same screen, with a lesson or review that is ready now to do meanwhile.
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
    val refused =
        (current as? LessonWriting.Refused)?.refusal?.takeIf {
            it == LessonRefusal.NotFound || it == LessonRefusal.Failed
        }

    if (refused != null) {
        LessonFrame(
            // A lesson that isn't there has no name to show, only its notice and the way out, as the player does.
            title = outline.title.takeUnless { refused == LessonRefusal.NotFound },
            blockSkip = blockSkip,
            onClose = exits::close,
            bottomBar = lessonAccessBar(refused, viewModel::start, exits),
        ) {
            LessonColumnBeforeFold {
                LessonAccessScreen(refused, viewModel::start, buddy, freeLessons)
                alternative?.let { ReadyNow(it, exits) }
            }
        }
        return
    }

    if (firstLessonWait && !holding) {
        val ready = current == LessonWriting.Ready
        val retry = if (current == LessonWriting.Failed) viewModel::start else viewModel::retry
        LessonFrame(
            title = outline.title,
            blockSkip = blockSkip,
            onClose = exits::close,
            bottomBar =
                if (ready) {
                    {
                        Button(
                            onClick = readyGuard.guarded { started = true },
                            modifier = Modifier.fillMaxWidth().pressGuard(readyGuard),
                        ) { Text(stringResource(R.string.player_start_this_lesson)) }
                    }
                } else {
                    null
                },
        ) {
            LessonColumnBeforeFold { FirstLessonWait(outline, shown, ready, retry, tries) }
        }
        return
    }

    val moment =
        when {
            holding -> LessonMoment.Written
            current == LessonWriting.NotStarted -> LessonMoment.Unwritten
            current == LessonWriting.Failed -> LessonMoment.Failed
            current == LessonWriting.Writing || current == LessonWriting.Ready -> LessonMoment.Writing
            current == null || current == LessonWriting.Starting -> LessonMoment.Opening
            else -> null
        }
    LessonStage(
        outline = outline,
        moment = moment,
        run = shown,
        blockSkip = blockSkip,
        onClose = exits::close,
        onStart = { if (holding) openRound++ else viewModel.start() },
        onReconnect = viewModel::retry,
    ) {
        if (moment == null) {
            current?.let { LessonNotWrittenCard(it, viewModel::start, exits::open, Modifier.padding(top = 24.dp)) }
        }
        if (moment == null || moment == LessonMoment.Writing || moment == LessonMoment.Failed) {
            alternative?.let { ReadyNow(it, exits, Modifier.padding(top = 24.dp).fillMaxWidth()) }
        }
    }
}

/** Main's `LessonStage`: the lesson as Up next draws one, so its wait and a write that failed move nothing. */
@Composable
private fun LessonStage(
    outline: LessonOutline,
    moment: LessonMoment?,
    run: GenerationRun,
    blockSkip: StudyBlockSkipAction,
    onClose: () -> Unit,
    onStart: () -> Unit,
    onReconnect: () -> Unit,
    content: @Composable () -> Unit,
) {
    val failed = moment == LessonMoment.Failed
    val lost = run.status == GenerationRun.Status.Failed
    val label = stringResource(GenerationKind.Lesson.label)
    val writing =
        if (moment == LessonMoment.Writing && !lost) StopWriting(label, rememberGenerationProgress(GenerationKind.Lesson, run)) else null
    TaskScaffold(
        onClose = onClose,
        actions = { TaskBlockMenu(blockSkip) },
        bottomBar =
            moment?.let {
                {
                    TaskActionBar {
                        TaskActions { main ->
                            Button(
                                busy = moment == LessonMoment.Opening,
                                onClick = onStart,
                                // The lesson opens by itself, so the wait keeps only the button's room.
                                modifier = if (moment == LessonMoment.Writing) main.reservesRoom() else main,
                                enabled = moment != LessonMoment.Opening && moment != LessonMoment.Writing,
                            ) { Text(stringResource(if (failed) R.string.player_try_again else R.string.player_start_this_lesson)) }
                        }
                    }
                }
            },
    ) { padding ->
        Stage(Modifier.padding(padding)) {
            StageObject {
                StopTile(StopKind.Lesson, failed = failed, label = kindName(LearnKind.Lesson), writing = writing)
            }
            StageTitle(outline.title, Modifier.pageTitle(), readOnShow = false)
            StageUnderTitle {
                when {
                    failed -> {
                        StageText(
                            stringResource(R.string.player_wait_stopped),
                            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        )
                    }

                    writing != null -> {
                        WritingSteps(GenerationKind.Lesson, run, writing.share, label, Modifier.padding(top = 24.dp))
                    }

                    moment == LessonMoment.Writing -> {
                        GenerationFailureNotice(
                            run.failure ?: GenerationFailure.Connection,
                            onRetry = onReconnect,
                            modifier = Modifier.padding(top = 24.dp),
                        )
                    }

                    moment != null -> {
                        val ready = stringResource(R.string.session_next_lesson_ready)
                        StageText(
                            outline.description,
                            if (moment == LessonMoment.Written) {
                                Modifier.semantics {
                                    liveRegion = LiveRegionMode.Polite
                                    contentDescription = "$ready ${outline.description}"
                                }
                            } else {
                                Modifier
                            },
                        )
                    }
                }
                content()
            }
        }
    }
}

@Composable
private fun ReadyNow(
    alternative: ReadyAlternative,
    exits: LessonPlayerExits,
    modifier: Modifier = Modifier,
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
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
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
