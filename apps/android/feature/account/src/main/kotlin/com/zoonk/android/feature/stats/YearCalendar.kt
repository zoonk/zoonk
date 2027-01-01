package com.zoonk.android.feature.stats

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ChartInspector
import com.zoonk.android.ui.components.ChartTooltip
import com.zoonk.android.ui.components.ChartTooltipArea
import com.zoonk.android.ui.components.SECTION_TITLE_GAP
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.DAYS_PER_WEEK
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMonthName
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import java.time.LocalDate
import kotlin.math.roundToInt

/** A day's band from 0 (nothing) to its calendar's last shade, and what its tooltip says: its date over its value. */
internal data class CalendarDay(
    val date: LocalDate,
    val band: Int,
    val label: String,
    val value: String,
)

internal class CalendarLook(
    val color: Color,
    /** The opacity of [color] in each band, from the lightest. */
    val shades: List<Float>,
    val title: String,
    val low: String,
    val high: String,
    val spoken: @Composable (days: List<CalendarDay>, months: Int) -> String,
    val legendShades: List<Float> = shades,
)

/**
 * Main's `StatsCalendar`: a week per column from the first day the API sends,
 * a Sunday, so Monday, Wednesday and Friday are named beside their rows while a name fits within two rows;
 * at the largest text sizes it would crowd them, so the days go without. Where the year's days would be
 * too small to pick, it shows the last 26 weeks and its title says so. A tapped day shows
 * its date and value in a tooltip among the days, never over the months.
 */
@Composable
internal fun YearCalendar(
    days: List<CalendarDay>,
    look: CalendarLook,
    inspector: ChartInspector,
) {
    if (days.isEmpty()) return

    val locale = currentLocale()
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val weeks = days.chunked(DAYS_PER_WEEK)
    val chart = remember { Any() }
    val active = inspector.indexIn(chart)?.takeIf { it in days.indices }

    val labelStyle = statsAxisStyle()
    val measurer = rememberTextMeasurer()
    val firstWeek = weeks.first()
    val names =
        remember(firstWeek, locale) {
            NAMED_ROWS.associateWith { row -> firstWeek.getOrNull(row)?.let { weekdayNames(locale).short[it.date.dayOfWeek] }.orEmpty() }
        }

    fun shade(opacity: Float) = look.color.copy(alpha = opacity)

    fun fill(band: Int) = if (band == 0) track else shade(look.shades[band - 1])

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val measured = names.values.map { measurer.measure(it, labelStyle, maxLines = 1, softWrap = false).size }
        val density = LocalDensity.current
        val nameWidth = maxOf(WEEKDAYS_WIDTH, with(density) { measured.maxOf { it.width }.toDp() })
        val beside = density.calendarSize(maxWidth - nameWidth - WEEKDAYS_GAP, weeks.size)
        val named = with(density) { measured.maxOf { it.height }.toDp() } <= beside.cell * 2 + GAP
        val size = if (named) beside else density.calendarSize(maxWidth, weeks.size)
        val shown = weeks.takeLast(size.weeks)
        val first = (weeks.size - shown.size) * DAYS_PER_WEEK
        val spoken = look.spoken(shown.flatten(), if (size.recent) RECENT_MONTHS else YEAR_MONTHS)
        val list = rememberLazyListState(initialFirstVisibleItemIndex = shown.lastIndex)

        val calendarWidth = size.width + if (named) nameWidth + WEEKDAYS_GAP else 0.dp
        Column(Modifier.width(calendarWidth), verticalArrangement = Arrangement.spacedBy(SECTION_TITLE_GAP)) {
            FlowRow(
                Modifier.fillMaxWidth(),
                maxItemsInEachRow = if (size.recent) 1 else 2,
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(8.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                SectionHeader(stringResource(if (size.recent) R.string.stats_past_6_months else R.string.stats_past_year))
                CalendarLegend(look.title, low = look.low, high = look.high, fills = look.legendShades.map(::shade))
            }

            Row(horizontalArrangement = Arrangement.spacedBy(WEEKDAYS_GAP)) {
                if (named) WeekdayNames(names, labelStyle, size.cell, Modifier.width(nameWidth))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(GAP)) {
                    MonthLabels(
                        months =
                            remember(shown, locale) {
                                monthLabelWeeks(shown.map { week -> week.map { it.date } }).map { (index, date) ->
                                    index to
                                        formatMonthName(date, locale)
                                }
                            },
                        list = list,
                        style = labelStyle,
                    )

                    ChartTooltipArea(
                        tooltip = active?.let { { ChartTooltip(days[it].label, days[it].value) } },
                        anchor = { area -> active?.let { dayBounds(it - first, list, size.cell, area) } },
                        inspector = inspector,
                    ) {
                        LazyRow(
                            state = list,
                            modifier = Modifier.fillMaxWidth().semantics { contentDescription = spoken },
                            horizontalArrangement = Arrangement.spacedBy(GAP),
                        ) {
                            itemsIndexed(shown, key = { _, week -> week.first().date.toEpochDay() }) { weekIndex, week ->
                                Column(verticalArrangement = Arrangement.spacedBy(GAP)) {
                                    week.forEachIndexed { dayIndex, day ->
                                        val index = first + weekIndex * DAYS_PER_WEEK + dayIndex
                                        CalendarCell(day, fill(day.band), size.cell, active = index == active) {
                                            inspector.inspect(chart, index)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Dates and percentages on the chart axes use the small data face. */
@Composable
internal fun statsAxisStyle(): TextStyle = MaterialTheme.zoonkType.data.copy(fontSize = MaterialTheme.typography.labelSmall.fontSize)

/** The rows' weekday names, each centered on its row, under a line as tall as the months'. */
@Composable
private fun WeekdayNames(
    names: Map<Int, String>,
    style: TextStyle,
    cell: Dp,
    modifier: Modifier,
) {
    Column(modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(GAP)) {
        Text("", style = style, maxLines = 1)
        repeat(DAYS_PER_WEEK) { row ->
            Box(Modifier.fillMaxWidth().height(cell).wrapContentHeight(unbounded = true), contentAlignment = Alignment.CenterStart) {
                names[row]?.let { Text(it, color = MaterialTheme.zoonk.faint, style = style, maxLines = 1, softWrap = false) }
            }
        }
    }
}

/** The inspected day's ring sits inside its square, and its inner line keeps it readable on every shade. */
@Composable
private fun CalendarCell(
    day: CalendarDay,
    fill: Color,
    size: Dp,
    active: Boolean,
    onInspect: () -> Unit,
) {
    val shape = RoundedCornerShape(CELL_CORNER)
    val ring =
        if (active) {
            Modifier
                .border(RING, MaterialTheme.colorScheme.onSurface, shape)
                .padding(RING)
                .border(RING_INNER_LINE, MaterialTheme.colorScheme.surface)
        } else {
            Modifier
        }

    Box(
        Modifier
            .size(size)
            .selectable(selected = active, onClick = onInspect)
            .semantics { contentDescription = listOf(day.label, day.value).joinToString() }
            .background(fill, shape)
            .then(ring),
    )
}

/** A day's bounds from the calendar's start edge while its week is in view; [index] counts from the first day shown. */
private fun Density.dayBounds(
    index: Int,
    list: LazyListState,
    cell: Dp,
    area: IntSize,
): IntRect? {
    val size = cell.roundToPx()
    val step = size + GAP.roundToPx()
    val top = (index % DAYS_PER_WEEK) * step
    if (top + size > area.height) return null

    return list.layoutInfo.visibleItemsInfo
        .firstOrNull { it.index == index / DAYS_PER_WEEK }
        ?.let { IntRect(left = it.offset, top = top, right = it.offset + size, bottom = top + size) }
}

internal class CalendarSize(
    val cell: Dp,
    val weeks: Int,
    val recent: Boolean,
    val width: Dp,
)

/**
 * The whole year when its days stay at least [FITTED_CELL_MIN] wide; otherwise its last [RECENT_WEEKS]
 * weeks, as main's phone shows, each as wide as the column allows so weeks sit as close as days. That
 * column is under a year at the smallest cell, so a recent week is never wider than about 26 dp.
 */
internal fun Density.calendarSize(
    available: Dp,
    weeks: Int,
): CalendarSize {
    val gap = GAP.roundToPx()

    fun fitted(count: Int) = ((available.roundToPx() + gap) / count - gap).coerceAtLeast(1)

    val year = fitted(weeks)
    val recent = year < FITTED_CELL_MIN.roundToPx()
    val count = if (recent) minOf(weeks, RECENT_WEEKS) else weeks
    val cell = if (recent) fitted(count) else minOf(year, FITTED_CELL_MAX.roundToPx())
    return CalendarSize(cell.toDp(), count, recent, (cell * count + gap * (count - 1)).toDp())
}

/**
 * The weeks that carry a month's name: each week a month starts in, and the first week shown when its month
 * started before it and the next name is far enough away, so every column of the grid falls under a month.
 */
internal fun monthLabelWeeks(weeks: List<List<LocalDate>>): List<Pair<Int, LocalDate>> {
    val starts = weeks.mapIndexedNotNull { index, week -> week.firstOrNull { it.dayOfMonth == 1 }?.let { index to it } }
    val lead = weeks.firstOrNull()?.firstOrNull() ?: return starts
    val roomBefore = starts.firstOrNull()?.first ?: weeks.size
    return if (roomBefore >= LEADING_MONTH_WEEKS) listOf(0 to lead) + starts else starts
}

/**
 * Each month's name over the week it starts, placed from the weeks in view and kept inside the
 * calendar's edges, so a week half scrolled out or the newest one never cuts its month's name.
 */
@Composable
private fun MonthLabels(
    months: List<Pair<Int, String>>,
    list: LazyListState,
    style: TextStyle,
) {
    Layout(
        content = {
            months.forEach { (_, name) ->
                Text(
                    name,
                    color = MaterialTheme.zoonk.faint,
                    style = style,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        },
        modifier = Modifier.fillMaxWidth().clearAndSetSemantics {},
    ) { measurables, constraints ->
        val labels = measurables.map { it.measure(Constraints()) }
        val width = constraints.maxWidth
        val gap = LABEL_GAP.roundToPx()

        layout(width, labels.maxOfOrNull { it.height } ?: 0) {
            val shown = list.layoutInfo.visibleItemsInfo.associateBy { it.index }
            var taken = Int.MIN_VALUE
            months.forEachIndexed { index, (week, _) ->
                val item = shown[week] ?: return@forEachIndexed
                val label = labels[index]
                val x = item.offset.coerceIn(0, (width - label.width).coerceAtLeast(0))
                if (label.width > width || x < taken + gap) return@forEachIndexed
                label.placeRelative(x, 0)
                taken = x + label.width
            }
        }
    }
}

/** The shades from [low] to [high], as main's `StatsLegend` reads a calendar's. */
@Composable
internal fun CalendarLegend(
    title: String,
    low: String,
    high: String,
    fills: List<Color>,
) {
    Row(
        modifier = Modifier.semantics(mergeDescendants = true) { contentDescription = title },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val tint = MaterialTheme.colorScheme.onSurfaceVariant
        val style = MaterialTheme.typography.labelSmall
        Text(low, color = tint, style = style)
        fills.forEach { Box(Modifier.size(10.dp).background(it, RoundedCornerShape(CELL_CORNER))) }
        Text(high, color = tint, style = style)
    }
}

@Composable
internal fun activityLook(): CalendarLook {
    val locale = currentLocale()

    return CalendarLook(
        color = MaterialTheme.colorScheme.tertiary,
        shades = ACTIVITY_SHADES,
        title = stringResource(R.string.stats_study_time),
        low = stringResource(R.string.stats_less),
        high = stringResource(R.string.stats_more),
        spoken = { days, months ->
            val studied = days.count { it.band > 0 }
            pluralStringResource(R.plurals.stats_calendar_activity_summary, studied, whole(studied.toLong(), locale), months)
        },
    )
}

@Composable
internal fun energyLook(): CalendarLook {
    val locale = currentLocale()

    return CalendarLook(
        color = MaterialTheme.zoonk.energy,
        shades = ENERGY_SHADES,
        title = stringResource(R.string.stats_energy),
        low = metricPercent(0.0, locale),
        high = metricPercent(FULL_ENERGY, locale),
        spoken = { _, _ -> stringResource(R.string.stats_energy_by_day) },
        legendShades = ENERGY_LEGEND_SHADES,
    )
}

/** A day before the learner's first activity has no Energy, which isn't the same as an empty battery. */
internal fun energyBand(energy: Double?): Int {
    if (energy == null) return 0

    // Whole, as the headline and Learn read, so a day that says 100% is a solid one.
    return 1 + (energy.roundToInt() / FULL_ENERGY * ENERGY_TENTHS).toInt()
}

/**
 * Main's relative bands of time studied: a shorter day reads apart from a longer one even while the
 * minutes are few. A study day with no recorded time (older imported days) takes the lightest band.
 */
internal fun activityBand(
    studied: Boolean,
    seconds: Long,
    maximumSeconds: Long,
): Int =
    when {
        !studied -> 0
        maximumSeconds == 0L -> 1
        else -> maxOf(1, Math.ceil(seconds.toDouble() / maximumSeconds * ACTIVITY_SHADES.size).toInt())
    }

private val ACTIVITY_SHADES = listOf(0.25f, 0.45f, 0.7f, 1f)

private const val FULL_ENERGY = 100.0
private const val ENERGY_TENTHS = 10

/**
 * One for every tenth, so a few weeks of study show as a slope, then the solid one for a full day alone. They start at
 * Activity's lightest: any paler and a learner's first week fades into the page.
 */
private val ENERGY_SHADES = List(ENERGY_TENTHS) { 0.25f + 0.06f * it } + 1f

private val ENERGY_LEGEND_SHADES = listOf(0, 3, 5, 8, ENERGY_TENTHS).map(ENERGY_SHADES::get)

/** Weeks a partial first month needs before the next month's name for its own to fit beside it. */
private const val LEADING_MONTH_WEEKS = 3
private val FITTED_CELL_MIN = 12.dp
private val FITTED_CELL_MAX = 16.dp
private val GAP = 2.dp
internal val CELL_CORNER = 2.dp
private val RING = 2.dp
private val RING_INNER_LINE = 1.dp
private val LABEL_GAP = 4.dp

/** Monday, Wednesday and Friday in a week that starts on Sunday. */
private val NAMED_ROWS = listOf(1, 3, 5)

/** Main's `w-7` weekday column and the `gap-2` beside it. */
private val WEEKDAYS_WIDTH = 28.dp
private val WEEKDAYS_GAP = 8.dp

/** Main's phone calendar: the last 26 weeks, titled "Past 6 months". */
private const val RECENT_WEEKS = 26
private const val RECENT_MONTHS = 6
private const val YEAR_MONTHS = 12
