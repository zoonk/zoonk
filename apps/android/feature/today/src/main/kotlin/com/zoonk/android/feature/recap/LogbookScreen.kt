package com.zoonk.android.feature.recap

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.today.WeekDayRing
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.characters.ChallengeMedal
import com.zoonk.android.ui.characters.MedalTier
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.ListRowChevronSpace
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WeekDayCell
import com.zoonk.android.ui.components.WeekDaysRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDayRange
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.WeeklyRecap
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import kotlinx.datetime.toKotlinLocalDate
import java.time.LocalDate

/** The week's summary; nothing in it is written by a model. */
@Composable
fun LogbookScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val learner = summary.value
    val goalId = learner?.activeGoalId

    // A guest has no name of their own: their placeholder would read "What a week, Guest!".
    val name =
        learner
            ?.takeIf { !it.identity.isAnonymous }
            ?.account
            ?.name
            ?.split(" ")
            ?.firstOrNull()
            ?.takeIf { it.isNotBlank() }
    // Leaving goes to the buddy, where the week is told; Done goes to today.
    val close = { navigator.showRoot(AppTab.Buddy) }

    if (goalId == null) {
        TaskScaffold(onClose = close) { padding -> PageLoading(Modifier.padding(padding)) }
        return
    }

    val state by app.recap.weeklyRecap[goalId].collectShown()
    val scope = rememberCoroutineScope()

    when (val shown = state) {
        is LoadState.Loaded -> {
            TrackShown(AnalyticsEvent.LogbookViewed)
            Logbook(
                shown.value,
                name,
                onClose = close,
                onStart = { navigator.showRoot(AppTab.Today) },
                onCollection = {
                    navigator.showRoot(AppTab.Buddy)
                    navigator.open(AppRoute.Collection)
                },
            )
        }

        is LoadState.Failed, LoadState.Empty -> {
            TaskScaffold(onClose = close) { padding ->
                LoadFailedMessage(
                    onRetry = { scope.launch { app.recap.weeklyRecap[goalId].refresh() } },
                    modifier = Modifier.padding(padding),
                )
            }
        }

        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = close) { padding -> PageLoading(Modifier.padding(padding)) }
        }
    }
}

/** One screen, read top to bottom; a quiet week or one before the first Sunday has no numbers to show. */
@Composable
internal fun Logbook(
    recap: WeeklyRecap,
    learnerName: String?,
    onClose: () -> Unit,
    onStart: () -> Unit,
    onCollection: () -> Unit,
) {
    val studied = recap.ready && recap.days.any { it.studied }
    val scroll = rememberScrollState()
    var span by remember { mutableStateOf<PageSpan?>(null) }

    ResultScreen {
        BoxWithConstraints(Modifier.onPageSpan { span = it }) {
            val pages = spreadFold(maxWidth, span) != null

            TaskScaffold(
                onClose = onClose,
                title = { Text(weekRange(recap), fontWeight = FontWeight.Medium) },
                bottomBar = {
                    TaskActionBar {
                        TaskActions { main -> Button(onClick = onStart, modifier = main) { Text(stringResource(R.string.recap_start)) } }
                    }
                },
            ) { padding ->
                if (pages) {
                    ResultPages(
                        modifier = Modifier.padding(padding),
                        withMoment = false,
                        columnModifier = Modifier.taskColumn(),
                        done = { WeekSummary(recap, learnerName, studied) },
                        next = {
                            if (studied) WeekRows(recap, onCollection)
                            WeekUpNext(recap)
                        },
                    )
                } else {
                    Box(Modifier.fillMaxSize().padding(padding).verticalScroll(scroll), contentAlignment = Alignment.TopCenter) {
                        Column(Modifier.taskColumn().padding(vertical = 24.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                            WeekSummary(recap, learnerName, studied)
                            if (studied) WeekRows(recap, onCollection)
                            WeekUpNext(recap)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun WeekSummary(
    recap: WeeklyRecap,
    learnerName: String?,
    studied: Boolean,
) {
    WeekRings(recap)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text =
                when {
                    !studied && recap.ready -> stringResource(R.string.recap_quiet_week)
                    !studied -> stringResource(R.string.recap_first_summary)
                    learnerName != null -> stringResource(R.string.recap_what_a_week_name, learnerName)
                    else -> stringResource(R.string.recap_what_a_week)
                },
            modifier = Modifier.pageTitle(),
            style = MaterialTheme.typography.headlineMedium,
        )
        val line =
            when {
                studied -> recap.phasesFinished.firstOrNull()?.let { phaseFinishedLine(it.name) }
                recap.ready -> stringResource(R.string.recap_fresh_week)
                else -> null
            }
        if (line != null) Text(line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    }
    if (studied) WeekReadouts(recap)
}

@Composable
private fun phaseFinishedLine(name: String): String =
    if (name.lastOrNull() in sentenceEnds) {
        stringResource(R.string.recap_phase_finished_punctuated, name)
    } else {
        stringResource(R.string.recap_phase_finished, name)
    }

private val sentenceEnds = setOf('.', '!', '?', '…')

/** Main's `WeekReadouts`: the week's time and questions large, a gain over the week before under one of them. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WeekReadouts(recap: WeeklyRecap) {
    val locale = currentLocale()
    val minutes = recap.comparison.minutes.toInt()
    val questions = recap.comparison.questions.toInt()
    val asked = recap.week.questions.toInt()

    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(40.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Readout(formatMinutes(recap.week.minutes.toInt(), locale), style = MaterialTheme.typography.displaySmall)
            if (minutes > 0) Gain(stringResource(R.string.recap_time_more, formatMinutes(minutes, locale)))
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Readout(
                pluralStringResource(R.plurals.recap_questions_count, asked, formatNumber(asked.toDouble(), locale)),
                style = MaterialTheme.typography.displaySmall,
            )
            if (minutes <= 0 &&
                questions > 0
            ) {
                Gain(stringResource(R.string.recap_questions_more, formatNumber(questions.toDouble(), locale)))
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

/** Main's `WeekUpNext`: the next lesson as Today's next row, which Start opens. */
@Composable
private fun WeekUpNext(recap: WeeklyRecap) {
    val next = recap.nextFocus ?: return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.recap_up_next))
        ListRow(
            headline = { Text(next.title, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyLarge) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            highlighted = true,
            leading = { KindMark(LearnKind.Lesson) },
        )
    }
}

@Composable
private fun weekRange(recap: WeeklyRecap): String =
    formatDayRange(recap.weekStart.toJavaLocalDate(), recap.weekEnd.toJavaLocalDate(), currentLocale())

@Composable
private fun WeekRings(recap: WeeklyRecap) {
    val studied = recap.days.count { it.studied }
    val locale = currentLocale()
    val description = pluralStringResource(R.plurals.recap_days_studied, studied, studied)
    val today = LocalDate.now().toKotlinLocalDate()

    // Core's day states for the goal, drawn as Today draws its week.
    WeekDaysRow(Modifier.clearAndSetSemantics { contentDescription = description }) {
        recap.days.forEach { day ->
            WeekDayCell(weekdayNames(locale).narrow.getValue(day.date.toJavaLocalDate().dayOfWeek), today = day.isToday) {
                WeekDayRing(day, today)
            }
        }
    }
}

/**
 * A row with nothing to say isn't drawn, so a light week is a short list. The week's challenge wins
 * open the collection, and the rows beside them keep its chevron's room, so their values end with its.
 */
@Composable
private fun WeekRows(
    recap: WeeklyRecap,
    onCollection: () -> Unit,
) {
    val locale = currentLocale()
    val ate = recap.buddyAte
    val wins = recap.badges.size.toLong()
    val tier = MedalTier.reachedBy(maxOf(recap.challengeWins, wins)).takeIf { wins > 0 }
    val chevronSpace = tier != null
    val rows =
        listOfNotNull<@Composable () -> Unit>(
            countRow({ KindMark(LearnKind.Lesson) }, stringResource(R.string.recap_new_topics), ate.newIdeas, chevronSpace),
            countRow({ KindMark(LearnKind.Review) }, stringResource(R.string.recap_reviews_done), ate.reviews, chevronSpace),
            countRow({ KindMark(LearnKind.Mistakes) }, stringResource(R.string.recap_mistakes_fixed), ate.fixes, chevronSpace),
            tier?.let { reached -> { ChallengeWinsRow(reached, wins, onCollection) } },
            recap.turnaround?.let { turnaround ->
                val value =
                    stringResource(
                        R.string.recap_most_improved_value,
                        turnaround.name,
                        formatPercent(turnaround.from, locale),
                        formatPercent(turnaround.to, locale),
                    )
                val label = stringResource(R.string.recap_most_improved)
                ({ NameRow({ PlaceMark(R.drawable.ic_trending_up) }, label, value, chevronSpace) })
            },
        )

    Column {
        rows.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider()
            row()
        }
    }
}

private fun countRow(
    icon: @Composable () -> Unit,
    label: String,
    value: Long,
    chevronSpace: Boolean,
): (@Composable () -> Unit)? = if (value == 0L) null else ({ CountRow(icon, label, value, chevronSpace) })

/** Main's `ChallengeWinsRow`: the week's wins beside the medal as it stood at the week's end, opening the collection. */
@Composable
private fun ChallengeWinsRow(
    tier: MedalTier,
    wins: Long,
    onOpen: () -> Unit,
) {
    WeekRow({ ChallengeMedal(tier, Modifier.size(16.dp)) }, Modifier.clickable(role = Role.Button, onClick = onOpen)) {
        Text(
            stringResource(R.string.collection_challenge_wins),
            modifier = Modifier.weight(1f),
            fontWeight = FontWeight.Medium,
            style = MaterialTheme.typography.bodyLarge,
        )
        Text(
            formatNumber(wins.toDouble(), currentLocale()),
            fontWeight = FontWeight.Medium,
            style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
        )
        ListRowChevron()
    }
}

@Composable
private fun WeekRow(
    icon: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit,
) {
    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .then(modifier)
                .semantics(mergeDescendants = true) {}
                .padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(20.dp), contentAlignment = Alignment.Center) { icon() }
        content()
    }
}

@Composable
private fun CountRow(
    icon: @Composable () -> Unit,
    label: String,
    value: Long,
    chevronSpace: Boolean,
) {
    WeekRow(icon) {
        Text(label, modifier = Modifier.weight(1f), fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyLarge)
        Text(
            formatNumber(value.toDouble(), currentLocale()),
            fontWeight = FontWeight.Medium,
            style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
        )
        if (chevronSpace) ListRowChevronSpace()
    }
}

@Composable
private fun NameRow(
    icon: @Composable () -> Unit,
    label: String,
    value: String,
    chevronSpace: Boolean,
) {
    WeekRow(icon) {
        Text(label, fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyLarge)
        Text(
            value,
            modifier = Modifier.weight(1f),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = layoutEnd(),
            style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
        )
        if (chevronSpace) ListRowChevronSpace()
    }
}
