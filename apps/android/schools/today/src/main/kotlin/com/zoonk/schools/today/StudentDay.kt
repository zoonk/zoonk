package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.components.SubjectLabel
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.schoolSubject
import com.zoonk.schools.ui.showComingDay
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

/** A student's Today: one thing to do, what's due, and nothing about what they owe. */
@Composable
internal fun StudentDay(day: OpenMyDayOutput) {
    val today = day.today.toJavaLocalDate()
    val locale = currentLocale()
    val catchUp = day.catchUp

    // A day that passed isn't shown: something late is simply next.
    val dueDay = { item: DayItem ->
        item.dueOn
            ?.let(LocalDate::parse)
            ?.takeIf { it >= today }
            ?.let { showComingDay(it, today, locale) }
    }
    val first = day.top ?: day.next.firstOrNull()
    val others = if (day.top == null) day.next.drop(1) else day.next
    // Someone who was away starts there, and the class's lesson waits its turn. A test that's open closes, so it comes first.
    val isAwayFirst = catchUp != null && !day.isInClass && first?.kind != AssignmentKind.TEST

    if (first != null && !isAwayFirst) ItemCard(first, day.languages)
    if (catchUp != null) {
        TopCard {
            Text(stringResource(R.string.school_today_away), style = MaterialTheme.typography.headlineSmall)
            DayDetail(catchUp.joinToString { formatDate(LocalDate.parse(it.day), locale, DateStyle.Weekday, today) })
        }
    }
    if (first == null && catchUp == null) AllDone(stringResource(R.string.school_today_all_done))

    val due = if (isAwayFirst) listOfNotNull(first) + day.due else day.due
    DaySection(stringResource(R.string.school_today_to_do), due) { ItemRow(it, end = dueDay(it), hasLetter = it.hasWords) }
    DaySection(stringResource(R.string.school_today_from_teacher), day.replies) { ItemRow(it, isLetter = true) }
    DaySection(stringResource(R.string.school_today_tests), day.tests) {
        val end =
            when {
                it.isAgain -> stringResource(R.string.school_today_try_again)
                it.isMissed -> stringResource(R.string.school_today_with_teacher)
                else -> dueDay(it)
            }
        ItemRow(it, end)
    }
    DaySection(stringResource(R.string.school_today_next_lessons), others) { ItemRow(it) }
}

/** The one thing to do now. */
@Composable
private fun ItemCard(
    item: DayItem,
    languages: List<String>,
) {
    TopCard {
        SubjectLabel(schoolSubject(item.subject.key), item.subject.name.readName(currentLocale().language, languages))
        Text(item.title, style = MaterialTheme.typography.headlineSmall)
        item.minutes?.let { DayDetail(stringResource(R.string.school_today_minutes, it.toInt())) }
    }
}

@Composable
private fun ItemRow(
    item: DayItem,
    end: String? = null,
    hasLetter: Boolean = false,
    isLetter: Boolean = false,
) {
    ListRow(
        headline = { Text(item.title) },
        leading = {
            if (isLetter) {
                MarkIcon(ZoonkR.drawable.ic_mail, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                SubjectGlyph(schoolSubject(item.subject.key))
            }
        },
        trailing =
            if (end == null && !hasLetter) {
                null
            } else {
                {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        // The teacher wrote about it and would like another try.
                        if (hasLetter) {
                            val from = stringResource(R.string.school_today_from_teacher)
                            MarkIcon(ZoonkR.drawable.ic_mail, Modifier.semantics { contentDescription = from })
                        }
                        end?.let { DayDetail(it) }
                    }
                }
            },
    )
}
