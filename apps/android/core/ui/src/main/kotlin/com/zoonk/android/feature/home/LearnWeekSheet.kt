package com.zoonk.android.feature.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.stages.stageName
import com.zoonk.android.ui.characters.ChallengeMedal
import com.zoonk.android.ui.characters.MedalTier
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.WeekDayLetter
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.StudyWeek
import com.zoonk.api.models.TodayWeekDay
import com.zoonk.api.models.WeeklyRecap
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import kotlin.math.ceil

fun StudyWeek.studiedWeek() = StudiedWeek(days.map { StudiedDay(it.date, it.studied) }, today)

/**
 * Main's `LearnWeekSheet`: the week behind Learn's row. Its time, each day's share of it, then a row for each thing it
 * added. [recap] is read when the sheet opens, never with Learn.
 */
@Composable
fun LearnWeekSheet(
    week: StudyWeek,
    recap: Resource<WeeklyRecap>?,
    onCollection: () -> Unit,
) {
    val begun = week.days.any { it.seconds > 0 || it.studied }
    if (recap == null || !begun) {
        WeekColumns(week)
        return
    }

    val state by recap.collectShown()
    val scope = rememberCoroutineScope()
    LearnWeek(week, state, onCollection) { scope.launch { recap.refresh() } }
}

/** The sheet's parts for one [state] of its summary, apart from who reads it. */
@Composable
fun LearnWeek(
    week: StudyWeek,
    state: LoadState<WeeklyRecap>,
    onCollection: () -> Unit,
    onRetry: () -> Unit,
) {
    val recap = state.value
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        val failed = state is LoadState.Failed
        WeekReadouts(week, recap, onRetry.takeIf { failed })
        WeekColumns(week)
        when {
            recap != null -> WeekAdded(recap, onCollection)
            !failed -> WeekAddedLoading()
        }
    }
}

/** The week's time and questions large, a gain over the week before under one of them; [onRetry] when they didn't load. */
@Composable
private fun WeekReadouts(
    week: StudyWeek,
    recap: WeeklyRecap?,
    onRetry: (() -> Unit)?,
) {
    val locale = currentLocale()
    val moreMinutes = recap?.comparison?.minutes?.toInt() ?: 0
    val moreQuestions = recap?.comparison?.questions?.toInt() ?: 0

    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(40.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Readout(formatMinutes(week.days.sumOf { it.seconds }.wholeMinutes(), locale))
            if (moreMinutes > 0) Gain(stringResource(R.string.recap_time_more, formatMinutes(moreMinutes, locale)))
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (recap != null) {
                val asked = recap.week.questions.toInt()
                Readout(pluralStringResource(R.plurals.recap_questions_count, asked, formatNumber(asked.toDouble(), locale)))
            } else if (onRetry != null) {
                WeekAddedFailed(onRetry)
            } else {
                Skeleton(Modifier.width(128.dp).height(44.dp))
            }
            if (moreMinutes <= 0 && moreQuestions > 0) {
                Gain(stringResource(R.string.recap_questions_more, formatNumber(moreQuestions.toDouble(), locale)))
            }
        }
    }
}

/** A gain over the week before, in progress blue, after an up arrow. */
@Composable
private fun Gain(text: String) {
    val success = MaterialTheme.colorScheme.onTertiaryContainer
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(R.drawable.ic_arrow_upward), contentDescription = null, modifier = Modifier.size(14.dp), tint = success)
        Text(text, color = success, style = MaterialTheme.zoonkType.data, fontWeight = FontWeight.Medium)
    }
}

/**
 * Each day's study time as a column beside the week's longest, as the exam's mocks are drawn: blue once something was
 * finished on it.
 */
@Composable
private fun WeekColumns(week: StudyWeek) {
    val most = week.days.maxOf { it.seconds }.coerceAtLeast(1)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
        week.days.forEach { day -> WeekColumn(day, today = day.date == week.today, most, Modifier.weight(1f)) }
    }
}

@Composable
private fun WeekColumn(
    day: TodayWeekDay,
    today: Boolean,
    most: Long,
    modifier: Modifier,
) {
    val locale = currentLocale()
    val weekday = day.date.toJavaLocalDate().dayOfWeek
    val name = weekdayNames(locale).full.getValue(weekday).replaceFirstChar { it.titlecase(locale) }
    val minutes = day.seconds.wholeMinutes()
    val status =
        when {
            day.studied -> stringResource(R.string.learn_week_studied)
            today -> stringResource(R.string.learn_week_today)
            else -> null
        }
    val spoken =
        listOfNotNull(
            status?.let { stringResource(R.string.learn_week_day, name, it) } ?: name,
            if (minutes > 0) formatMinutes(minutes, locale) else null,
        ).factsLine()
    val fill = if (day.studied) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurface.copy(alpha = UNFINISHED_ALPHA)

    Column(
        modifier.clearAndSetSemantics { contentDescription = spoken },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            if (minutes > 0) formatNumber(minutes.toDouble(), locale) else "",
            maxLines = 1,
            softWrap = false,
            style = MaterialTheme.zoonkType.eyebrow,
        )
        Box(
            Modifier
                .fillMaxWidth()
                .height(COLUMN_HEIGHT)
                .clip(COLUMN_SHAPE)
                .background(MaterialTheme.colorScheme.surfaceContainerHigh),
            contentAlignment = Alignment.BottomCenter,
        ) {
            if (minutes > 0 || day.studied) {
                val share = (day.seconds.toFloat() / most).coerceAtLeast(LEAST_FILL)
                Box(
                    Modifier
                        .fillMaxWidth()
                        .fillMaxHeight(share)
                        .clip(COLUMN_SHAPE)
                        .background(fill),
                )
            }
        }
        WeekDayLetter(weekdayNames(locale).narrow.getValue(weekday), today)
    }
}

/** A row with nothing to say isn't drawn, so a light week is a short list. */
@Composable
private fun WeekAdded(
    recap: WeeklyRecap,
    onCollection: () -> Unit,
) {
    val ate = recap.buddyAte
    val wins = recap.badges.size
    val tier = MedalTier.reachedBy(recap.challengeWins).takeIf { wins > 0 }
    val chevronSpace = tier != null
    val improved = stringResource(R.string.recap_most_improved)
    val rows =
        buildList<@Composable () -> Unit> {
            recap.stagesCompleted.forEach { stage ->
                add { AddedRow(stageName(stage), null, chevronSpace) { StatusMark(MarkStatus.Done) } }
            }
            addCount(R.string.recap_new_topics, LearnKind.Lesson, ate.newIdeas, chevronSpace)
            addCount(R.string.recap_reviews_done, LearnKind.Review, ate.reviews, chevronSpace)
            addCount(R.string.recap_mistakes_fixed, LearnKind.Mistakes, ate.fixes, chevronSpace)
            tier?.let { reached ->
                add {
                    AddedRow(
                        stringResource(R.string.collection_challenge_wins),
                        formatNumber(wins.toDouble(), currentLocale()),
                        onClick = onCollection,
                    ) { WinsMedal(reached) }
                }
            }
            recap.turnaround?.let { grown ->
                add {
                    val locale = currentLocale()
                    val grew =
                        stringResource(
                            R.string.recap_most_improved_value,
                            grown.name,
                            formatPercent(grown.from, locale),
                            formatPercent(grown.to, locale),
                        )
                    AddedRow(grew, null, chevronSpace) {
                        PlaceMark(R.drawable.ic_trending_up, Modifier.semantics { contentDescription = improved })
                    }
                }
            }
        }

    Column {
        rows.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider()
            row()
        }
    }
}

/** Wider than the other rows' marks so its rim shows the tier; it keeps their slot, so labels share one edge. */
@Composable
private fun WinsMedal(tier: MedalTier) {
    val slot = rowMarkSize()
    Box(Modifier.size(slot), contentAlignment = Alignment.Center) { ChallengeMedal(tier, Modifier.requiredSize(slot * MEDAL_SCALE)) }
}

private fun MutableList<@Composable () -> Unit>.addCount(
    label: Int,
    kind: LearnKind,
    count: Long,
    chevronSpace: Boolean,
) {
    if (count == 0L) return
    add {
        AddedRow(stringResource(label), formatNumber(count.toDouble(), currentLocale()), chevronSpace) { KindMark(kind) }
    }
}

/** Beside the challenge wins, which open the collection, the other rows keep its chevron's room so their values end with its. */
@Composable
private fun AddedRow(
    label: String,
    value: String?,
    chevronSpace: Boolean = false,
    onClick: (() -> Unit)? = null,
    mark: @Composable () -> Unit,
) {
    ListRow(
        headline = { Text(label) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        leading = mark,
        meta = value?.let { { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data) } },
        chevronSpace = chevronSpace,
    )
}

@Composable
private fun WeekAddedLoading() {
    Column(verticalArrangement = Arrangement.spacedBy(28.dp)) {
        repeat(LOADING_ROWS) { Skeleton(Modifier.width(160.dp).height(16.dp)) }
    }
}

@Composable
private fun WeekAddedFailed(onRetry: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(R.string.country_load_failed),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        LoadFailureRetry(onRetry = onRetry, inBar = false)
    }
}

/** Whole minutes, so a day with any time never reads as none. */
private fun Long.wholeMinutes(): Int = ceil(this / SECONDS_PER_MINUTE).toInt()

private const val SECONDS_PER_MINUTE = 60.0
private const val LEAST_FILL = 0.08f
private const val UNFINISHED_ALPHA = 0.2f
private const val LOADING_ROWS = 3
private const val MEDAL_SCALE = 1.25f
private val COLUMN_HEIGHT = 80.dp
private val COLUMN_SHAPE = RoundedCornerShape(ZoonkRadius.lg)
