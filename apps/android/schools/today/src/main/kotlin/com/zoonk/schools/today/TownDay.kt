package com.zoonk.schools.today

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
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
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.LocalHasAlarm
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
        val title =
            if (!LocalHasAlarm.current &&
                day.schools.any { it.here != null }
            ) {
                R.string.school_town_fine
            } else {
                R.string.school_town_today
            }
        SchoolCover(stringResource(title), PictureKind.Nothing, ground = CoverGround.Calm)
    }
    val schools =
        needs.map { (school, need) ->
            WaitingThing(school.name, PictureKind.School, need.say(), art = {
                SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = it)
            }) {
                navigator.open(TownSchoolPage(school.id, school.name))
            }
        }
    val waiting =
        day.keysToCheck.map { key ->
            WaitingThing(stringResource(R.string.school_today_key_to_check), PictureKind.LoginCode, sayAbout(key)) {
                openSchoolPage("results/rounds/${key.roundId}/${key.roundTestId}")
            }
        } +
            day.tests.map { test ->
                val done = pluralStringResource(R.plurals.school_town_took, test.of.toInt(), test.done.toInt(), test.of.toInt())
                WaitingThing(test.title, PictureKind.Test, done) {
                    openSchoolPage("results/rounds/${test.roundId}")
                }
            } +
            schools.drop(1)
    var all by rememberSaveable { mutableStateOf(false) }
    WaitingCards(waiting) { all = true }
    if (all) {
        TitledSheet(stringResource(R.string.school_today_waiting), onDismiss = { all = false }) {
            WaitingList(
                (schools.take(1) + waiting).map { card ->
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

@Composable
internal fun HereHeading(
    title: String,
    came: StudentsHere?,
    other: String? = null,
    partial: Boolean = false,
    open: (() -> Unit)? = null,
) {
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, itemVerticalAlignment = Alignment.CenterVertically) {
        if (open == null) {
            SectionHeader(title)
        } else {
            TextButton(open, edge = ButtonEdge.Start) {
                SectionHeader(title)
                ListRowChevron()
            }
        }
        val count =
            came?.let { stringResource(if (partial) R.string.school_today_here_so_far else R.string.school_look_here, it.here, it.of) }
                ?: other
        count?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data) }
    }
}

@Composable
private fun TownSchools(
    schools: List<TownSchool>,
    onOpen: (TownSchool) -> Unit,
) {
    val now by rememberNow()
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        val said = schools.mapNotNull { it.here }
        val web = rememberOpenSchoolPage()
        HereHeading(
            stringResource(R.string.school_town_schools),
            if (said.isEmpty()) null else StudentsHere(here = said.sumOf { it.here }, of = said.sumOf { it.of }),
            partial = said.size < schools.size,
            open = { web("schools") },
        )
        DayList(
            schools,
            cards = true,
            nameOf = { it.name },
            hasNeed = { it.findNeed(now) != null },
            words =
                DayListWords(
                    find = stringResource(R.string.school_town_find),
                    needs = { pluralStringResource(R.plurals.school_town_to_look_at, it, it) },
                    nothing = stringResource(R.string.school_town_not_found),
                ),
        ) { school -> SchoolCard(school, onOpen = { onOpen(school) }) }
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

/** Something only the town's office can move, with the mark every such thing has. */
@Composable
internal fun NeedLine(words: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        MarkIcon(ZoonkR.drawable.ic_error, size = 14.dp, tint = MaterialTheme.zoonk.warning)
        Text(words, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun SchoolCard(
    school: TownSchool,
    onOpen: () -> Unit,
) {
    val here = school.here
    val label = here?.let { stringResource(R.string.school_look_here, it.here, it.of) } ?: stringResource(R.string.school_student_no_days)
    Door(
        school.name,
        art = { SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = it) },
        detail = {
            Meter(
                if (here != null && here.of > 0) here.here.toFloat() / here.of else 0f,
                modifier = Modifier.width(64.dp),
                contentDescription = label,
            )
        },
        onClick = onOpen,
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

/** "Mathematics, Grade 6". */
@Composable
private fun sayAbout(key: KeyToCheck): String {
    val language = currentLocale().language
    return listOf(key.subjectName, key.gradeName).joinToString { it.readName(language, key.languages) }
}
