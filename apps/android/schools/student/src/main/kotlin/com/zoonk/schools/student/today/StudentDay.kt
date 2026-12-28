package com.zoonk.schools.student.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.label
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SubjectLabel
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.labelCased
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.CatchUpPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.buddy.PickBuddyCard
import com.zoonk.schools.student.buddy.look
import com.zoonk.schools.student.buddy.named
import com.zoonk.schools.student.buddy.ownBuddy
import com.zoonk.schools.student.work.ItemOpener
import com.zoonk.schools.student.work.ItemRow
import com.zoonk.schools.student.work.StartButton
import com.zoonk.schools.student.work.rememberItemOpener
import com.zoonk.schools.ui.AllDone
import com.zoonk.schools.ui.ClassGoalLine
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.TopCard
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.schoolSubject
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showTestDays
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

/** A student's Today: one thing to do, what's due, and nothing about what they owe. */
@Composable
fun ColumnScope.StudentDay(
    day: OpenMyDayOutput,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val opener = rememberItemOpener(app, navigator)
    val today = day.dayNow()
    val locale = currentLocale()
    val catchUp = day.catchUp

    // A day that passed isn't shown: something late is simply next.
    val dueDay: @Composable (DayItem) -> String? = { item ->
        item.dueOn
            ?.let(LocalDate::parse)
            ?.takeIf { it >= today }
            ?.let { showTestDays(it, item.opensOn?.let(LocalDate::parse), today) }
    }
    val first = day.top ?: day.next.firstOrNull()
    val others = if (day.top == null) day.next.drop(1) else day.next
    // Someone who was away starts there, and the class's lesson waits its turn. A test that's open closes, so it comes first.
    val hasMissed = catchUp.orEmpty().any { it.items.isNotEmpty() }
    val isAwayFirst = hasMissed && !day.isInClass && first?.kind != AssignmentKind.TEST

    // Without lessons there's nothing to do here, only days to know about.
    val hasLessons = LocalPeopleHere.current.hasLessons
    val hasCard = first != null || catchUp != null

    if (hasLessons || hasCard) {
        WithBuddy(hasCard) {
            if (first != null && !isAwayFirst) {
                ItemCard(first, day.languages, opener, days = dueDay(first)?.let { showDue(first, it, today) })
            }
            if (catchUp != null) {
                val days = catchUp.joinToString { formatDate(LocalDate.parse(it.day), locale, DateStyle.Weekday, today) }
                CatchUpCard(days, hasMissed, isFirst = isAwayFirst, onOpen = { navigator.open(CatchUpPage) })
            }
            if (!hasCard) AllDone(stringResource(R.string.school_today_all_done))
            if (hasLessons && ownBuddy() == null) PickBuddyCard(app)
        }
    } else if (listOf(day.events, day.tests, day.replies).all { it.isEmpty() }) {
        Text(
            stringResource(R.string.school_today_nothing_coming),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
    }

    if (day.events.isNotEmpty()) {
        DayRows(day.events) {
            DayRow(it.title, ZoonkR.drawable.ic_calendar_month, showNearDay(it.day.toJavaLocalDate(), today).labelCased(currentLocale()))
        }
    }
    val due = if (isAwayFirst) listOfNotNull(first) + day.due else day.due
    DaySection(stringResource(R.string.school_today_to_do), due) { ItemRow(it, opener, end = dueDay(it), hasLetter = it.hasWords) }
    DaySection(stringResource(R.string.school_today_from_teacher), day.replies) {
        ItemRow(it, opener, mark = { MarkIcon(ZoonkR.drawable.ic_mail, tint = MaterialTheme.colorScheme.onSurfaceVariant) })
    }
    DaySection(stringResource(R.string.school_today_tests), day.tests) {
        val end =
            when {
                it.isAgain -> stringResource(R.string.school_today_try_again)
                it.isMissed -> stringResource(R.string.school_today_with_teacher)
                else -> dueDay(it)
            }
        ItemRow(it, opener, end)
    }
    DaySection(stringResource(R.string.school_today_next_lessons), others) { ItemRow(it, opener) }
    day.goal?.let { ClassGoalLine(it.share.toFloat()) }
}

/** Their buddy stands on the first card's edge, in the title's own row, so it takes no room of its own; with nothing to do, it cheers. */
@Composable
private fun WithBuddy(
    hasCard: Boolean,
    content: @Composable ColumnScope.() -> Unit,
) {
    val buddy = ownBuddy()
    Box(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (buddy != null && !hasCard) {
                StandingBuddy(buddy.look, CHEER_HEIGHT, Modifier.named(buddy), BuddyExpression.Cheer)
            }
            content()
        }
        if (buddy != null && hasCard) {
            StandingBuddy(
                buddy.look,
                STANDING_HEIGHT,
                Modifier
                    .align(Alignment.TopEnd)
                    .padding(end = 20.dp)
                    .above()
                    .named(buddy),
            )
        }
    }
}

/** Drawn on top of whatever it's aligned with, taking no room. */
private fun Modifier.above() =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, 0) { placeable.place(0, -placeable.height) }
    }

private val STANDING_HEIGHT = 64.dp
private val CHEER_HEIGHT = 112.dp

/** A test is on its [days], and anything else is done by its own. */
@Composable
private fun showDue(
    item: DayItem,
    days: String,
    today: LocalDate,
): String {
    val dueOn = item.dueOn?.let(LocalDate::parse)
    return if (dueOn == null || item.kind == AssignmentKind.TEST) days else stringResource(R.string.school_until, showNearDay(dueOn, today))
}

/** The one thing to do now, how long it takes and how long there still is. */
@Composable
private fun ItemCard(
    item: DayItem,
    languages: List<String>,
    opener: ItemOpener,
    days: String?,
) {
    val detail = factsLine(item.minutes?.let { stringResource(R.string.school_today_minutes, it.toInt()) }, days)
    TopCard {
        SubjectLabel(schoolSubject(item.subject.key), item.subject.name.readName(currentLocale().language, languages))
        Text(item.title, style = MaterialTheme.typography.headlineSmall)
        if (detail.isNotEmpty()) DayDetail(detail)
        StartButton(item, opener, Modifier.padding(top = 8.dp).fillMaxWidth())
    }
}

/** For whoever was away: one door to all of it, in the order the class did it. Without [hasToDo] there's only what was on the board. */
@Composable
private fun CatchUpCard(
    days: String,
    hasToDo: Boolean,
    isFirst: Boolean,
    onOpen: () -> Unit,
) {
    TopCard {
        Text(stringResource(R.string.school_today_away), style = MaterialTheme.typography.headlineSmall)
        DayDetail(days)
        val modifier = Modifier.padding(top = 8.dp).fillMaxWidth()
        val label: @Composable () -> Unit = {
            Text(stringResource(if (hasToDo) R.string.school_study_start else R.string.school_today_open_missed))
        }
        if (isFirst) {
            Button(onClick = onOpen, modifier = modifier, size = ButtonSize.Large) { label() }
        } else {
            OutlinedButton(onClick = onOpen, modifier = modifier, size = ButtonSize.Large) { label() }
        }
    }
}
