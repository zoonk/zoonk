package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.player.SessionMoveFailure
import com.zoonk.android.feature.player.SessionMover
import com.zoonk.android.feature.player.SessionStep
import com.zoonk.android.feature.player.leaveTaskFor
import com.zoonk.android.feature.story.StoryDots
import com.zoonk.android.feature.story.UpNextStory
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.StageAlign
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StepBackButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TestOutRow
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyNextStartAvailability
import kotlin.time.toJavaInstant

/** The story draws it only for a stop that's ready to start or held by a cap, so it never waits here. */
@Composable
fun StoryUpNext(
    input: UpNextStory,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val queue = input.queue
    val next = queue.shownNext ?: return
    val end = input.end
    val step = remember(next.block) { next.block.toDayStep() }
    val steps = remember(queue.blocks) { queue.blocks.map { it.toDayStep() } }
    val scope = rememberCoroutineScope()
    val mover = remember(queue.sessionId) { SessionMover(app.studyOpener, queue.sessionId, scope) }
    val move by mover.move.collectAsStateWithLifecycle()
    val limit =
        (next.availability as? StudyNextStartAvailability.StudyNextStartAvailabilityLimitReachedValue)?.value?.limit?.let {
            Limit.Reached(
                tier = LimitTier.entries.firstOrNull { tier -> tier.name.equals(it.tier.value, ignoreCase = true) } ?: LimitTier.Free,
                period = if (it.period.value == "rolling30Days") LimitPeriod.Rolling30Days else LimitPeriod.Day,
                availableAt = it.availableAt?.toJavaInstant(),
            )
        }
    val free = queue.alternative?.takeIf { limit != null }?.toDayStep()
    val testChapter = queue.testOutChapterId ?: next.block.takeIf { it.canTestOut && it.chapterId != queue.finishedChapterId }?.chapterId
    val reviewStarts = rememberReviewStarts()
    val earlyReview = reviewStarts.isEarly(queue.goalId)
    val canStop = steps.any { it.status == StudyBlock.Status.COMPLETED }
    val skip =
        studyBlockSkip(
            app,
            navigator,
            sessionId = queue.sessionId,
            shownDate = queue.localDate.toString(),
            modelKey = "up-next-skip:${queue.sessionId}",
            select = { it.id == step.id },
            stops = false,
            surface = BlockSkipSurface.NextStop,
        )

    LaunchedEffect(move.leaving) { move.leaving?.let(navigator::leaveTaskFor) }

    TaskScaffold(
        onClose = end.onClose,
        title = { StoryDots(end) },
        actions = { TaskBlockMenu(skip, step = step) },
        note = move.failed?.let { failed -> { SessionMoveFailure(failed) } },
        bottomBar = {
            TaskActionBar {
                TaskActions(back = end.back?.let { back -> { StepBackButton(onClick = back) } }) { main ->
                    if (canStop) {
                        OutlinedButton(
                            busy = move.pending == SessionStep.Stop,
                            onClick = mover::stop,
                            enabled = !move.busy,
                            leadingIcon = { ButtonIcon(R.drawable.ic_stop_circle) },
                        ) { Text(stringResource(R.string.session_next_stop)) }
                    }
                    if (limit != null) {
                        Button(onClick = { navigator.open(AppRoute.Subscription) }, modifier = main) {
                            Text(stringResource(R.string.subscription_subscribe))
                        }
                    } else {
                        Button(
                            busy = move.pending == SessionStep.Continue,
                            onClick = {
                                queue.goalId?.let { reviewStarts.note(step, it) }
                                mover.continueSession()
                            },
                            modifier = main,
                            enabled = !move.busy,
                        ) {
                            Text(
                                stringResource(
                                    if (step.status ==
                                        StudyBlock.Status.ACTIVE
                                    ) {
                                        R.string.session_next_continue
                                    } else {
                                        R.string.session_next_start
                                    },
                                ),
                            )
                        }
                    }
                }
            }
        },
    ) { padding ->
        CelebrationScope(play = end.arrives) {
            Stage(Modifier.padding(padding), align = StageAlign.Start) {
                UpNextLine(steps, step.position, if (limit != null) NextStopState.Locked else NextStopState.Ready)
                UpNextKicker(step)
                if (limit != null) {
                    val words = limitWords(limit, LimitSubject.Lessons)
                    StageTitle(words.title ?: blockTitle(step))
                    words.line?.let { StageText(it) }
                    free?.let { other ->
                        ListRow(
                            headline = { Text(blockTitle(other)) },
                            modifier = Modifier.padding(top = 24.dp).fillMaxWidth(),
                            leading = { KindMark(other.learnKind) },
                            trailing = { Text(formatMinutes(other.estimatedMinutes.toInt(), currentLocale())) },
                            onClick = {
                                navigator.open(
                                    AppRoute.Session(blockId = other.id?.toString(), sessionId = queue.sessionId.toString()),
                                )
                            },
                        )
                    }
                } else {
                    StageTitle(blockTitle(step))
                    reviewLine(step, earlyReview)?.let { StageText(it) }
                    if (input.extra != null || testChapter != null) {
                        Column(Modifier.padding(top = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            input.extra?.invoke()
                            testChapter?.let {
                                TestOutRow(
                                    onOpen = { navigator.open(AppRoute.TestOut(it.toString())) },
                                    title =
                                        stringResource(
                                            if (queue.testOutChapterId !=
                                                null
                                            ) {
                                                R.string.session_test_out_this_chapter
                                            } else {
                                                R.string.session_test_out_next_chapter
                                            },
                                        ),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
