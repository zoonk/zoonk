package com.zoonk.schools.today

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.schools.R
import com.zoonk.schools.api.models.OpenTownSchoolOutput
import com.zoonk.schools.api.models.OpenTownSchoolOutputClassesInner
import com.zoonk.schools.api.models.OpenTownSchoolOutputLeadersInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import kotlinx.serialization.Serializable
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

/** One school of a town, for the town's office. */
@Serializable
data class TownSchoolPage(
    val schoolId: String,
    val name: String,
) : SchoolPage

fun EntryProviderScope<NavKey>.townEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    entry<TownSchoolPage> { page ->
        val school = remember(page.schoolId) { app.today.townSchool(page.schoolId) }
        val state by school.collectShown()
        ResourcePage(page.name, school, state, onBack = { navigator.back() }) { TownSchoolParts(it) }
    }
}

/** Who runs it, its day and its classes, the town's tests there and what the web draws of its results. */
@Composable
private fun TownSchoolParts(school: OpenTownSchoolOutput) {
    val openSchoolPage = rememberOpenSchoolPage()
    PageColumn(gap = 28.dp) {
        school.leaders?.let { Leaders(it) }
        Classes(school)
        DaySection(stringResource(R.string.school_today_tests), school.tests) { TestRow(it) }
        val links: List<@Composable () -> Unit> =
            buildList {
                if (school.hasResults) add { ResultsRow { openSchoolPage("schools/${school.id}") } }
                school.trainingMinutes?.takeIf { it > 0 }?.let { add { TrainingRow(it) } }
            }
        if (links.isNotEmpty()) DayRows(links) { it() }
    }
}

@Composable
private fun ResultsRow(onOpen: () -> Unit) {
    DayRow(stringResource(R.string.school_town_results), ZoonkR.drawable.ic_bar_chart, inBrowser = true, onOpen = onOpen)
}

@Composable
private fun TrainingRow(minutes: Long) {
    DayRow(stringResource(R.string.school_town_training), ZoonkR.drawable.ic_school, formatMinutes(minutes.toInt(), currentLocale()))
}

@Composable
private fun Leaders(leaders: List<OpenTownSchoolOutputLeadersInner>) {
    if (leaders.isEmpty()) return NeedLine(stringResource(R.string.school_town_no_principal))
    val context = LocalContext.current
    DayRows(leaders) { leader ->
        ListRow(
            headline = { Text(leader.name) },
            leading = { PersonFace(leader.id, initialsOf(leader.name)) },
            supporting = {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(stringResource(R.string.school_role_principal))
                    if (!leader.isIn) NeedLine(stringResource(R.string.school_town_not_in))
                }
            },
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    leader.phone?.let {
                        Reach(ZoonkR.drawable.ic_call, stringResource(R.string.school_town_call, leader.name)) {
                            context.reach(Intent.ACTION_DIAL, "tel:$it")
                        }
                    }
                    leader.email?.let {
                        Reach(ZoonkR.drawable.ic_mail, stringResource(R.string.school_town_email, leader.name)) {
                            context.reach(Intent.ACTION_SENDTO, "mailto:$it")
                        }
                    }
                }
            },
        )
    }
}

@Composable
private fun Reach(
    @DrawableRes icon: Int,
    label: String,
    onClick: () -> Unit,
) {
    OutlinedIconButton(onClick) { Icon(painterResource(icon), contentDescription = label, Modifier.size(18.dp)) }
}

/** In the phone's own dialer or mail, which they still press. */
internal fun Context.reach(
    action: String,
    address: String,
) {
    try {
        startActivity(Intent(action, address.toUri()))
    } catch (_: ActivityNotFoundException) {
        // A tablet with neither has the web's page, which writes both out.
    }
}

@Composable
private fun Classes(school: OpenTownSchoolOutput) {
    val now by rememberNow()
    val order = remember(school) { school.grades.map { it.key } }
    val classes = remember(school) { school.classes.sortedBy { order.indexOf(it.gradeKeys.firstOrNull()) } }
    val counted = school.counted.toInt()

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        school.here?.let { HereToday(it, pluralStringResource(R.plurals.school_town_classes_counted, counted, counted)) }
        if (school.here == null && school.lateAt?.let { it.toJavaInstant() <= now } == true) {
            NeedLine(stringResource(R.string.school_town_attendance_missing))
        }
        if (classes.isEmpty()) {
            NeedLine(stringResource(R.string.school_town_no_students))
        } else {
            DayRows(classes) { ClassRow(it, school) }
        }
    }
}

@Composable
private fun ClassRow(
    one: OpenTownSchoolOutputClassesInner,
    school: OpenTownSchoolOutput,
) {
    val language = currentLocale().language
    val grades = school.grades.filter { it.key in one.gradeKeys }.joinToString { it.name.readName(language, school.languages) }
    ListRow(
        headline = { Text(one.name) },
        supporting = { Text(factsLine(grades, one.students?.let { sayStudents(it) })) },
        meta = one.here?.let { { CameToday(it) } },
    )
}
