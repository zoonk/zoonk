package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.schools.R
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.TopCard
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showTestDays
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.android.R as ZoonkR

/**
 * A test many classes take, first on somebody's day: its days, its name, what it's about, and the page of the web's
 * where they go on with it.
 */
@Composable
internal fun TestCard(
    days: String,
    title: String,
    about: String,
    action: String,
    page: String,
    school: ShownSchool? = null,
    /** How far it is, from 0 to 1, which [about] says too. */
    share: Float? = null,
) {
    val openSchoolPage = rememberOpenSchoolPage()
    TopCard {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            MarkIcon(R.drawable.ic_assignment)
            Text(days, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            school?.let { SchoolCrest(it, size = 20.dp, isNamed = true) }
        }
        Text(title, style = MaterialTheme.typography.headlineSmall)
        Text(about, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        share?.let { Meter(it) }
        Button(
            { openSchoolPage(page) },
            Modifier.fillMaxWidth(),
            trailingIcon = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) },
            size = ButtonSize.Large,
        ) {
            Text(action)
        }
    }
}

/** The days classes can still take one on. */
@Composable
internal fun showRoundDays(
    firstDay: LocalDate,
    lastDay: LocalDate,
    today: LocalDate,
): String {
    val now = today.toJavaLocalDate()
    val last = lastDay.toJavaLocalDate()
    return showTestDays(showNearDay(last, now), last, firstDay.toJavaLocalDate(), now)
}
