package com.zoonk.schools.today

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.KeyToCheck
import com.zoonk.schools.api.models.OpenTownOutput
import com.zoonk.schools.api.models.StudentsHere
import com.zoonk.schools.api.models.TownSchool
import com.zoonk.schools.api.models.TownTest
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.OutsideMark
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.WaitingCards
import com.zoonk.schools.ui.WaitingList
import com.zoonk.schools.ui.WaitingThing
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import java.time.Instant
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

@Composable
internal fun TownDay(
    day: OpenTownOutput,
    store: TodayStore,
    navigator: SchoolNavigator,
) {
    val openSchoolPage = rememberOpenSchoolPage()
    val now by rememberNow()
    val needs =
        day.schools
            .mapNotNull { school -> school.findNeed(now)?.let { school to it } }
            .sortedByDescending { (school, _) -> school.start == TownSchool.Start.READY }
    val first = needs.firstOrNull()
    if (first != null) {
        val (school, need) = first
        val detail by remember(school.id, store) { store.townSchool(school.id) }.collectShown()
        val leader =
            detail.value
                ?.leaders
                .orEmpty()
                .firstOrNull { it.phone != null }
        val phone = leader?.phone
        val context = LocalContext.current
        SchoolCover(
            school.name,
            PictureKind.School,
            line = factsLine(need.say(), leader?.phoneShown),
            ground = CoverGround.Needed,
            art = { SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = it) },
        ) {
            if (phone != null) {
                CoverButton(stringResource(R.string.school_town_call, leader.name)) { context.reach(Intent.ACTION_DIAL, "tel:$phone") }
            } else {
                CoverButton(stringResource(R.string.school_town_see)) { navigator.open(TownSchoolPage(school.id, school.name)) }
            }
        }
    } else if (day.schools.isNotEmpty()) {
        val title = if (day.schools.any { it.here != null }) R.string.school_town_fine else R.string.school_town_today
        SchoolCover(stringResource(title), PictureKind.Nothing, ground = CoverGround.Calm)
    }
    val waiting =
        day.keysToCheck.map { key ->
            WaitingThing(stringResource(R.string.school_today_key_to_check), PictureKind.LoginCode, sayAbout(key)) {
                openSchoolPage("results/rounds/${key.roundId}/${key.roundTestId}")
            }
        } +
            day.tests.map { test ->
                val done = pluralStringResource(R.plurals.school_today_classes_done, test.of.toInt(), test.done.toInt(), test.of.toInt())
                WaitingThing(test.title, PictureKind.Test, factsLine(showRoundDays(test.firstDay, test.lastDay, test.today), done)) {
                    openSchoolPage("results/rounds/${test.roundId}")
                }
            } +
            needs.drop(1).map { (school, need) ->
                WaitingThing(school.name, PictureKind.School, need.say(), art = {
                    SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = it)
                }) {
                    navigator.open(TownSchoolPage(school.id, school.name))
                }
            }
    var all by rememberSaveable { mutableStateOf(false) }
    WaitingCards(waiting) { all = true }
    if (all) {
        TitledSheet(stringResource(R.string.school_today_waiting), onDismiss = { all = false }) {
            WaitingList(
                waiting.map { card ->
                    card.copy(open = {
                        all = false
                        card.open()
                    })
                },
            )
        }
    }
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
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        EveryoneHere(schools)
        DayList(
            schools,
            nameOf = { it.name },
            hasNeed = { it.findNeed(now) != null },
            words =
                DayListWords(
                    title = stringResource(R.string.school_town_schools),
                    all = stringResource(R.string.school_town_all),
                    find = stringResource(R.string.school_town_find),
                    needs = stringResource(R.string.school_town_to_look_at),
                    nothing = stringResource(R.string.school_town_not_found),
                ),
        ) { school -> SchoolRow(school, school.findNeed(now), onOpen = { onOpen(school) }) }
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
    val here = school.here?.let { stringResource(R.string.school_today_attendance_taken, it.here, it.of) }
    val studied = if (school.start == TownSchool.Start.READY) sayStudied(school) else null
    Box(Modifier.width(156.dp)) {
        Door(
            school.name,
            art = { SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = it) },
            line = listOfNotNull(need?.say(), here, studied).factsLine().ifEmpty { null },
            onClick = onOpen,
        )
    }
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

/** "Mathematics, Grade 6". */
@Composable
private fun sayAbout(key: KeyToCheck): String {
    val language = currentLocale().language
    return listOf(key.subjectName, key.gradeName).joinToString { it.readName(language, key.languages) }
}
