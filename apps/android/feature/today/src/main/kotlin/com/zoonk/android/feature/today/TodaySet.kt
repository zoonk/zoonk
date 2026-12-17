package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.SetMeter
import com.zoonk.android.feature.session.SetStop
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.canStart
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.story.NextLevelOffer
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.PageStage
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StopsLine

/** What the page is about: the set to study, the wait for the next one, or the way on from a finished goal. */
internal fun LazyListScope.todayNext(
    model: TodayModel,
    viewModel: TodayViewModel,
    actions: TodayActions,
) {
    val next = model.read.next
    val offer = (next as? GoalNextView.Finished)?.offer

    item(key = "heading", contentType = "heading") { TodayHeading(model, Modifier.pageItem()) }

    next.datedMock?.let { mock ->
        item(key = mock.key, contentType = "stops") {
            TodayStops(model, listOf(mock), viewModel, actions)
        }
    }

    if (next.datedMock != null && next !is GoalNextView.OnSet) return

    if (offer != null) {
        item(key = "offer", contentType = "offer") {
            PageStage(Modifier.pageItem()) {
                NextLevelOffer(offer, underTitle = true) { actions.navigate(AppRoute.CatalogCourse(it.courseId.toString())) }
            }
        }
        return
    }

    when (next) {
        is GoalNextView.OnSet -> {
            next.set.title?.let { title ->
                item(key = "set", contentType = "set") {
                    Column(Modifier.pageItem().padding(top = 28.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        SectionHeader(title)
                        Box(Modifier.heightIn(min = 6.dp)) { SetMeter(next.set, next.nextKey) }
                    }
                }
            }
            item(key = "stops", contentType = "stops") { TodayStops(model, next.setRows, viewModel, actions, next) }
        }

        is GoalNextView.Preparing -> {
            item(key = "wait", contentType = "wait") { NextLessonsWait(model.preparing, Modifier.pageItem().padding(top = 20.dp)) }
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
        }
    }
}

@Composable
private fun TodayStops(
    model: TodayModel,
    rows: List<SetStop>,
    viewModel: TodayViewModel,
    actions: TodayActions,
    set: GoalNextView.OnSet? = null,
) {
    val next = model.read.next
    StopRows(
        rows,
        next.next?.key,
        Modifier.pageRow().padding(top = if (set?.set?.title == null) 24.dp else 12.dp),
        set?.following,
    ) { stop, isNext, divider ->
        val replay = stop.lessonId?.takeIf { stop.kind == StopKind.Lesson && stop.status == StopStatus.Done }
        val tap = TodayTap.Stop(stop.key)
        val target = MissionOpens.Stop(next.ref(model.goalId, stop))
        StopRow(
            stop,
            isNext,
            onOpen =
                when {
                    replay != null -> ({ actions.navigate(AppRoute.Lesson(replay.toString())) })
                    next.canStart(stop) -> ({ actions.start(stop, tap) })
                    else -> null
                },
            waiting = replay == null && !actions.canStart() && viewModel.pending != tap,
            busy = viewModel.pending == tap,
            openFailed = viewModel.failed == tap,
            locked = model.isLocked(stop),
            mission = !stop.isOver && model.read.missions.any { !it.done && it.opens == target },
            divider = divider,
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
