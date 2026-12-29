package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.feature.exam.ExamChecklist
import com.zoonk.android.feature.exam.examMomentTitle
import com.zoonk.android.feature.exam.examMomentWords
import com.zoonk.android.feature.session.Cover
import com.zoonk.android.feature.session.CoverAction
import com.zoonk.android.feature.session.LearnCover
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.OpeningWaitLine
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StageLesson
import com.zoonk.android.feature.session.StageRows
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.cover
import com.zoonk.android.feature.session.isLong
import com.zoonk.android.feature.session.rememberWaitState
import com.zoonk.android.feature.session.startLabel
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.feature.session.toNextLevel
import com.zoonk.android.feature.session.toPathStop
import com.zoonk.android.feature.stages.StageRoad
import com.zoonk.android.feature.stages.toRoad
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.needsAccount
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.api.models.LearnerSummaryCompany
import com.zoonk.api.models.LearnCover as Turn

@Composable
internal fun LearnStage(
    model: LearnModel,
    viewModel: LearnViewModel,
    actions: LearnActions,
    skipping: Boolean,
    buddy: BuddyLook,
    ticks: LearnNoticeTicks,
    company: LearnerSummaryCompany?,
) {
    val day = model.read.learn
    val picked = model.picked
    val stage = picked?.stage ?: day.stage
    val road = picked?.road ?: day.road
    val lead = day.next?.toPathStop()?.takeIf { day.cover == Turn.STOP && picked == null }
    val all = { actions.navigate(AppRoute.Plan()) }
    Column(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth()) {
        if (road != null) {
            val days =
                day.countdown
                    ?.daysLeft
                    ?.toInt()
                    ?.takeIf { it > 1 }
                    ?.let { pluralStringResource(R.plurals.learn_days, it, it) }
            StageRoad(road.toRoad(day.goal.displayName, days), buddy, onMark = { mark ->
                road.stages.firstOrNull { it.number == mark.stage }?.let {
                    actions.navigate(if (it.id == road.current?.id) AppRoute.Learn else AppRoute.Stage(it.id))
                }
            }, onGoal = all, selectedStage = picked?.stage?.number)
        }
        Column(Modifier.padding(horizontal = pageMargin())) {
            if (road != null) {
                Row(
                    Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Column(Modifier.weight(1f)) {
                        if (day.cover != Turn.EXAM_OVER || picked != null) {
                            stage?.title?.let {
                                Text(it, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
                            }
                            stage?.subject?.let {
                                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    TextButton(onClick = all, edge = ButtonEdge.End) { Text(stringResource(R.string.navigation_plan)) }
                }
            }
            if (picked == null) {
                when (day.cover) {
                    Turn.STOP -> lead?.let { StopCover(it, model, viewModel, actions, skipping) }
                    Turn.EXAM_DAY -> day.exam?.let { ExamDayCover(it, ticks) }
                    Turn.EXAM_OVER -> ExamOverCover(model, viewModel, actions)
                    Turn.FINISHED -> FinishedCover(model, viewModel, actions)
                    Turn.REBUILD, Turn.UNKNOWN_DEFAULT_OPEN_API -> Unit
                }
                OpeningWaitLine(rememberWaitState(viewModel.pending == LearnTap.Next))
            }
            val rows =
                stage
                    ?.stops
                    .orEmpty()
                    .mapNotNull { it.toPathStop() }
                    .filter { it.key != lead?.key }
            StageRows(
                rows.map { stop ->
                    val replay = stop.lessonId?.takeIf { stop.isOver }
                    StageLesson(
                        stopTitle(stop),
                        stop.picture,
                        stop.isOver,
                        when {
                            replay != null -> ({ actions.navigate(AppRoute.Lesson(replay.toString())) })
                            stop.kind == StopKind.Lesson && stop.lessonId == null -> actions.prepare.takeIf { picked == null }
                            stop.canStart -> ({ actions.start(stop, LearnTap.Stop(stop.key)) })
                            else -> null
                        },
                    )
                },
                Modifier.padding(top = 16.dp),
            )
            if (viewModel.failed != null && viewModel.failed !is LearnTap.Mission) {
                InlineFailure(stringResource(R.string.learn_open_failed))
            }
            company?.lessonsBackAt?.let { CompanyLessonsBack(company.mark, it, Modifier.padding(top = 12.dp)) }
        }
    }
}

@Composable
private fun StopCover(
    stop: PathStop,
    model: LearnModel,
    viewModel: LearnViewModel,
    actions: LearnActions,
    skipping: Boolean,
) {
    val cover = stop.cover()
    val limit = stop.hold
    val active = stop.status == StopStatus.Active
    val waiting = stop.kind == StopKind.Lesson && stop.lessonId == null
    val busy = viewModel.pending
    val shown =
        when {
            limit != null -> {
                val words = limitWords(limit, LimitSubject.Lessons)
                val line =
                    if (limit.needsAccount) {
                        stringResource(R.string.limit_lessons_guest_line)
                    } else {
                        words.line ?: words.title.orEmpty()
                    }
                cover.copy(line = line)
            }

            waiting -> {
                val line = if (model.preparing) R.string.learn_next_preparing else R.string.learn_next_lessons
                cover.copy(line = stringResource(line))
            }

            else -> {
                cover
            }
        }
    val action =
        when {
            limit != null -> {
                val title = if (limit.needsAccount) R.string.limit_create_account else R.string.subscription_subscribe
                val route = if (limit.needsAccount) AppRoute.Login else AppRoute.Subscription
                CoverAction(stringResource(title), { actions.navigate(route) })
            }

            waiting -> {
                CoverAction(
                    if (model.preparing) cover.startLabel() else stringResource(R.string.learn_get_lessons),
                    actions.prepare,
                    busy = model.preparing || busy == LearnTap.Prepare,
                )
            }

            else -> {
                CoverAction(
                    if (active) stringResource(R.string.learn_continue_session) else cover.startLabel(),
                    { actions.start(stop, LearnTap.Next) },
                    busy == LearnTap.Next,
                    actions.canStart(),
                )
            }
        }
    val skip =
        if (stop.canSkip && (stop.kind.isLong || stop.kind == StopKind.Review)) {
            CoverAction(stringResource(R.string.learn_skip), { actions.skip(stop) }, skipping, busy == null)
        } else {
            null
        }
    LearnCover(shown, action, second = skip, progress = stop.answeredShare.takeIf { active })
}

@Composable
internal fun BackToStage(
    model: LearnModel,
    actions: LearnActions,
) {
    val number =
        model.read.learn.road
            ?.current
            ?.number
    OutlinedButton(onClick = { actions.navigate(AppRoute.Learn) }, Modifier.padding(top = 24.dp)) {
        Text(if (number != null) stringResource(R.string.learn_back_to_stage, number) else stringResource(R.string.navigation_learn))
    }
}

@Composable
private fun ExamDayCover(
    exam: com.zoonk.api.models.ExamMoment,
    ticks: LearnNoticeTicks,
) {
    var show by rememberSaveable(exam.stage) { mutableStateOf(false) }
    val title = examMomentTitle(exam)
    LearnCover(
        Cover(title, examMomentWords(exam)?.text.orEmpty(), null),
        CoverAction(stringResource(R.string.exam_see_exam), { show = true }),
    )
    if (show) TitledSheet(title, { show = false }) { ExamChecklist(exam.checklist, exam.tools, ticks.examChecklist) }
}

@Composable
private fun ExamOverCover(
    model: LearnModel,
    viewModel: LearnViewModel,
    actions: LearnActions,
) {
    val day = model.read.learn

    val busy = viewModel.examOverAnswer == model.goalId
    val result =
        if (day.exam?.resultReported == true) {
            null
        } else {
            CoverAction(
                stringResource(R.string.learn_add_result),
                { actions.navigate(AppRoute.Exam(AppRoute.Exam.Section.Result)) },
                enabled = !busy,
            )
        }
    LearnCover(
        Cover(stringResource(R.string.learn_exam_over), stringResource(R.string.learn_exam_over_line), null),
        CoverAction(stringResource(R.string.plan_keep_studying), { viewModel.keepStudying(model.goalId) }, busy = busy),
        second = result,
    )
}

@Composable
private fun FinishedCover(
    model: LearnModel,
    viewModel: LearnViewModel,
    actions: LearnActions,
) {
    val day = model.read.learn
    val offer = day.finished?.offer?.toNextLevel()
    val title =
        when (offer) {
            is NextLevel.Level -> offer.title
            is NextLevel.Aim -> stringResource(R.string.story_next_level_aim, offer.to)
            else -> stringResource(R.string.learn_plan_finished)
        }
    if (offer != null && offer !is NextLevel.Related) {
        LearnCover(
            Cover(title, stringResource(R.string.story_next_level_line), null),
            CoverAction(
                stringResource(R.string.story_next_level_keep_going),
                { viewModel.keepGoing(model.read, offer) },
                viewModel.pending == LearnTap.KeepGoing,
            ),
        )
    } else {
        Text(title, style = MaterialTheme.typography.titleLarge)
    }
    offer?.courses?.forEach { course ->
        TextButton(onClick = { actions.navigate(AppRoute.CatalogCourse(course.courseId.toString())) }) { Text(course.title) }
    }
    day.finished?.fights.orEmpty().mapNotNull { it.toPathStop() }.forEach { fight ->
        TextButton(onClick = { actions.start(fight, LearnTap.Stop(fight.key)) }) { Text(stopTitle(fight)) }
    }
}
