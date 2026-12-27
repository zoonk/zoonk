package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.KeyToCheck
import com.zoonk.schools.api.models.OpenTownOutput
import com.zoonk.schools.api.models.StudentsHere
import com.zoonk.schools.api.models.TownSchool
import com.zoonk.schools.api.models.TownTest
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.OutsideMark
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import java.text.Normalizer
import java.time.Instant
import java.util.Locale
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

/** As many as somebody goes through at once. With more, they look for one by its name. */
private const val EASY_TO_SEE = 12

private const val NEEDS = "needs"

/**
 * A town office's day, as the web's: the tests its schools take and the keys to look at, then every school by name,
 * with who came today and what it needs its office for.
 */
@Composable
internal fun TownDay(
    day: OpenTownOutput,
    navigator: SchoolNavigator,
) {
    val openSchoolPage = rememberOpenSchoolPage()
    val rows: List<@Composable () -> Unit> =
        day.tests.map<_, @Composable () -> Unit> { { TestRow(it) } } +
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
    if (day.schools.isNotEmpty()) TownSchools(day.schools, onOpen = { navigator.open(TownSchoolPage(it.id, it.name)) })
}

/** A test a town's schools are taking, with its days and how many classes are done. The web's to open. */
@Composable
internal fun TestRow(test: TownTest) {
    val openSchoolPage = rememberOpenSchoolPage()
    val done = pluralStringResource(R.plurals.school_today_classes_done, test.of.toInt(), test.done.toInt(), test.of.toInt())
    ListRow(
        headline = { Text(test.title) },
        onClick = { openSchoolPage("results/rounds/${test.roundId}") },
        leading = { MarkIcon(R.drawable.ic_assignment, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        supporting = { Text(showRoundDays(test.firstDay, test.lastDay, test.today)) },
        meta = { Text(done, style = MaterialTheme.typography.bodySmall) },
        trailing = { OutsideMark() },
    )
}

@Composable
private fun TownSchools(
    schools: List<TownSchool>,
    onOpen: (TownSchool) -> Unit,
) {
    val now by rememberNow()
    val typed = rememberTextFieldState()
    var onlyNeeds by rememberSaveable { mutableStateOf(false) }
    val needs = schools.filter { it.findNeed(now) != null }
    val words = typed.text.toString().toSearched()
    val shown = (if (onlyNeeds) needs else schools).filter { words in it.name.toSearched() }

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        EveryoneHere(schools)
        if (schools.size > EASY_TO_SEE) {
            OutlinedTextField(
                typed,
                placeholder = { Text(stringResource(R.string.school_town_find)) },
                leadingIcon = { MarkIcon(ZoonkR.drawable.ic_search) },
            )
            if (needs.isNotEmpty()) {
                FilterChips(
                    listOf(
                        FilterTab(null, stringResource(R.string.school_town_all), schools.size.toLong(), selected = !onlyNeeds),
                        FilterTab(NEEDS, stringResource(R.string.school_town_to_look_at), needs.size.toLong(), selected = onlyNeeds),
                    ),
                    label = stringResource(R.string.school_town_schools),
                    onSelect = { onlyNeeds = it == NEEDS },
                    counts = true,
                )
            }
        }
        if (shown.isEmpty()) {
            Text(
                stringResource(R.string.school_town_not_found),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        } else {
            DayRows(shown) { school -> SchoolRow(school, school.findNeed(now), onOpen = { onOpen(school) }) }
        }
    }
}

/** Everyone who's at school today, in the schools that said so far. */
@Composable
private fun EveryoneHere(schools: List<TownSchool>) {
    val said = schools.mapNotNull { it.here }
    if (said.isEmpty()) return SectionHeader(stringResource(R.string.school_town_schools))
    HereToday(
        StudentsHere(here = said.sumOf { it.here }, of = said.sumOf { it.of }),
        pluralStringResource(R.plurals.school_town_schools_counted, said.size, said.size),
    )
}

/** How many came, big, over what was counted so far. */
@Composable
internal fun HereToday(
    came: StudentsHere,
    counted: String,
) {
    Column(Modifier.semantics(mergeDescendants = true) { heading() }, Arrangement.spacedBy(2.dp)) {
        Readout(
            stringResource(R.string.school_today_attendance_taken, came.here.toInt(), came.of.toInt()),
            style = MaterialTheme.typography.headlineMedium,
        )
        Text(counted, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

/** How many came, at the end of a school's or a class's row. */
@Composable
internal fun CameToday(came: StudentsHere) {
    Text(
        stringResource(R.string.school_today_attendance_taken, came.here.toInt(), came.of.toInt()),
        style = MaterialTheme.zoonkType.data,
    )
}

/** How many students, and never a number for a handful of them. */
@Composable
internal fun sayStudents(count: Long?): String =
    count?.let { pluralStringResource(R.plurals.school_classes_students, it.toInt(), it.toInt()) }
        ?: stringResource(R.string.school_town_few_students)

/** How many study there, or how many of them were counted while only some classes took attendance. */
@Composable
private fun sayStudied(school: TownSchool): String {
    val counted = school.here?.of?.toInt()
    val all = school.students?.toInt()
    if (counted == null || all == null || counted >= all) return sayStudents(school.students)
    return stringResource(R.string.school_town_counted, counted, all)
}

/** Something only the town's office can move, with the mark every such thing has. */
@Composable
internal fun NeedLine(words: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        MarkIcon(ZoonkR.drawable.ic_error, size = 14.dp, tint = MaterialTheme.zoonk.warning)
        Text(words, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun SchoolRow(
    school: TownSchool,
    need: SchoolNeed?,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { Text(school.name) },
        onClick = onOpen,
        leading = { SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = 32.dp) },
        supporting = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                if (school.start == TownSchool.Start.READY) Text(sayStudied(school))
                need?.let { NeedLine(it.say()) }
            }
        },
        meta = school.here?.let { { CameToday(it) } },
    )
}

/** The one thing a school needs its town's office for now, the one that holds back the others first. */
internal sealed interface SchoolNeed {
    data object NobodyIn : SchoolNeed

    data object NoStudents : SchoolNeed

    data object Attendance : SchoolNeed

    data class Test(
        val title: String,
    ) : SchoolNeed
}

internal fun TownSchool.findNeed(now: Instant): SchoolNeed? =
    when {
        start == TownSchool.Start.NOBODY_IN -> SchoolNeed.NobodyIn
        start == TownSchool.Start.NO_STUDENTS -> SchoolNeed.NoStudents
        lateAt?.let { it.toJavaInstant() <= now } == true -> SchoolNeed.Attendance
        else -> testToGive?.let(SchoolNeed::Test)
    }

@Composable
private fun SchoolNeed.say(): String =
    when (this) {
        SchoolNeed.NobodyIn -> stringResource(R.string.school_town_nobody_in)
        SchoolNeed.NoStudents -> stringResource(R.string.school_town_no_students)
        SchoolNeed.Attendance -> stringResource(R.string.school_town_attendance_missing)
        is SchoolNeed.Test -> stringResource(R.string.school_town_test_to_give, title)
    }

private val ACCENTS = Regex("\\p{Mn}+")

/** "sao joao" for "São João", for both sides of a search. */
private fun String.toSearched(): String =
    Normalizer
        .normalize(this, Normalizer.Form.NFD)
        .replace(ACCENTS, "")
        .lowercase(Locale.ROOT)
        .trim()

/** "Mathematics, Grade 6". */
@Composable
private fun sayAbout(key: KeyToCheck): String {
    val language = currentLocale().language
    return listOf(key.subjectName, key.gradeName).joinToString { it.readName(language, key.languages) }
}
