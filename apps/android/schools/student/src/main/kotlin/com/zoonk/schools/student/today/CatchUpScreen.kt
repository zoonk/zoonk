package com.zoonk.schools.student.today

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.student.work.ItemRow
import com.zoonk.schools.student.work.StartButton
import com.zoonk.schools.student.work.rememberItemOpener
import com.zoonk.schools.ui.AllDone
import com.zoonk.schools.ui.DaySection
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

/** What the class did on each day they weren't here, in order. What they've done since is gone from it. */
@Composable
internal fun CatchUpScreen(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val opener = rememberItemOpener(app, navigator)
    ReadPage(
        stringResource(R.string.school_today_away),
        app.today.student,
        onBack = { navigator.back() },
        bottomBar = { day ->
            day.catchUp.orEmpty().firstNotNullOfOrNull { it.items.firstOrNull() }?.let { first ->
                { TaskActions { main -> StartButton(first, opener, main) } }
            }
        },
    ) { day ->
        val days = day.catchUp.orEmpty().filter { it.items.isNotEmpty() }
        if (days.isEmpty()) AllDone(stringResource(R.string.school_today_back_with_class))
        val today = day.today.toJavaLocalDate()
        days.forEach { missed ->
            DaySection(formatDate(LocalDate.parse(missed.day), currentLocale(), DateStyle.Weekday, today), missed.items) { item ->
                ItemRow(item, opener, end = item.minutes?.let { stringResource(R.string.school_today_minutes, it.toInt()) })
            }
        }
    }
}
