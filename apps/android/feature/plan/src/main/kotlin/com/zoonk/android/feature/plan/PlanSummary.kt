package com.zoonk.android.feature.plan

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.language.LevelValue
import com.zoonk.android.feature.today.StandingRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.MonthReadout
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPlacementTest
import kotlinx.datetime.toJavaLocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.min
import com.zoonk.android.feature.today.Standing as StandingMark

private enum class SummarySheet { Standing, Schedule }

/**
 * Main's `PlanSummary`, the Plan's top: how far and until when as two readouts over the phases meter, and where the
 * learner stands as one row. Each opens what it sums up; for an exam, [onOpenPath] makes the meter the door to its
 * path. [suggestion] is what the plan suggests now, above where the learner stands.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PlanSummary(
    page: PlanPageState,
    standing: Standing?,
    links: PlanLinks,
    modifier: Modifier = Modifier,
    onAdjust: (() -> Unit)? = null,
    onAudience: (() -> Unit)? = null,
    onOpenPath: (() -> Unit)? = null,
    suggestion: (@Composable () -> Unit)? = null,
) {
    var open by rememberSaveable { mutableStateOf<SummarySheet?>(null) }
    // A paused goal says so even before its plan has anything to pace.
    val pace = page.plan.status?.pace ?: Pace.OnTrack.takeIf { page.isPaused }

    Column(modifier.fillMaxWidth()) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = if (standing == null) Arrangement.End else Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            standing?.let { StandingReadout(page, it) { open = SummarySheet.Standing } }
            PlanEndReadout(page.plan, page.finish, page.isExam, page.isPaused)
        }
        if (!page.isPaused) PlanMeter(page, onOpenPath)
        suggestion?.let { Box(Modifier.padding(top = 16.dp)) { it() } }
        pace?.let { PlanStanding(page, it, Modifier.padding(top = 16.dp)) { open = SummarySheet.Schedule } }
        onAudience?.let { opens ->
            if (pace != null && page.goal.audience
                    ?.built
                    ?.value == "practitioner"
            ) {
                HorizontalDivider()
            }
            PlanAudienceRow(page.goal.audience, opens, Modifier.bleed(LIST_ITEM_INSET))
        }
    }

    when (open) {
        SummarySheet.Standing -> {
            if (standing != null) {
                DetailsSheet(standingTitle(standing), onDismiss = { open = null }) {
                    when (standing) {
                        is Standing.Language -> LanguageDetails(standing, links)
                        else -> PreparationDetails(standing, links)
                    }
                }
            }
        }

        SummarySheet.Schedule -> {
            if (pace != null) {
                DetailsSheet(stringResource(R.string.plan_your_pace), onDismiss = { open = null }) {
                    PaceDetails(
                        page = page,
                        pace = pace,
                        links = links,
                        onAdjust =
                            onAdjust?.let {
                                {
                                    open = null
                                    it()
                                }
                            },
                    )
                }
            }
        }

        null -> {}
    }
}

@Composable
fun planReadoutStyle() = MaterialTheme.typography.displaySmall

@Composable
private fun StandingReadout(
    page: PlanPageState,
    standing: Standing,
    onOpen: () -> Unit,
) {
    val locale = currentLocale()
    val style = planReadoutStyle()

    Box(
        Modifier
            .clip(MaterialTheme.shapes.small)
            .clickable(onClickLabel = standingTitle(standing), role = Role.Button, onClick = onOpen),
    ) {
        when (standing) {
            is Standing.Preparation -> {
                val share = formatPercent(standing.progress.preparation?.value ?: 0.0, locale)
                Readout(stringResource(R.string.plan_readout_prepared, share), style = style)
            }

            is Standing.Progress -> {
                val share = if (standing.total > 0) min(1.0, standing.done.toDouble() / standing.total) else 0.0
                Readout(stringResource(R.string.plan_readout_done, formatProgressShare(share, locale)), style = style)
            }

            is Standing.Language -> {
                val result = (page.plan.placementTest as? PlanPlacementTest.PlanPlacementTestLanguageValue)?.value?.result
                val ranges = result?.let { levelRangeFacts(it.ranges) }.orEmpty()
                val level = standing.progress.level
                if (ranges.isNotEmpty()) {
                    Text(ranges.joinToString(" · "), style = MaterialTheme.typography.headlineSmall)
                } else {
                    LevelValue(level?.label ?: stringResource(R.string.plan_not_yet), level?.target, style)
                }
            }
        }
    }
}

/**
 * Main's `RevealReadouts`: [time] and where a plan just built ends, over its phases, as the Plan's own top draws them.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PlanTopReadouts(
    plan: Plan,
    isExam: Boolean,
    end: (@Composable () -> Unit)? = null,
    time: @Composable () -> Unit,
) {
    Column(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Bottom) {
            FlowRow(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(8.dp),
                itemVerticalAlignment = Alignment.Bottom,
            ) {
                time()
                PlanEndReadout(plan, plan.finish(if (isExam) LearnerSummaryGoal.Kind.EXAM else LearnerSummaryGoal.Kind.LEARN), isExam)
            }
            end?.invoke()
        }
        plan.roadmapPhases.takeIf { it.isNotEmpty() }?.let { PhasesMeter(it, Modifier.padding(top = 12.dp).fillMaxWidth()) }
    }
}

/**
 * Until when: the days left to a date the learner or the exam set, else the month the plan finishes. A step under the
 * readout at the meter's start, so that one is read first.
 */
@Composable
private fun PlanEndReadout(
    plan: Plan,
    finish: PlanEnd?,
    isExam: Boolean,
    isPaused: Boolean = false,
) {
    val style = MaterialTheme.typography.headlineSmall
    val days = readoutDaysLeft(plan, isExam, isPaused)

    val countdown = goalCountdown(days, plan.schedule.targetDateEstimated)

    if (countdown != null) {
        Readout(
            countdown.text,
            modifier = Modifier.clearAndSetSemantics { contentDescription = countdown.spoken },
            style = style,
        )
        return
    }

    finish ?: return
    val locale = currentLocale()
    val month = formatDate(finish.date, locale, DateStyle.MonthShort)
    val year = formatPlanDate(finish.date, finish.date, locale, year = true)
    val spoken = "${stringResource(R.string.plan_roadmap_you_finish)} $month"

    Row(
        Modifier.clearAndSetSemantics { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painterResource(R.drawable.ic_flag),
            contentDescription = null,
            modifier = Modifier.size(flagSize()),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        MonthReadout(month, year, formatDate(finish.date, locale, DateStyle.MonthShortAlone), style = style)
    }
}

/** The days the Plan's readout counts down: to a date the learner or the exam set, never to an estimated one of the learner's. */
private fun readoutDaysLeft(
    plan: Plan,
    isExam: Boolean,
    isPaused: Boolean,
): Int? {
    val schedule = plan.schedule
    if (!isExam && schedule.targetDateEstimated) return null
    return schedule.targetDate
        ?.let { ChronoUnit.DAYS.between(plan.today, it.toJavaLocalDate()).toInt() }
        ?.takeIf { it >= 0 && !(isPaused && !isExam) }
}

/**
 * The phases as one meter, each as wide as its days. For an exam it's the door to the whole path, named over the bar
 * (the phase and the day it ends by, flagged as the path's end) so it isn't read as the "% prepared" above it. The
 * readout gives the days and the flag the date; a finish the readout already shows as its month isn't said twice.
 */
@Composable
private fun PlanMeter(
    page: PlanPageState,
    onOpen: (() -> Unit)?,
) {
    val phases = page.plan.roadmapPhases
    if (phases.isEmpty()) return

    if (onOpen == null) {
        PhasesMeter(phases, Modifier.padding(top = 12.dp).fillMaxWidth())
        return
    }

    val current = phases.indexOfFirst { it.state == PlanPhase.State.CURRENT }.takeIf { it >= 0 }
    val locale = currentLocale()

    Column(
        Modifier
            .padding(top = 4.dp)
            .bleed(LIST_ITEM_INSET)
            .clip(MaterialTheme.shapes.medium)
            .clickable(onClickLabel = stringResource(R.string.plan_your_path), role = Role.Button, onClick = onOpen)
            .heightIn(min = 48.dp)
            .padding(horizontal = LIST_ITEM_INSET, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                current
                    ?.let { index ->
                        stringResource(
                            R.string.plan_meter_phase,
                            formatNumber((index + 1).toDouble(), locale),
                            formatNumber(phases.size.toDouble(), locale),
                            phaseRowName(phases[index], page.mocksRequirePlus),
                        )
                    }.orEmpty(),
                Modifier.weight(1f),
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Medium,
            )
            page.finish?.takeIf { readoutDaysLeft(page.plan, page.isExam, page.isPaused) != null }?.let {
                val day = formatDate(it.date, locale, if (it.month) DateStyle.MonthShort else DateStyle.Short)
                val date = if (it.estimate) stringResource(R.string.plan_date_estimate, day) else day
                val said = if (it.estimate) stringResource(R.string.plan_date_estimate_spoken, day) else day
                val label = if (page.isExam) R.string.plan_exam_day else R.string.plan_effect_row_end_date
                val spoken = "${stringResource(label)} $said"
                Row(
                    Modifier.clearAndSetSemantics { contentDescription = spoken },
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        painterResource(R.drawable.ic_flag),
                        contentDescription = null,
                        modifier = Modifier.size(flagSize()),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(date, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
                }
            }
            ListRowChevron()
        }
        PhasesMeter(phases, Modifier.fillMaxWidth())
    }
}

/** Where the learner stands against the plan's dates, over this week's rings; it opens the schedule. */
@Composable
private fun PlanStanding(
    page: PlanPageState,
    pace: Pace,
    modifier: Modifier,
    onOpen: () -> Unit,
) {
    val paused = page.isPaused && pace !is Pace.PastDate && pace !is Pace.Finished && pace !is Pace.ChallengesLeft
    val mark =
        when {
            paused -> StandingMark.OnTrack
            pace is Pace.Ahead -> StandingMark.Ahead
            pace is Pace.Behind || pace is Pace.NeedsAdjusting || pace is Pace.PastDate -> StandingMark.Behind
            else -> StandingMark.OnTrack
        }
    val days =
        page.plan.week.days
            .map { it.study }
    val weekDate = days.firstOrNull { it.isToday }?.date ?: page.plan.week.startDate

    StandingRow(
        title = if (paused) stringResource(R.string.plan_pace_value_paused) else paceText(pace),
        standing = mark,
        days = days,
        weekDate = weekDate,
        onClick = onOpen,
        modifier = modifier.bleed(LIST_ITEM_INSET),
    )
}

/** The flag beside a date grows with the date's text, so it stays readable at a large font. */
@Composable
private fun flagSize(): Dp = with(LocalDensity.current) { 14.sp.toDp() }
