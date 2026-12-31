package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.feature.exam.ExamChecklist
import com.zoonk.android.feature.exam.examDayText
import com.zoonk.android.feature.exam.examMomentTitle
import com.zoonk.android.feature.session.Cover
import com.zoonk.android.feature.session.CoverAction
import com.zoonk.android.feature.session.CoverShelf
import com.zoonk.android.feature.session.LearnCover
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.OpeningWaitLine
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StageLesson
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.WaitState
import com.zoonk.android.feature.session.cover
import com.zoonk.android.feature.session.isLong
import com.zoonk.android.feature.session.learnKind
import com.zoonk.android.feature.session.rememberWaitState
import com.zoonk.android.feature.session.startLabel
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.feature.session.toNextLevel
import com.zoonk.android.feature.session.toPathStop
import com.zoonk.android.feature.stages.StageRoad
import com.zoonk.android.feature.stages.stageName
import com.zoonk.android.feature.stages.toRoad
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.comesBackLine
import com.zoonk.android.ui.components.gateSentence
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.needsAccount
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.api.models.LearnerSummaryCompany
import com.zoonk.api.models.StageCloser
import com.zoonk.api.models.LearnCover as Turn

/** No room at its sides: it ends the stage's row and, at a large text size, starts the line under a long name. */
@Composable
internal fun AllStagesLink(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    TextButton(onClick = onClick, modifier = modifier, size = ButtonSize.Small, contentPadding = PaddingValues(vertical = 4.dp)) {
        Text(stringResource(R.string.navigation_plan), Modifier.weight(1f, fill = false))
        ListRowChevron()
    }
}

/** The way to every stage stays on the name's first line, however many lines the name takes. */
@Composable
private fun StageHeader(
    onAllStages: () -> Unit,
    modifier: Modifier = Modifier,
    name: @Composable (Modifier) -> Unit,
) {
    if (LocalDensity.current.fontScale > 1.3f) {
        FlowRow(
            modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            name(Modifier.padding(end = 8.dp))
            AllStagesLink(onAllStages)
        }
    } else {
        Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            name(Modifier.weight(1f).alignByBaseline())
            AllStagesLink(onAllStages, Modifier.alignByBaseline())
        }
    }
}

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
    Column(Modifier.fillMaxWidth()) {
        if (road != null) {
            val days =
                day.countdown
                    ?.daysLeft
                    ?.toInt()
                    ?.takeIf { it > 1 }
                    ?.let { pluralStringResource(R.plurals.learn_days, it, it) }
            StageRoad(
                road.toRoad(day.goal.displayName, days),
                buddy,
                onMark = actions.navigate,
                onGoal = all,
                selectedStage = picked?.stage?.number,
                progress = day.progress,
            )
        }
        Column(Modifier.pageItem()) {
            if (road != null) {
                val wide = windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND)
                val type = MaterialTheme.typography
                StageHeader(onAllStages = all, Modifier.padding(top = if (wide) 32.dp else 16.dp, bottom = 12.dp)) { modifier ->
                    FlowRow(
                        modifier = modifier,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        itemVerticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (day.cover != Turn.EXAM_OVER || picked != null) {
                            val title = stage?.title ?: day.goal.displayName
                            WholeWordsText(
                                title,
                                modifier = Modifier.semantics { heading() },
                                style = if (wide) type.titleLarge else type.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                            )
                            stage?.subject?.let { Eyebrow(it) }
                        }
                    }
                }
            }
            val rows =
                stage
                    ?.stops
                    .orEmpty()
                    .mapNotNull { it.toPathStop() }
                    .filter { it.key != lead?.key }
                    .sortedBy { it.isLearned }
                    .map { stop ->
                        val replay = stop.lessonId?.takeIf { stop.isLearned }
                        StageLesson(
                            stopTitle(stop),
                            stop.picture,
                            stop.isLearned,
                            kind = stop.kind.learnKind,
                            busy = viewModel.pending == LearnTap.Stop(stop.key),
                            onClick =
                                when {
                                    replay != null -> ({ actions.navigate(AppRoute.Lesson(replay.toString())) })
                                    stop.kind == StopKind.Lesson && stop.lessonId == null -> actions.prepare.takeIf { picked == null }
                                    stop.canStart -> ({ actions.start(stop, LearnTap.Stop(stop.key)) })
                                    else -> null
                                },
                            known = stop.status == StopStatus.Known,
                        )
                    }
            val closer =
                stage?.closer?.takeIf { it.state == StageCloser.State.SKIPPED }?.let { closer ->
                    val kind =
                        when (closer.kind) {
                            StageCloser.Kind.CALL -> StopKind.Call
                            StageCloser.Kind.TRICKSTER -> StopKind.Trickster
                            StageCloser.Kind.UNKNOWN_DEFAULT_OPEN_API -> null
                        }
                    kind?.let { PathStop(closer.stopKey, it, StopStatus.Skipped, planItemId = closer.planItemId) }
                }
            val lessons = rows + listOfNotNull(closer?.let { closerLesson(it, viewModel, actions) })
            val wait = rememberWaitState(viewModel.pending is LearnTap.Next)
            when {
                picked != null -> CoverShelf(lessons)
                day.cover == Turn.STOP -> {
                    lead?.let {
                        val askedOften = it.kind == StopKind.Lesson && stage?.askedOften == true
                        CoverShelf(lessons) { StopCover(it, model, viewModel, actions, skipping, wait, askedOften) }
                    }
                }

                day.cover == Turn.EXAM_DAY -> day.exam?.let { CoverShelf(lessons) { ExamDayCover(it, ticks, actions) } }
                day.cover == Turn.EXAM_OVER -> CoverShelf(lessons) { ExamOverCover(model, viewModel, actions) }
                day.cover == Turn.FINISHED -> Finished(model, viewModel, actions, skipping, wait)
                day.cover == Turn.REBUILD -> CoverShelf(lessons) { RebuildCover(model.read, viewModel, actions) }
            }
            val failure = viewModel.failed
            if (failure is LearnTap.Stop || failure == LearnTap.Prepare || failure == LearnTap.KeepGoing) {
                InlineFailure(stringResource(R.string.learn_open_failed), Modifier.revealWhenShown().padding(top = 8.dp))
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
    wait: WaitState,
    askedOften: Boolean = false,
) {
    val cover = stop.cover()
    val limit = stop.hold
    val active = stop.status == StopStatus.Active
    val waiting = stop.kind == StopKind.Lesson && stop.lessonId == null
    val busy = viewModel.pending
    val tap = LearnTap.Next(stop.key)
    val failed = viewModel.failed == tap
    val shown =
        when {
            limit != null -> {
                val words = limitWords(limit, LimitSubject.Lessons)
                val line =
                    if (limit.needsAccount) {
                        stringResource(R.string.limit_lessons_guest_line)
                    } else {
                        gateSentence(words.title.orEmpty(), if (words.opened) null else comesBackLine(limit, mentionSubscription = false))
                    }
                cover.copy(line = line)
            }

            waiting -> {
                cover.copy(
                    title = stringResource(R.string.learn_next_lessons),
                    line = if (model.preparing) stringResource(R.string.learn_next_preparing) else "",
                )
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
                    stringResource(R.string.learn_get_lessons),
                    actions.prepare,
                    busy = model.preparing || busy == LearnTap.Prepare,
                )
            }

            else -> {
                CoverAction(
                    if (active) stringResource(R.string.learn_continue_session) else cover.startLabel(),
                    { actions.start(stop, tap) },
                    busy == tap,
                    actions.canStart(),
                )
            }
        }
    // What takes a while, what the learner may not want now, and a topic they've shown they know.
    val skip =
        if (stop.canSkip && (stop.kind.isLong || stop.kind == StopKind.Review || stop.canSkipTopic || failed)) {
            val label = if (stop.canSkipTopic) R.string.learn_skip_topic else R.string.learn_skip
            CoverAction(stringResource(label), { actions.skip(stop) }, skipping, busy == null)
        } else {
            null
        }
    LearnCover(
        shown,
        action,
        second = skip,
        progress = stop.answeredShare.takeIf { active && it > 0 },
        askedOften = askedOften && limit == null,
    ) {
        OpeningWaitLine(wait)
        if (failed && !skipping) InlineFailure(stringResource(R.string.learn_open_failed), Modifier.revealWhenShown().padding(top = 8.dp))
    }
}

/** Back to the learner's own stage, and "Add back" on one that left the plan as known. */
@Composable
internal fun StageWaysOn(
    model: LearnModel,
    viewModel: LearnViewModel,
    actions: LearnActions,
) {
    val known =
        model.picked
            ?.stage
            ?.takeIf { it.known == true }
            ?.stops
            ?.firstNotNullOfOrNull { stop -> stop.toPathStop()?.takeIf { it.status == StopStatus.Known } }

    Column(Modifier.pageItem().padding(top = 24.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            BackToStage(model, actions)
            if (known != null) {
                val adding = viewModel.pending == LearnTap.AddBack
                OutlinedButton(onClick = { viewModel.addBack(model.read, known.key) }, busy = adding, enabled = viewModel.pending == null) {
                    Text(stringResource(R.string.plan_add_back))
                }
            }
        }
        if (viewModel.failed == LearnTap.AddBack) {
            InlineFailure(stringResource(R.string.learn_save_failed), Modifier.revealWhenShown().padding(top = 8.dp))
        }
    }
}

@Composable
private fun BackToStage(
    model: LearnModel,
    actions: LearnActions,
) {
    val number =
        model.read.learn.road
            ?.current
            ?.number
    OutlinedButton(onClick = { actions.navigate(AppRoute.Learn) }, leadingIcon = { ButtonIcon(R.drawable.ic_chevron_left) }) {
        Text(
            if (number != null) {
                stringResource(R.string.learn_back_to_stage, number)
            } else {
                stringResource(R.string.learn_back_to_page, stringResource(R.string.navigation_learn))
            },
        )
    }
}

@Composable
private fun ExamDayCover(
    exam: com.zoonk.api.models.ExamMoment,
    ticks: LearnNoticeTicks,
    actions: LearnActions,
) {
    var show by rememberSaveable(exam.stage) { mutableStateOf(false) }
    val title = examMomentTitle(exam)
    val viewExam = { actions.navigate(AppRoute.Exam()) }
    val checklist = exam.checklist.isNotEmpty()
    LearnCover(
        Cover(title, exam.day?.let { examDayText(it) }.orEmpty(), null),
        if (checklist) {
            CoverAction(stringResource(R.string.exam_see_checklist), { show = true })
        } else {
            CoverAction(stringResource(R.string.exam_see_exam), viewExam)
        },
    )
    if (show && checklist) {
        TitledSheet(title, { show = false }, footer = {
            Button(onClick = {
                show = false
                viewExam()
            }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.exam_see_exam)) }
        }) { ExamChecklist(exam.checklist, exam.tools, ticks.examChecklist) }
    }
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
        Cover(
            stringResource(R.string.learn_exam_over),
            stringResource(
                if (result ==
                    null
                ) {
                    R.string.learn_exam_reported_line
                } else {
                    R.string.learn_exam_over_line
                },
            ),
            null,
        ),
        CoverAction(stringResource(R.string.plan_keep_studying), { viewModel.keepStudying(model.goalId) }, busy = busy),
        second = result,
    )
}

/** A finished goal: its next level with the fights still to win, or what's left to do in it. */
@Composable
private fun Finished(
    model: LearnModel,
    viewModel: LearnViewModel,
    actions: LearnActions,
    skipping: Boolean,
    wait: WaitState,
) {
    val finished = model.learn.finished
    val offer = finished?.offer?.toNextLevel()
    val next = offer?.takeUnless { it is NextLevel.Related }
    val fights = finished?.fights.orEmpty().mapNotNull { it.toPathStop() }
    val first = fights.firstOrNull()?.takeIf { next == null }
    val newGoal = CoverAction(stringResource(R.string.gate_start_goal), { actions.navigate(AppRoute.StartGoal()) })
    CoverShelf(fights.filter { it != first }.map { closerLesson(it, viewModel, actions) }) {
        when {
            next != null -> {
                val title =
                    if (next is NextLevel.Aim) {
                        stringResource(
                            R.string.story_next_level_aim,
                            next.to,
                        )
                    } else {
                        stringResource(R.string.story_next_level)
                    }
                LearnCover(
                    Cover(title, stringResource(R.string.story_next_level_line), null),
                    CoverAction(
                        stringResource(R.string.story_next_level_keep_going),
                        { viewModel.keepGoing(model.read, next) },
                        viewModel.pending == LearnTap.KeepGoing,
                    ),
                )
            }

            first != null -> {
                StopCover(first, model, viewModel, actions, skipping, wait)
            }

            else -> {
                LearnCover(Cover(stringResource(R.string.learn_plan_finished), "", null), newGoal)
            }
        }
    }
    if (first != null) {
        OutlinedButton(onClick = newGoal.onClick, Modifier.padding(top = 16.dp), size = ButtonSize.Large) { Text(newGoal.label) }
    }
    offer?.courses?.forEach { course ->
        TextButton(onClick = { actions.navigate(AppRoute.CatalogCourse(course.courseId.toString())) }) { Text(course.title) }
    }
}

/** A fight or a call the learner passed over, or lost, stays theirs to play. */
@Composable
private fun closerLesson(
    stop: PathStop,
    viewModel: LearnViewModel,
    actions: LearnActions,
): StageLesson {
    val tap = LearnTap.Stop(stop.key)
    return StageLesson(
        stopTitle(stop),
        picture = null,
        done = false,
        kind = stop.kind.learnKind,
        detail = stop.stage?.let { stageName(it.toLong()) },
        busy = viewModel.pending == tap,
        onClick = { actions.start(stop, tap) },
    )
}
