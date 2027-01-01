package com.zoonk.schools.today

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.OpenTownSchoolOutput
import com.zoonk.schools.api.models.OpenTownSchoolOutputLeadersInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage
import com.zoonk.schools.ui.CircleState
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.ThingHead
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
        ResourcePage(stringResource(R.string.school_town_schools), school, state, onBack = { navigator.back() }) { TownSchoolParts(it) }
    }
}

/** Who runs it, its day and its classes, the town's tests there and what the web draws of its results. */
@Composable
private fun TownSchoolParts(school: OpenTownSchoolOutput) {
    val openSchoolPage = rememberOpenSchoolPage()
    PageColumn(gap = 28.dp) {
        val leaders = school.leaders
        val first = leaders?.firstOrNull()
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            ThingHead(
                school.name,
                line =
                    when {
                        first != null -> first.line()
                        leaders != null -> stringResource(R.string.school_town_no_principal)
                        else -> null
                    },
                art = { SchoolCrest(ShownSchool(school.name, school.color, school.crestUrl), size = it) },
            )
            for (leader in leaders.orEmpty()) {
                if (leader != first) Text(leader.line())
                Reach(leader)
            }
        }
        Classes(school)
        if (school.tests.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SectionHeader(stringResource(R.string.school_today_tests))
                Doors {
                    for (test in school.tests) {
                        Door(
                            test.title,
                            PictureKind.Test,
                            line = pluralStringResource(R.plurals.school_town_took, test.of.toInt(), test.done, test.of),
                            inBrowser = true,
                        ) { openSchoolPage("results/rounds/${test.roundId}") }
                    }
                }
            }
        }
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
    DayRow(
        factsLine(stringResource(R.string.school_place_teacher_training), stringResource(R.string.school_town_period)),
        ZoonkR.drawable.ic_school,
        formatMinutes(minutes.toInt(), currentLocale()),
    )
}

@Composable
private fun OpenTownSchoolOutputLeadersInner.line() =
    factsLine(name, phoneShown, if (isIn) null else stringResource(R.string.school_town_not_in))

@Composable
private fun Reach(leader: OpenTownSchoolOutputLeadersInner) {
    val context = LocalContext.current
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        leader.phone?.let { phone ->
            ContactButton(stringResource(R.string.school_town_call, leader.name), ZoonkR.drawable.ic_call) {
                context.reach(Intent.ACTION_DIAL, "tel:$phone")
            }
        }
        leader.email?.let { email ->
            val label = stringResource(R.string.school_town_email, leader.name)
            ContactButton(
                stringResource(R.string.school_town_write),
                ZoonkR.drawable.ic_mail,
                Modifier.semantics { contentDescription = label },
                primary = leader.phone == null,
            ) { context.reach(Intent.ACTION_SENDTO, "mailto:$email") }
        }
    }
}

@Composable
private fun ContactButton(
    text: String,
    @DrawableRes icon: Int,
    modifier: Modifier = Modifier,
    primary: Boolean = true,
    onClick: () -> Unit,
) {
    if (primary) {
        Button(onClick, modifier, leadingIcon = { ButtonIcon(icon) }) { Text(text) }
    } else {
        OutlinedButton(onClick, modifier, leadingIcon = { ButtonIcon(icon) }) { Text(text) }
    }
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
    val late = school.lateAt?.let { it.toJavaInstant() <= now } == true
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        HereHeading(
            stringResource(R.string.school_place_classes),
            school.here,
            if (late) stringResource(R.string.school_student_no_days) else null,
            partial =
                classes.any {
                    it.here ==
                        null
                },
        )
        if (classes.isEmpty()) {
            SchoolCover(stringResource(R.string.school_town_no_students), PictureKind.LoginCard, ground = CoverGround.Calm)
        } else {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                for (one in classes) {
                    Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
                        ClassCircle(
                            one.name,
                            size = 72.dp,
                            state =
                                if (one.here == null &&
                                    late
                                ) {
                                    CircleState.Untaken
                                } else {
                                    CircleState.Plain
                                },
                        )
                        val came = one.here
                        if (came !=
                            null
                        ) {
                            CameToday(came)
                        } else {
                            Text(
                                one.students?.toString() ?: stringResource(R.string.school_town_few_students),
                                style = MaterialTheme.zoonkType.data,
                            )
                        }
                    }
                }
            }
        }
    }
}
