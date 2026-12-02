package com.zoonk.android.feature.session

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.story.LocalStoryHost
import com.zoonk.android.feature.story.StageBrainPower
import com.zoonk.android.feature.today.WeekDayRing
import com.zoonk.android.feature.today.weekDayStatus
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.StageAlign
import com.zoonk.android.ui.components.StageChip
import com.zoonk.android.ui.components.StageGainMeter
import com.zoonk.android.ui.components.StageKicker
import com.zoonk.android.ui.components.StageLabel
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageReadout
import com.zoonk.android.ui.components.StageReadouts
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StepBackButton
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.components.taskOption
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.StudySessionSummary
import com.zoonk.api.models.StudyWeekDay
import com.zoonk.api.models.TodayGoal
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate
import kotlin.math.ceil
import kotlin.math.roundToInt

/** What the day's end needs beyond the summary: the goal's kind, whether a guest studied, and the learner's day and week. */
internal class SummaryFacts(
    val goalKind: TodayGoal.Kind?,
    val guest: Boolean,
    val localDate: LocalDate,
    val week: List<StudyWeekDay>,
)

internal class SummaryActions(
    val seeMistakes: () -> Unit,
    val signUp: () -> Unit,
    val finish: () -> Unit,
)

private enum class DayScreen(
    val event: String,
) {
    Done("dayDone"),
    Goal("dayGoal"),
    Tomorrow("dayTomorrow"),
}

/** The goal's own number, when today moved it up and both ends can be compared. Shares are 0 to 1. */
private class GoalRise(
    val exam: Boolean,
    val before: Double,
    val gained: Double,
    val points: Int,
)

private fun goalRise(
    summary: StudySessionSummary,
    kind: TodayGoal.Kind?,
): GoalRise? {
    if (kind == TodayGoal.Kind.LANGUAGE) return null
    val exam = kind == TodayGoal.Kind.EXAM
    val after = (if (exam) summary.preparation.after else summary.progress.after) ?: return null
    val before = (if (exam) summary.preparation.before else summary.progress.before) ?: return null
    val points = (after * PERCENT).roundToInt() - (before * PERCENT).roundToInt()
    if (points <= 0) return null
    return GoalRise(exam, before, after - before, points)
}

/**
 * Main's `DayEnd`, in Up next's place after the day's last task: Done for today, the goal's number when today raised it,
 * then Tomorrow with the reminder. A [firstVisit] plays each screen once, as Continue opens it, and reports it; going back,
 * or any later visit, shows it still and silent. The last screen there is owns Finish.
 */
@Composable
internal fun DayEnd(
    summary: StudySessionSummary,
    facts: SummaryFacts,
    firstVisit: Boolean,
    actions: SummaryActions,
    reminder: (@Composable () -> Unit)?,
) {
    val host = LocalStoryHost.current
    val soundsOn = host.soundsOn()
    val view = LocalView.current
    val tracker = LocalEventTracker.current
    val rise = remember(summary, facts.goalKind) { goalRise(summary, facts.goalKind) }
    val screens =
        buildList {
            add(DayScreen.Done)
            if (rise != null) add(DayScreen.Goal)
            if (summary.tomorrow != null || reminder != null) add(DayScreen.Tomorrow)
        }

    var index by rememberSaveable { mutableIntStateOf(0) }
    var furthest by rememberSaveable { mutableIntStateOf(0) }
    var fresh by rememberSaveable { mutableStateOf(firstVisit) }
    var drawn by rememberSaveable { mutableIntStateOf(NONE) }
    val restored = remember { drawn != NONE }
    val shown = index.coerceAtMost(screens.lastIndex)
    val screen = screens[shown]
    val last = shown == screens.lastIndex

    fun report(at: Int) {
        tracker.track(AnalyticsEvent.StoryScreenShown(screens.size, at + 1, screens[at].event))
    }

    fun go(next: Int) {
        val isNew = firstVisit && next > furthest
        if (isNew) {
            furthest = next
            report(next)
        }
        fresh = isNew
        index = next
    }

    LaunchedEffect(Unit) {
        if (!firstVisit || restored) return@LaunchedEffect
        report(0)
        host.sounds?.play(SoundCue.Day, view, silent = !soundsOn)
    }

    val arrives = remember(shown, fresh) { fresh && drawn != shown }
    SideEffect { drawn = shown }
    BackHandler(enabled = shown > 0) { go(shown - 1) }

    TaskScaffold(
        onClose = actions.finish,
        title = { if (screens.size > 1) StepDots(screens.size, shown) },
        bottomBar = {
            TaskActionBar {
                TaskActions(back = { StepBackButton(onClick = { go(shown - 1) }, enabled = shown > 0) }) { main ->
                    if (last && summary.mistakesSaved > 0) {
                        OutlinedButton(onClick = actions.seeMistakes) { Text(stringResource(R.string.session_summary_see_mistakes)) }
                    }
                    if (last) {
                        Button(onClick = actions.finish, modifier = main) { Text(stringResource(R.string.session_summary_finish)) }
                    } else {
                        Button(onClick = { go(shown + 1) }, modifier = main) { Text(stringResource(R.string.steps_continue)) }
                    }
                }
                if (last && facts.guest) SavePlanNote(actions.signUp)
            }
        },
    ) { padding ->
        CelebrationScope(play = arrives) {
            key(screen) {
                Stage(Modifier.padding(padding), align = if (screen == DayScreen.Tomorrow) StageAlign.Start else StageAlign.Center) {
                    when (screen) {
                        DayScreen.Done -> DoneForToday(summary, facts, arrives)
                        DayScreen.Goal -> rise?.let { GoalNumber(it, arrives) }
                        DayScreen.Tomorrow -> Tomorrow(summary.tomorrow?.title, reminder)
                    }
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.DoneForToday(
    summary: StudySessionSummary,
    facts: SummaryFacts,
    arrives: Boolean,
) {
    if (facts.week.isNotEmpty()) StageObject { StageWeek(facts.week, facts.localDate, facts.goalKind == TodayGoal.Kind.EXAM, arrives) }
    StageTitle(stringResource(R.string.session_day_done_today))
    DayReadouts(summary)
}

@Composable
private fun DayReadouts(summary: StudySessionSummary) {
    StageReadouts {
        StageReadout(stringResource(R.string.session_day_studied)) {
            Readout(
                formatDuration(summary.minutes.coerceAtLeast(1) * SECONDS_PER_MINUTE, currentLocale()),
                style = MaterialTheme.typography.displaySmall,
            )
        }
        StageBrainPower(summary.brainPower)
    }
}

/**
 * Main's `StageWeek`: the week as the screen's object, seven rings across the column, today's the large filled one once its
 * list is done. [arrives] settles today's in, once.
 */
@Composable
private fun StageWeek(
    days: List<StudyWeekDay>,
    localDate: LocalDate,
    exam: Boolean,
    arrives: Boolean,
) {
    val locale = currentLocale()
    val names = weekdayNames(locale)
    val short = stageIsShort()
    val todaySize = if (short) 40.dp else 56.dp
    val daySize = if (short) 24.dp else 36.dp

    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
        days.forEach { day ->
            val date = day.date.toJavaLocalDate()
            val status = weekDayStatus(day, localDate, exam)
            Column(
                Modifier.semantics(mergeDescendants = true) { contentDescription = "${names.full.getValue(date.dayOfWeek)}: $status" },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Box(Modifier.height(todaySize), contentAlignment = Alignment.Center) {
                    if (day.isToday && day.hitGoal) {
                        TodayDone(todaySize, arrives)
                    } else {
                        WeekDayRing(day, localDate, size = if (day.isToday) todaySize else daySize)
                    }
                }
                Text(
                    names.narrow.getValue(date.dayOfWeek),
                    Modifier.clearAndSetSemantics {},
                    color = if (day.isToday) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
    }
}

@Composable
private fun TodayDone(
    size: Dp,
    arrives: Boolean,
) {
    val success = MaterialTheme.colorScheme.tertiary
    val scale = remember { Animatable(if (arrives) SETTLE_FROM else 1f) }
    LaunchedEffect(arrives) { if (arrives) scale.animateTo(1f, tween(SETTLE_MILLIS, easing = ZoonkMotion.EaseSpring)) }

    Box(
        Modifier
            .size(size)
            .scale(scale.value)
            .drawBehind { drawCircle(success.copy(alpha = HALO_ALPHA), radius = this.size.minDimension / 2 + 7.dp.toPx()) }
            .background(success, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Icon(painterResource(R.drawable.ic_check), null, Modifier.size(size / 2), tint = MaterialTheme.colorScheme.surface)
    }
}

@Composable
private fun ColumnScope.GoalNumber(
    rise: GoalRise,
    arrives: Boolean,
) {
    val locale = currentLocale()
    val short = stageIsShort()
    val number = formatPercent(rise.before + rise.gained, locale)
    val big =
        MaterialTheme.typography.displayLarge
            .withTabularFigures()
            .copy(fontSize = if (short) 56.sp else 88.sp)
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    StageObject {
        Column(
            Modifier.fillMaxWidth().padding(bottom = if (short) 0.dp else 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(if (short) 16.dp else 32.dp),
        ) {
            Text(
                buildAnnotatedString {
                    number.forEach { char ->
                        if (char ==
                            '%'
                        ) {
                            withStyle(SpanStyle(color = muted, fontSize = big.fontSize * PERCENT_SIGN)) { append(char) }
                        } else {
                            append(char)
                        }
                    }
                },
                style = big,
                textAlign = TextAlign.Center,
            )
            StageGainMeter(rise.before.toFloat(), rise.gained.toFloat(), arrives)
        }
    }
    StageTitle(stringResource(if (rise.exam) R.string.session_summary_preparation else R.string.session_summary_progress))
    StageLabel {
        val success = MaterialTheme.colorScheme.onTertiaryContainer
        Icon(painterResource(R.drawable.ic_arrow_upward), null, Modifier.size(20.dp), tint = success)
        Text(
            stringResource(R.string.session_day_points_today, formatNumber(rise.points.toDouble(), locale)),
            color = success,
            style = MaterialTheme.typography.titleMedium.withTabularFigures(),
        )
    }
}

@Composable
private fun ColumnScope.Tomorrow(
    title: String?,
    reminder: (@Composable () -> Unit)?,
) {
    val tomorrow = stringResource(R.string.session_summary_tomorrow)
    val fade = MaterialTheme.colorScheme.surfaceContainerHighest
    StageObject {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            StopsLine(
                stops = listOf(LineStop(LearnKind.Lesson, done = false)),
                next = 0,
                label = tomorrow,
                modifier = Modifier.width(80.dp),
                state = NextStopState.Later,
            )
            Box(Modifier.weight(1f).height(2.dp).background(Brush.horizontalGradient(listOf(fade, fade.copy(alpha = 0f)))))
        }
    }
    if (title != null) StageKicker(chip = tomorrow, detail = null)
    StageTitle(title ?: tomorrow)
    reminder?.let { Box(Modifier.padding(top = 32.dp)) { it() } }
}

/**
 * Main's `DayStopped`, one screen: the day's line with what's left, how long is left over the title, and what today added
 * so far. Continue goes on with the day; Finish is the quiet one.
 */
@Composable
internal fun DayStopped(
    summary: StudySessionSummary,
    day: DayView,
    keepGoing: () -> Unit,
    busy: Boolean,
    failed: Boolean,
    finish: () -> Unit,
) {
    val tracker = LocalEventTracker.current
    var reported by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (reported) return@LaunchedEffect
        reported = true
        tracker.track(AnalyticsEvent.StoryScreenShown(1, 1, "dayStopped"))
    }
    val left = ceil(day.minutes.left).toInt()

    TaskScaffold(
        onClose = finish,
        note = if (failed) ({ Text(stringResource(R.string.today_open_failed), color = MaterialTheme.colorScheme.error) }) else null,
        bottomBar = {
            TaskActionBar {
                TaskActions { main ->
                    OutlinedButton(onClick = finish) { Text(stringResource(R.string.session_summary_finish)) }
                    Button(onClick = keepGoing, modifier = main, busy = busy) { Text(stringResource(R.string.steps_continue)) }
                }
            }
        },
    ) { padding ->
        Stage(Modifier.padding(padding), align = StageAlign.Start) {
            if (day.steps.isNotEmpty()) UpNextLine(day.steps, day.nextPosition, NextStopState.Ready)
            if (left >
                0
            ) {
                StageKicker(chip = null, detail = stringResource(R.string.session_day_time_left, formatMinutes(left, currentLocale())))
            }
            StageTitle(stringResource(R.string.session_summary_done_for_now))
            DayReadouts(summary)
        }
    }
}

/** Main's `SavePlanNote`: a guest's way to keep the plan, under the day's last screen. */
@Composable
private fun SavePlanNote(signUp: () -> Unit) {
    FlowRow(
        modifier = Modifier.taskOption(),
        horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            stringResource(R.string.session_summary_save_note),
            Modifier.align(Alignment.CenterVertically),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.bodySmall,
        )
        TextButton(onClick = signUp) { Text(stringResource(R.string.session_summary_create_account)) }
    }
}

private const val NONE = -1
private const val PERCENT = 100
private const val PERCENT_SIGN = 0.34f
private const val SECONDS_PER_MINUTE = 60L
private const val SETTLE_FROM = 0.6f
private const val SETTLE_MILLIS = 650
private const val HALO_ALPHA = 0.18f
