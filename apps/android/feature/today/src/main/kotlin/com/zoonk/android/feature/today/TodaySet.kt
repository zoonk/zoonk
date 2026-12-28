package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.feature.plan.PathStageBar
import com.zoonk.android.feature.plan.PathStageView
import com.zoonk.android.feature.plan.pathStageWords
import com.zoonk.android.feature.plan.stageCount
import com.zoonk.android.feature.plan.stageName
import com.zoonk.android.feature.session.FollowingBlock
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StepOpenFailed
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.feature.story.NextLevelOffer
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.PageStage
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummaryCompany

/**
 * What the page is about: the block to study, the wait for the next one, or the way on from a finished goal. A mock the
 * learner dated sits over all of them, and stands in for the wait and the finished goal until it's taken or skipped. The
 * day's mistakes sit over its block or the wait for its lessons.
 */
internal fun LazyListScope.todayNext(
    model: TodayModel,
    viewModel: TodayViewModel,
    actions: TodayActions,
    company: LearnerSummaryCompany? = null,
) {
    val next = model.read.next
    val offer = (next as? GoalNextView.Finished)?.offer

    fun mistakesStop(stop: PathStop) =
        item(key = "mistakes", contentType = "stops") {
            TodayStops(model, listOf(stop), viewModel, actions, Modifier.pageRow().padding(top = 28.dp))
        }

    item(key = "heading", contentType = "heading") { TodayHeading(model, Modifier.pageItem()) }

    company?.lessonsBackAt?.let { backAt ->
        item(key = "company", contentType = "notice") { CompanyLessonsBack(company.mark, backAt, Modifier.pageItem().padding(top = 20.dp)) }
    }

    next.datedMock?.let { mock ->
        item(key = "datedMock", contentType = "stops") {
            TodayStops(model, listOf(mock), viewModel, actions, Modifier.pageRow().padding(top = 20.dp))
        }
        if (next is GoalNextView.Finished) {
            next.left.find { it.kind == StopKind.Mistakes }?.let { mistakesStop(it) }
            return
        }
    }

    if (offer != null) {
        item(key = "offer", contentType = "offer") {
            PageStage(Modifier.pageItem()) {
                NextLevelOffer(offer, underTitle = true) { actions.navigate(AppRoute.CatalogCourse(it.courseId.toString())) }
            }
        }
        item(key = "stops", contentType = "stops") { TodayStops(model, next, viewModel, actions) }
        return
    }

    next.stage?.takeIf { it.lessonsTotal > 0 && next !is GoalNextView.Finished }?.let { stage ->
        item(key = "stage", contentType = "stage") {
            TodayPathStage(stage, next.next, Modifier.pageItem().padding(top = 28.dp))
        }
    }

    next.mistakes?.let { mistakesStop(it) }

    when (next) {
        is GoalNextView.Study -> {
            next.returning?.let { stop ->
                item(key = "returning", contentType = "returning") {
                    ReturningRow(
                        model,
                        stop,
                        viewModel,
                        actions,
                        Modifier.pageRow().padding(top = if (next.mistakes == null) 28.dp else 16.dp),
                    )
                }
            }
            next.block.title?.let { title ->
                val first = next.returning == null && next.mistakes == null
                item(key = "set", contentType = "set") {
                    SetTitle(title, next.block.subject, Modifier.pageItem().padding(top = if (first) 28.dp else 16.dp))
                }
            }
            item(key = "stops", contentType = "stops") { TodayStops(model, next, viewModel, actions) }
        }

        is GoalNextView.Preparing -> {
            if (next.datedMock == null) {
                item(key = "wait", contentType = "wait") { NextLessonsWait(model.preparing, Modifier.pageItem().padding(top = 20.dp)) }
            }
        }

        is GoalNextView.Finished -> {
            item(key = "finished", contentType = "finished") {
                TodayStatusLine(
                    icon = R.drawable.ic_flag,
                    sentence = stringResource(R.string.today_plan_finished),
                    clause = null,
                    modifier = Modifier.pageItem().padding(top = 20.dp),
                )
            }
            item(key = "stops", contentType = "stops") { TodayStops(model, next, viewModel, actions) }
        }
    }
}

@Composable
private fun TodayStops(
    model: TodayModel,
    next: GoalNextView,
    viewModel: TodayViewModel,
    actions: TodayActions,
) {
    val study = next as? GoalNextView.Study
    // A finished goal's fights still to win, lost or put off, are open rows, each free to start.
    val rows =
        study?.blockRows ?: (next as? GoalNextView.Finished)
            ?.left
            ?.map {
                if (it.status == StopStatus.Skipped) it.copy(status = StopStatus.Todo) else it
            }.orEmpty()
    TodayStops(
        model,
        rows,
        viewModel,
        actions,
        Modifier.pageRow().padding(top = if (study?.block?.title == null) 24.dp else 12.dp),
        study?.following?.takeUnless { study.block.longTask },
    )
}

@Composable
private fun TodayStops(
    model: TodayModel,
    rows: List<PathStop>,
    viewModel: TodayViewModel,
    actions: TodayActions,
    modifier: Modifier,
    following: FollowingBlock? = null,
) {
    if (rows.isEmpty()) return
    val study = model.study

    StopRows(
        rows,
        model.read.next.next
            ?.key,
        modifier,
        following,
    ) { stop, isNext, divider ->
        val replay = stop.lessonId?.takeIf { stop.kind == StopKind.Lesson && stop.status == StopStatus.Done }
        val tap = TodayTap.Stop(stop.key)
        val target = MissionOpens.Stop(stop.ref(model.goalId))
        StopRow(
            stop,
            isNext,
            onOpen =
                when {
                    replay != null -> ({ actions.navigate(AppRoute.Lesson(replay.toString())) })
                    stop.canStart -> ({ actions.start(stop, tap) })
                    else -> null
                },
            waiting = replay == null && !actions.canStart() && viewModel.pending != tap,
            busy = viewModel.pending == tap,
            openFailed = viewModel.failed == tap,
            mission = !stop.isOver && model.read.missions.any { !it.done && it.opens == target },
            divider = divider,
            detail = stop.stage?.takeIf { study == null }?.let { stageName(it.toLong()) },
        )
    }
}

/** The goal has lessons left and the next ones aren't outlined: the line Up next waits on. */
@Composable
private fun NextLessonsWait(
    preparing: Boolean,
    modifier: Modifier,
) {
    val title = stringResource(if (preparing) R.string.today_next_preparing else R.string.today_next_lessons)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Box(Modifier.fillMaxWidth().heightIn(min = 128.dp), contentAlignment = Alignment.CenterStart) {
            StopsLine(
                stops = List(NEXT_LESSONS) { LineStop(LearnKind.Lesson) },
                next = 0,
                label = null,
                state = if (preparing) NextStopState.Waiting else NextStopState.Ready,
                goesOn = true,
            )
        }
        Text(
            title,
            Modifier.semantics {
                heading()
                liveRegion = LiveRegionMode.Polite
            },
            style = MaterialTheme.typography.titleLarge,
        )
    }
}

private const val NEXT_LESSONS = 3

/** Main's `TodayPathStage`: the stage the learner is in, its number, its count and a part per lesson. */
@Composable
private fun TodayPathStage(
    stage: PathStageView,
    next: PathStop?,
    modifier: Modifier,
) {
    val words = pathStageWords(stage)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            Modifier.fillMaxWidth().clearAndSetSemantics {
                heading()
                contentDescription = words
            },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(stageName(stage.number), Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
            Text(
                stageCount(stage.lessonsDone, stage.lessonsTotal),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data,
            )
        }
        PathStageBar(stage, share = next?.takeIf { it.kind == StopKind.Lesson }?.answeredShare ?: 0f)
    }
}

/** The block's name, and an exam's subject beside it. */
@Composable
private fun SetTitle(
    title: String,
    subject: String?,
    modifier: Modifier,
) {
    if (subject == null) {
        SectionHeader(title, modifier)
    } else {
        SectionHeader(title, modifier) { Eyebrow(subject) }
    }
}

/** Main's `ReturningRow`: a lesson that came back, offered over the block it isn't part of. */
@Composable
private fun ReturningRow(
    model: TodayModel,
    stop: PathStop,
    viewModel: TodayViewModel,
    actions: TodayActions,
    modifier: Modifier,
) {
    val tap = TodayTap.Stop(stop.key)
    ListRow(
        headline = { Text(stopTitle(stop)) },
        modifier = modifier,
        onClick = { actions.start(stop, tap) },
        enabled = actions.canStart() || viewModel.pending == tap,
        busy = viewModel.pending == tap,
        stateDescription = stringResource(R.string.today_step_returning),
        leading = { KindMark(LearnKind.Review) },
        supporting = if (viewModel.failed == tap) ({ StepOpenFailed() }) else null,
        chevron = false,
    )
}
