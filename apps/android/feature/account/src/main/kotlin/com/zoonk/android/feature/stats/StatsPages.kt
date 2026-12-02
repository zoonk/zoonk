package com.zoonk.android.feature.stats

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.BatterySize
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.BeltMark
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ChartInspector
import com.zoonk.android.ui.components.ChartTooltip
import com.zoonk.android.ui.components.ChartTooltipArea
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.EnergyBattery
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LevelBelt
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatTile
import com.zoonk.android.ui.components.StatTiles
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.WeekGrid
import com.zoonk.android.ui.components.WeekGridDay
import com.zoonk.android.ui.components.WeekGridSize
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.components.glyphInk
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatHourRange
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CurrentUserActivityResponseActivity
import com.zoonk.api.models.CurrentUserActivityResponseActivityDaysInner
import com.zoonk.api.models.CurrentUserEnergyResponseEnergyDaysInner
import com.zoonk.api.models.CurrentUserProgressResponse
import com.zoonk.api.models.CurrentUserProgressResponseLevel
import com.zoonk.api.models.CurrentUserScorePatternsResponsePatterns
import com.zoonk.api.models.CurrentUserScoreResponseScore
import com.zoonk.api.models.ScorePatternVerdict
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.DayOfWeek
import java.util.Locale

/** Whole, as main shows Energy now and the patterns. */
private fun percent(
    value: Double,
    locale: Locale,
) = formatPercent(value / PERCENT, locale)

/** Main's `formatMetricPercent`, for scores and averages: "66.7%", "67%". */
internal fun metricPercent(
    value: Double,
    locale: Locale,
) = formatPercent(value / PERCENT, locale, maximumFractionDigits = 1)

private fun whole(
    value: Long,
    locale: Locale,
) = formatNumber(value.toDouble(), locale, maximumFractionDigits = 0)

/** A read the overview shows beside its own: a wheel while nothing is cached, and a retry when it failed. */
@Composable
private fun <T : Any> Beside(
    resource: Resource<T>,
    content: @Composable (T?) -> Unit,
) {
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    when (val shown = state) {
        LoadState.Idle, LoadState.Loading -> {
            Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(Modifier.size(24.dp))
            }
        }

        is LoadState.Failed -> {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(R.string.stats_part_failed),
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.bodyMedium,
                )
                LoadFailureRetry(onRetry = { scope.launch { resource.refresh() } }, inBar = false)
            }
        }

        else -> {
            content(shown.value)
        }
    }
}

// Overview

@Composable
internal fun StatsOverview(context: StatsContext) {
    val progress =
        context.stats.progress
            .collectShown()
            .value.value
    val studied = progress.studied()

    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        Beside(context.stats.activity) { activity ->
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                DaysStudied(activity?.learningDays ?: 0)
                activity?.let { ActivityCalendar(it, context.inspector) }
            }
        }

        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            LevelRow(progress?.level) { context.open(StatsPage.Level) }
            ListDivider()
            EnergyRow(progress?.energy?.currentEnergy?.takeIf { studied }) { context.open(StatsPage.Energy) }
            ListDivider()
            RightAnswersRow(progress?.score?.score) { context.open(StatsPage.Score) }
            ListDivider()
            Beside(context.stats.patterns) { patterns -> BestDayRow(patterns) { context.open(StatsPage.Patterns) } }
        }
    }
}

/** Main's: any study day or a level counts, so a learner who has studied sees their stats. */
internal fun CurrentUserProgressResponse?.studied(): Boolean = this != null && (activity.learningDays > 0 || level != null)

@Composable
private fun DaysStudied(days: Long) {
    Readout(
        pluralStringResource(R.plurals.stats_days_studied_count, days.toInt(), whole(days, currentLocale())),
        style = MaterialTheme.typography.displaySmall,
    )
}

/**
 * Main's `StatRow`: a stat's mark, its name, its fact drawn small and its value, opening its page.
 * A mark that already draws the fact, such as the Energy battery, needs no [drawing].
 */
@Composable
private fun StatRow(
    title: String,
    value: String?,
    onClick: () -> Unit,
    mark: @Composable () -> Unit,
    drawing: (@Composable () -> Unit)? = null,
) {
    ListRow(
        headline = { Text(title) },
        onClick = onClick,
        leading = { Box(Modifier.width(STAT_MARK), contentAlignment = Alignment.Center) { mark() } },
        trailing = {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                drawing?.let { Box(Modifier.width(STAT_DRAWING)) { it() } }
                Text(
                    value ?: DASH,
                    modifier = Modifier.widthIn(min = STAT_VALUE),
                    color = MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                    fontWeight = FontWeight.Medium,
                    textAlign = TextAlign.End,
                    maxLines = 1,
                )
            }
        },
        chevron = true,
    )
}

@Composable
private fun LevelRow(
    level: CurrentUserProgressResponseLevel?,
    onClick: () -> Unit,
) {
    val belt = level?.let { Belt.fromKey(it.belt.value) }

    StatRow(
        title = stringResource(R.string.stats_level),
        value = level?.let { whole(it.level, currentLocale()) },
        onClick = onClick,
        mark = {
            if (belt == null) {
                Icon(painterResource(R.drawable.ic_radio_button_unchecked), contentDescription = null, tint = MaterialTheme.zoonk.faint)
            } else {
                BeltMark(belt, Modifier.fillMaxWidth())
            }
        },
        drawing = {
            Meter(
                share = level?.takeUnless { it.isMaxLevel }?.let { it.progressInLevel.toFloat() / it.bpPerLevel.coerceAtLeast(1) } ?: 0f,
                color = MaterialTheme.zoonk.brain,
            )
        },
    )
}

@Composable
private fun EnergyRow(
    energy: Double?,
    onClick: () -> Unit,
) {
    StatRow(
        title = stringResource(R.string.stats_energy),
        value = energy?.let { percent(it, currentLocale()) },
        onClick = onClick,
        mark = { EnergyBattery(((energy ?: 0.0) / PERCENT).toFloat(), Modifier.fillMaxWidth()) },
    )
}

@Composable
private fun RightAnswersRow(
    score: Double?,
    onClick: () -> Unit,
) {
    StatRow(
        title = stringResource(R.string.stats_score),
        value = score?.let { metricPercent(it, currentLocale()) },
        onClick = onClick,
        mark = {
            Icon(
                painterResource(R.drawable.ic_check_circle),
                contentDescription = null,
                modifier = Modifier.size(STAT_ICON),
                tint = MaterialTheme.colorScheme.tertiary,
            )
        },
        drawing = { Meter(((score ?: 0.0) / PERCENT).toFloat(), color = MaterialTheme.colorScheme.tertiary) },
    )
}

@Composable
private fun BestDayRow(
    patterns: CurrentUserScorePatternsResponsePatterns?,
    onClick: () -> Unit,
) {
    val locale = currentLocale()
    val summary = patterns?.let { patternsSummary(it) }
    val best = (summary?.days as? Verdict.Best)?.key?.let(::dayOfWeek)
    val shares =
        DayOfWeek.entries.map { weekday ->
            patterns
                ?.weekdays
                ?.firstOrNull { dayOfWeek(it.dayOfWeek.value) == weekday }
                ?.takeIf { it.totalAnswers > 0 }
                ?.let { (it.score / PERCENT).toFloat() }
        }

    StatRow(
        title = stringResource(R.string.stats_best_day),
        value =
            when (val days = summary?.days) {
                is Verdict.Best -> weekdayName(days.key, locale, short = true)
                else -> summary?.let { bestDayName(it.days) }
            },
        onClick = onClick,
        mark = {
            Icon(
                painterResource(R.drawable.ic_crown),
                contentDescription = null,
                modifier = Modifier.size(STAT_ICON),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        },
        drawing = { WeekBars(if (patterns == null) emptyList() else shares, best?.let { DayOfWeek.entries.indexOf(it) }) },
    )
}

/**
 * Main's `StatRowBars`: seven bars, one a weekday from Monday, scaled from the lowest share to the
 * highest, the best one solid. With no shares, grey bars stand in for the week to come.
 */
@Composable
private fun WeekBars(
    shares: List<Float?>,
    best: Int?,
) {
    val success = MaterialTheme.colorScheme.tertiary
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val known = shares.filterNotNull()
    val empty = known.isEmpty()
    val low = known.minOrNull() ?: 0f
    val range = (known.maxOrNull() ?: 0f) - low

    Canvas(Modifier.fillMaxWidth().height(BARS_HEIGHT).clearAndSetSemantics {}) {
        val values = if (empty) EMPTY_BARS else shares
        val bar = BAR_WIDTH.toPx()
        val step = (size.width - bar) / (values.size - 1)
        val floor = BAR_FLOOR.toPx()
        val rtl = layoutDirection == LayoutDirection.Rtl

        values.forEachIndexed { index, share ->
            val scaled = if (empty || range == 0f) share ?: 0f else ((share ?: low) - low) / range
            val height = floor + scaled * (size.height - floor)
            val x = if (rtl) size.width - bar - index * step else index * step
            val color =
                when {
                    empty -> track
                    index == best -> success
                    else -> success.copy(alpha = BAR_FAINT)
                }
            drawRoundRect(color, Offset(x, size.height - height), Size(bar, height), CornerRadius(2.dp.toPx()))
        }
    }
}

// Level

@Composable
internal fun LevelPage(context: StatsContext) {
    val level =
        context.stats.progress
            .collectShown()
            .value.value
            ?.level ?: return StatsEmpty()
    val belt = Belt.fromKey(level.belt.value) ?: return
    val nextBelt = level.nextBelt?.let { Belt.fromKey(it.belt.value) }

    LevelProgression(level, belt, nextBelt)
}

/**
 * Main's `LevelProgression`: the level and belt as one readout with the Brain Power beside it, the
 * belt with a stripe per level, what the next level takes, then every belt in order.
 */
@Composable
private fun LevelProgression(
    level: CurrentUserProgressResponseLevel,
    belt: Belt,
    nextBelt: Belt?,
) {
    val locale = currentLocale()

    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.Bottom,
            ) {
                Readout(
                    stringResource(R.string.stats_level_readout, whole(level.level, locale), stringResource(belt.label)),
                    style = MaterialTheme.typography.displayMedium,
                )
                Text(
                    stringResource(R.string.stats_bp, whole(level.totalBrainPower, locale)),
                    modifier = Modifier.padding(bottom = 8.dp),
                    color = MaterialTheme.zoonk.brainText,
                    style = MaterialTheme.zoonkType.data,
                    fontWeight = FontWeight.Medium,
                )
            }

            LevelBelt(
                belt = belt,
                level = level.level.toInt(),
                modifier = Modifier.widthIn(max = LEVEL_BELT_WIDTH).fillMaxWidth().align(Alignment.CenterHorizontally),
                marked = true,
                share = if (level.isMaxLevel) null else level.progressInLevel.toFloat() / level.bpPerLevel.coerceAtLeast(1),
            )
        }

        NextStep(level, nextBelt)

        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val next = level.nextBelt
            SectionHeader(
                stringResource(R.string.stats_belts),
                detail =
                    if (nextBelt != null && next != null) {
                        stringResource(R.string.stats_belt_at, stringResource(nextBelt.shortLabel), whole(next.startBrainPower, locale))
                    } else {
                        null
                    },
            )
            BeltRack(belt)
        }
    }
}

/** The next number to reach, or on a belt's tenth the next belt, and how much Brain Power is left. */
@Composable
private fun NextStep(
    level: CurrentUserProgressResponseLevel,
    nextBelt: Belt?,
) {
    val locale = currentLocale()

    if (level.isMaxLevel) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            DoneMark()
            Text(stringResource(R.string.stats_every_belt), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
        }
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(
            if (nextBelt != null && level.level == LEVELS_PER_BELT) {
                stringResource(nextBelt.label)
            } else {
                stringResource(R.string.belt_level_words, whole(level.level + 1, locale))
            },
            detail = stringResource(R.string.stats_bp_to_go, whole(level.bpToNextLevel, locale)),
        )
        Meter(
            level.progressInLevel.toFloat() / level.bpPerLevel.coerceAtLeast(1),
            color = MaterialTheme.zoonk.brain,
            height = 8.dp,
        )
    }
}

// Energy

@Composable
internal fun EnergyPage(context: StatsContext) {
    val locale = currentLocale()
    val energy =
        context.stats.energy
            .collectShown()
            .value.value ?: return StatsEmpty()
    val share = (energy.currentEnergy / PERCENT).toFloat()

    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalAlignment = Alignment.CenterVertically) {
            EnergyBattery(share, Modifier.width(ENERGY_HERO), size = BatterySize.Object)
            Readout(
                stringResource(R.string.stats_energy_today, percent(energy.currentEnergy, locale)),
                style = MaterialTheme.typography.displayMedium,
            )
        }

        EnergyChart(energy.days, context.inspector)
    }
}

// Activity

private enum class ActivityPeriod(
    @param:StringRes val label: Int,
    val weeks: Int,
) {
    Month(R.string.stats_past_month, weeks = 5),
    Quarter(R.string.stats_past_3_months, weeks = 13),
    Year(R.string.stats_past_year_period, weeks = 53),
}

/** The same page over a month, three months or a year: the menu beside the readout picks one, and the page reads nothing more for it. */
@Composable
internal fun ActivityPage(context: StatsContext) {
    val locale = currentLocale()
    val activity =
        context.stats.activity
            .collectShown()
            .value.value
    if (activity == null || activity.learningDays == 0L) return StatsEmpty()
    var period by rememberSaveable { mutableStateOf(ActivityPeriod.Month) }
    val days = lastWeeks(activity.days, period.weeks)
    val studied = days.filter { it.lessonCompletions > 0 }

    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.weight(1f)) { DaysStudied(studied.size.toLong()) }
                PeriodMenu(
                    options = ActivityPeriod.entries,
                    selected = period,
                    label = { stringResource(it.label) },
                    onSelect = { period = it },
                )
            }

            if (period == ActivityPeriod.Year) {
                ActivityCalendar(activity.copy(days = days), context.inspector, wholeYear = true)
            } else {
                ActivityWeeks(days, stringResource(period.label), context.inspector)
            }
        }

        HorizontalDivider()
        FlowRow(horizontalArrangement = Arrangement.spacedBy(40.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val lessons = studied.sumOf { it.lessonCompletions }
            Readout(
                pluralStringResource(R.plurals.stats_lesson_count, lessons.toInt(), whole(lessons, locale)),
                style = MaterialTheme.typography.headlineLarge,
            )
            Readout(formatDuration(studied.sumOf { it.timeSpentSeconds }, locale), style = MaterialTheme.typography.headlineLarge)
        }
    }
}

/** Main's `lastWeeks`: the last [weeks] calendar weeks, the current one included, so every view starts on a week's first day. */
internal fun <Day> lastWeeks(
    days: List<Day>,
    weeks: Int,
): List<Day> {
    if (days.isEmpty()) return days
    val currentWeekStart = (days.size - 1) / DAYS_PER_WEEK * DAYS_PER_WEEK
    return days.drop(maxOf(0, currentWeekStart - (weeks - 1) * DAYS_PER_WEEK))
}

/** Each day's shade and what its tooltip says. Blue means studied, as everywhere in the app. */
@Composable
private fun activityDays(days: List<CurrentUserActivityResponseActivityDaysInner>): List<CalendarDay> {
    val locale = currentLocale()
    val maximumSeconds = days.maxOfOrNull { it.timeSpentSeconds } ?: 0

    return days.map { day ->
        val date = day.date.toJavaLocalDate()
        val lessons = day.lessonCompletions
        val studied = lessons > 0
        val time = formatDuration(day.timeSpentSeconds, locale).takeIf { day.timeSpentSeconds > 0 }
        val lessonCount = pluralStringResource(R.plurals.stats_lesson_count, lessons.toInt(), whole(lessons, locale))
        CalendarDay(
            date = date,
            band = activityBand(studied, day.timeSpentSeconds, maximumSeconds),
            label = formatDate(date, locale, DateStyle.Day),
            value = if (studied) listOfNotNull(time, lessonCount).joinToString(" · ") else stringResource(R.string.stats_no_study),
        )
    }
}

@Composable
private fun ActivityCalendar(
    activity: CurrentUserActivityResponseActivity,
    inspector: ChartInspector,
    wholeYear: Boolean = false,
) {
    val locale = currentLocale()
    val active = activity.days.count { it.lessonCompletions > 0 }

    YearCalendar(
        yearTitle = stringResource(R.string.stats_past_year),
        recentTitle = stringResource(R.string.stats_past_6_months),
        days = activityDays(activity.days),
        shades = ACTIVITY_SHADES,
        color = MaterialTheme.colorScheme.tertiary,
        low = stringResource(R.string.stats_less),
        high = stringResource(R.string.stats_more),
        summary = pluralStringResource(R.plurals.stats_calendar_activity_summary, active, whole(active.toLong(), locale)),
        inspector = inspector,
        titled = !wholeYear,
        wholeYear = wholeYear,
    )
}

/** A month or three as a row a week, today outlined, with the legend that reads the shades under it. */
@Composable
private fun ActivityWeeks(
    days: List<CurrentUserActivityResponseActivityDaysInner>,
    label: String,
    inspector: ChartInspector,
) {
    val locale = currentLocale()
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val color = MaterialTheme.colorScheme.tertiary
    val shaded = activityDays(days)

    fun fill(band: Int) = if (band == 0) track else lerp(track, color, ACTIVITY_SHADES[(band - 1).coerceIn(ACTIVITY_SHADES.indices)])

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        WeekGrid(
            days = shaded.map { WeekGridDay(it.date, fill(it.band), it.label, it.value) },
            weekLabel = { formatDate(it, locale, DateStyle.DayNoYear) },
            summary = label,
            inspector = inspector,
            size = if (shaded.size / DAYS_PER_WEEK < PAGE_SIZE_WEEKS) WeekGridSize.Page else WeekGridSize.Row,
        )
        CalendarLegend(stringResource(R.string.stats_less), stringResource(R.string.stats_more), (0..ACTIVITY_SHADES.size).map(::fill))
    }
}

@Composable
private fun <T> PeriodMenu(
    options: List<T>,
    selected: T,
    label: @Composable (T) -> String,
    onSelect: (T) -> Unit,
) {
    var expanded by rememberSaveable { mutableStateOf(false) }

    Box {
        TextButton(
            onClick = { expanded = true },
            edge = ButtonEdge.End,
            trailingIcon = { Icon(painterResource(R.drawable.ic_expand_more), contentDescription = null) },
        ) { Text(label(selected)) }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { option ->
                val picked = option == selected
                DropdownMenuItem(
                    text = { Text(label(option)) },
                    onClick = {
                        onSelect(option)
                        expanded = false
                    },
                    modifier = Modifier.semantics { this.selected = picked },
                    trailingIcon = { if (picked) Icon(painterResource(R.drawable.ic_check), contentDescription = null) },
                )
            }
        }
    }
}

/**
 * Main's `EnergyChart`: the past 30 days as bars, today's solid, under a dashed line at 100%; beside
 * the title, how many of them were full. A tapped day shows its date and Energy.
 */
@Composable
private fun EnergyChart(
    days: List<CurrentUserEnergyResponseEnergyDaysInner>,
    inspector: ChartInspector,
) {
    val locale = currentLocale()
    val shown = days.takeLast(ENERGY_DAYS)
    if (shown.isEmpty()) return
    val fullDays = shown.count { (it.energy ?: 0.0) >= PERCENT }
    val chart = remember { Any() }
    val active = inspector.indexIn(chart)?.takeIf { it in shown.indices }
    val energy = MaterialTheme.zoonk.energy
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val faint = MaterialTheme.zoonk.faint
    val labels =
        shown.map { day ->
            val date = day.date.toJavaLocalDate()
            formatDate(date, locale, DateStyle.Day) to
                (
                    day.energy?.let { stringResource(R.string.stats_energy_amount, metricPercent(it, locale)) }
                        ?: stringResource(R.string.stats_no_energy)
                )
        }
    val summary = stringResource(R.string.stats_energy_by_day)

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            SectionHeader(stringResource(R.string.stats_past_30_days))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                EnergyBattery(1f, Modifier.width(20.dp))
                Text(
                    if (fullDays == 0) {
                        stringResource(R.string.stats_never_full)
                    } else {
                        pluralStringResource(R.plurals.stats_full_on_days, fullDays, whole(fullDays.toLong(), locale))
                    },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Canvas(Modifier.fillMaxWidth().height(1.dp)) {
                drawLine(
                    faint,
                    Offset(0f, size.height / 2),
                    Offset(size.width, size.height / 2),
                    1.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx())),
                )
            }

            ChartTooltipArea(
                tooltip = active?.let { { ChartTooltip(labels[it].first, labels[it].second) } },
                anchor = { area ->
                    active?.let {
                        val step = area.width.toFloat() / shown.size
                        IntRect((it * step).toInt(), 0, ((it + 1) * step).toInt(), area.height)
                    }
                },
                inspector = inspector,
            ) {
                Row(
                    Modifier.fillMaxWidth().height(ENERGY_BAR).semantics { contentDescription = summary },
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    verticalAlignment = Alignment.Bottom,
                ) {
                    shown.forEachIndexed { index, day ->
                        val today = index == shown.lastIndex
                        Box(
                            Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .background(
                                    if (index ==
                                        active
                                    ) {
                                        MaterialTheme.colorScheme.surfaceContainerHigh
                                    } else {
                                        Color.Transparent
                                    },
                                    RoundedCornerShape(2.dp),
                                ).selectable(selected = index == active) { inspector.inspect(chart, index) }
                                .semantics { contentDescription = "${labels[index].first}, ${labels[index].second}" },
                            contentAlignment = Alignment.BottomCenter,
                        ) {
                            val value = day.energy
                            if (value == null) {
                                Box(Modifier.fillMaxWidth().height(4.dp).background(track, RoundedCornerShape(2.dp)))
                            } else {
                                Box(
                                    Modifier
                                        .fillMaxWidth()
                                        .fillMaxHeight((value / PERCENT).toFloat().coerceIn(BAR_MIN_SHARE, 1f))
                                        .background(
                                            if (today) energy else energy.copy(alpha = ENERGY_PAST),
                                            RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp),
                                        ),
                                )
                            }
                        }
                    }
                }
            }

            Row(Modifier.fillMaxWidth().clearAndSetSemantics {}, horizontalArrangement = Arrangement.SpaceBetween) {
                Text(labels.first().first, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
                Text(
                    stringResource(R.string.stats_today),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data,
                )
            }
        }
    }
}

// Score

@Composable
internal fun ScorePage(context: StatsContext) {
    val locale = currentLocale()
    val score =
        context.stats.score
            .collectShown()
            .value.value ?: return StatsEmpty()

    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        val detail =
            pluralStringResource(
                R.plurals.stats_right_in_last_days,
                SCORE_WINDOW_DAYS,
                whole(score.correctAnswers, locale),
                whole(score.totalAnswers, locale),
                whole(SCORE_WINDOW_DAYS.toLong(), locale),
            )
        StatTiles(
            columns = 1,
            tiles =
                listOf { modifier ->
                    StatTile(label = null, value = metricPercent(score.score, locale), modifier = modifier, detail = detail)
                },
        )
        ScoreChart(score)
    }
}

// Patterns

@Composable
internal fun PatternsPage(context: StatsContext) {
    val locale = currentLocale()
    val is24Hour =
        android.text.format.DateFormat
            .is24HourFormat(LocalContext.current)
    val patterns =
        context.stats.patterns
            .collectShown()
            .value.value ?: return StatsEmpty()
    val summary = patternsSummary(patterns)
    val bestDay = (summary.days as? Verdict.Best)?.key
    val bestTime = (summary.times as? Verdict.Best)?.key
    val fullBar = if (context.wide) WIDE_PATTERN_BAR else PATTERN_BAR

    val week: @Composable (Modifier) -> Unit = { modifier ->
        PatternChart(
            title = stringResource(R.string.stats_throughout_week),
            bestLabel = stringResource(R.string.stats_best_day),
            columns =
                patterns.weekdays.filter { dayOfWeek(it.dayOfWeek.value) != null }.map {
                    patternColumn(
                        name = weekdayName(it.dayOfWeek.value, locale),
                        pattern = Pattern(it.score, it.totalAnswers, best = it.dayOfWeek.value == bestDay),
                        minimumAnswers = patterns.minimumAnswers,
                        label = weekdayName(it.dayOfWeek.value, locale, short = true),
                    )
                },
            fullBar = fullBar,
            inspector = context.inspector,
            modifier = modifier,
            legend = false,
        )
    }
    val day: @Composable (Modifier) -> Unit = { modifier ->
        PatternChart(
            title = stringResource(R.string.stats_throughout_day),
            bestLabel = stringResource(R.string.stats_best_time),
            columns =
                DAY_ORDER.mapNotNull { period -> patterns.times.find { it.period.value == period } }.map {
                    val hours = TIME_HOURS.getValue(it.period.value)
                    patternColumn(
                        name = timeName(it.period.value),
                        pattern = Pattern(it.score, it.totalAnswers, best = it.period.value == bestTime),
                        minimumAnswers = patterns.minimumAnswers,
                        hours = formatHourRange(hours.first, hours.last, locale, is24Hour),
                        icon = timeIcon(it.period.value),
                    )
                },
            fullBar = fullBar,
            inspector = context.inspector,
            modifier = modifier,
            legend = false,
        )
    }

    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(patternsSentence(summary), style = MaterialTheme.typography.titleMedium)
            Text(
                stringResource(R.string.stats_past_90_days),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }

        BoxWithConstraints {
            if (maxWidth >= PATTERNS_BESIDE) {
                Row(horizontalArrangement = Arrangement.spacedBy(40.dp)) {
                    week(Modifier.weight(1f))
                    day(Modifier.weight(1f))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
                    week(Modifier)
                    day(Modifier)
                }
            }
        }
        if ((
                patterns.weekdays.any { it.totalAnswers in 1 until patterns.minimumAnswers } ||
                    patterns.times.any { it.totalAnswers in 1 until patterns.minimumAnswers }
            )
        ) {
            StatsLine(stringResource(R.string.stats_few_answers_legend))
        }
    }
}

private class Pattern(
    val score: Double,
    val answers: Long,
    val best: Boolean,
)

/** A group without answers says so instead of reading as 0%. */
@Composable
private fun patternColumn(
    name: String,
    pattern: Pattern,
    minimumAnswers: Long,
    label: String = name,
    hours: String? = null,
    @DrawableRes icon: Int? = null,
): PatternColumn {
    val locale = currentLocale()
    val count = whole(pattern.answers, locale)
    val state =
        when {
            pattern.answers == 0L -> PatternState.None
            pattern.answers < minimumAnswers -> PatternState.Few
            pattern.best -> PatternState.Best
            else -> PatternState.Counted
        }

    return PatternColumn(
        name = name,
        label = label,
        state = state,
        share = (pattern.score.coerceIn(0.0, PERCENT) / PERCENT).toFloat(),
        value = if (state == PatternState.None) stringResource(R.string.stats_no_answers) else percent(pattern.score, locale),
        note =
            when (state) {
                PatternState.None -> {
                    null
                }

                PatternState.Few -> {
                    pluralStringResource(
                        R.plurals.stats_answers_to_count,
                        pattern.answers.toInt(),
                        count,
                        whole(minimumAnswers, locale),
                    )
                }

                else -> {
                    pluralStringResource(R.plurals.stats_answer_count, pattern.answers.toInt(), count)
                }
            },
        hours = hours,
        icon = icon,
    )
}

/** Main's patterns sentence: the best day, then the best time, each said only once the answers show it. */
@Composable
private fun patternsSentence(summary: PatternsSummary): String {
    val locale = currentLocale()
    val day =
        when (val days = summary.days) {
            is Verdict.Best -> stringResource(R.string.stats_best_day_is, weekdayName(days.key, locale))
            is Verdict.Even -> stringResource(R.string.stats_days_same)
            Verdict.NotEnough -> null
        }
    val time =
        when (val times = summary.times) {
            is Verdict.Best -> stringResource(bestTimeSentence(times.key))
            is Verdict.Even -> stringResource(R.string.stats_times_same)
            Verdict.NotEnough -> null
        }
    return listOfNotNull(day, time).joinSentences().ifEmpty { stringResource(R.string.stats_answer_more) }
}

private sealed interface Verdict {
    data class Best(
        val key: String,
    ) : Verdict

    data class Even(
        val points: Int,
    ) : Verdict

    data object NotEnough : Verdict
}

private data class PatternsSummary(
    val days: Verdict,
    val times: Verdict,
)

/** The API's verdict, with the strongest group it names when it's the best. */
private fun verdict(
    verdict: ScorePatternVerdict,
    strongest: Verdict.Best?,
): Verdict =
    when (verdict.kind) {
        ScorePatternVerdict.Kind.UNKNOWN_DEFAULT_OPEN_API -> Verdict.NotEnough
        ScorePatternVerdict.Kind.BEST -> strongest ?: Verdict.NotEnough
        ScorePatternVerdict.Kind.EVEN -> Verdict.Even(verdict.points?.toInt() ?: 0)
        ScorePatternVerdict.Kind.NOT_ENOUGH -> Verdict.NotEnough
    }

private fun patternsSummary(patterns: CurrentUserScorePatternsResponsePatterns) =
    PatternsSummary(
        days =
            verdict(
                patterns.dayVerdict,
                patterns.strongestWeekday
                    ?.takeIf {
                        dayOfWeek(it.dayOfWeek.value) != null
                    }?.let { Verdict.Best(it.dayOfWeek.value) },
            ),
        times = verdict(patterns.timeVerdict, patterns.strongestTime?.let { Verdict.Best(it.period.value) }),
    )

@Composable
private fun bestDayName(verdict: Verdict): String? =
    when (verdict) {
        is Verdict.Even -> stringResource(R.string.stats_any_day)
        is Verdict.Best -> weekdayName(verdict.key, currentLocale())
        Verdict.NotEnough -> null
    }

@Composable
private fun bestTimeName(verdict: Verdict): String? =
    when (verdict) {
        is Verdict.Even -> stringResource(R.string.stats_any_time)
        is Verdict.Best -> timeName(verdict.key)
        Verdict.NotEnough -> null
    }

private fun dayOfWeek(key: String): DayOfWeek? = DayOfWeek.entries.firstOrNull { it.name.equals(key, ignoreCase = true) }

private fun weekdayName(
    key: String,
    locale: Locale,
    short: Boolean = false,
): String {
    val names = weekdayNames(locale)
    return (if (short) names.short else names.full)[dayOfWeek(key)].orEmpty()
}

@StringRes
private fun bestTimeSentence(key: String): Int =
    when (key) {
        "night" -> R.string.stats_best_time_night
        "morning" -> R.string.stats_best_time_morning
        "afternoon" -> R.string.stats_best_time_afternoon
        else -> R.string.stats_best_time_evening
    }

@Composable
private fun timeName(key: String): String =
    stringResource(
        when (key) {
            "night" -> R.string.stats_night
            "morning" -> R.string.stats_morning
            "afternoon" -> R.string.stats_afternoon
            else -> R.string.stats_evening
        },
    )

/** Main's sunrise, sun, sunset and moon, as [com.zoonk.android.feature.activities.sorting] maps lucide's. */
@DrawableRes
private fun timeIcon(key: String): Int =
    when (key) {
        "night" -> R.drawable.ic_dark_mode
        "morning" -> R.drawable.ic_wb_twilight
        "afternoon" -> R.drawable.ic_sunny
        else -> R.drawable.ic_nights_stay
    }

/** Main's `TIME_PERIOD_HOURS`, in the learner's own time zone. */
private val TIME_HOURS = mapOf("night" to 0..6, "morning" to 6..12, "afternoon" to 12..18, "evening" to 18..24)

/** The API counts periods from midnight; a learner's day runs from the morning to the night after it. */
private val DAY_ORDER = listOf("morning", "afternoon", "evening", "night")

private val PATTERN_BAR = 112.dp
private val WIDE_PATTERN_BAR = 144.dp
private val PATTERNS_BESIDE = 720.dp
private const val PERCENT = 100.0
private const val DASH = "–"
private const val LEVELS_PER_BELT = 10L
private const val SCORE_WINDOW_DAYS = 90
private const val DAYS_PER_WEEK = 7
private const val PAGE_SIZE_WEEKS = 6
private const val ENERGY_DAYS = 30
private const val ENERGY_PAST = 0.4f
private const val BAR_MIN_SHARE = 0.02f
private const val BAR_FAINT = 0.35f
private val ENERGY_BAR = 112.dp
private val ENERGY_HERO = 96.dp
private val LEVEL_BELT_WIDTH = 320.dp
private val STAT_MARK = 24.dp
private val STAT_ICON = 14.dp
private val STAT_DRAWING = 80.dp
private val STAT_VALUE = 48.dp
private val BARS_HEIGHT = 20.dp
private val BAR_WIDTH = 6.dp
private val BAR_FLOOR = 5.dp

/** A week of grey bars, uneven so it still reads as a chart before there are answers. */
private val EMPTY_BARS = listOf(0.6f, 0.3f, 0.5f, 0.35f, 0.8f, 0.5f, 0.4f)
