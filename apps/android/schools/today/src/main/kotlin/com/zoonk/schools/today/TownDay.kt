package com.zoonk.schools.today

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.KeyToCheck
import com.zoonk.schools.api.models.OpenTownTestsOutput
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.android.R as ZoonkR

/**
 * A town office's day while its schools take a test, as the web's: how far they are with the one that ends first, then
 * the others, then the keys to look at.
 */
@Composable
internal fun TownDay(day: OpenTownTestsOutput) {
    day.tests.firstOrNull()?.let { first ->
        TestCard(
            days = showRoundDays(first.firstDay, first.lastDay, first.today),
            title = first.title,
            about = pluralStringResource(R.plurals.school_today_classes_done, first.of.toInt(), first.done.toInt(), first.of.toInt()),
            action = stringResource(R.string.school_today_open_missed),
            page = "results/rounds/${first.roundId}",
            share = first.done.toFloat() / first.of.coerceAtLeast(1),
        )
    }
    val openSchoolPage = rememberOpenSchoolPage()
    val rows: List<@Composable () -> Unit> =
        day.tests.drop(1).map<_, @Composable () -> Unit> {
            {
                DayRow(
                    it.title,
                    R.drawable.ic_assignment,
                    showRoundDays(it.firstDay, it.lastDay, it.today),
                    MaterialTheme.typography.bodySmall,
                    inBrowser = true,
                    onOpen = { openSchoolPage("results/rounds/${it.roundId}") },
                )
            }
        } +
            day.keysToCheck.map {
                {
                    DayRow(
                        stringResource(R.string.school_today_key_to_check),
                        ZoonkR.drawable.ic_key,
                        sayAbout(it),
                        MaterialTheme.typography.bodySmall,
                        inBrowser = true,
                        onOpen = { openSchoolPage("results/rounds/${it.roundId}/${it.roundTestId}") },
                    )
                }
            }
    if (rows.isNotEmpty()) DayRows(rows) { it() }
}

/** "Mathematics, Grade 6". */
@Composable
private fun sayAbout(key: KeyToCheck): String {
    val language = currentLocale().language
    return listOf(key.subjectName, key.gradeName).joinToString { it.readName(language, key.languages) }
}
