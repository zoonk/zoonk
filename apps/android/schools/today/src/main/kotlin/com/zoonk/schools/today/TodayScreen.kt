package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.data.AttendanceStore
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.InBrowserIcon
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.rememberOpenSchoolPage
import kotlinx.coroutines.launch

/** Whoever is signed in opens on their own day, and only theirs is asked for. */
@Composable
fun TodayScreen(
    store: TodayStore,
    attendance: AttendanceStore,
    navigator: SchoolNavigator,
    family: FamilyOnToday,
    /** All there is for whoever only pays for the school, after their own children. */
    bill: (@Composable (isAlone: Boolean) -> Unit)?,
    /** A student's, which their own module draws. */
    studentDay: @Composable ColumnScope.(OpenMyDayOutput) -> Unit,
) {
    val who = LocalPeopleHere.current.current?.who ?: return
    TabRootScaffold { padding ->
        val modifier = Modifier.padding(padding)
        when (who.kind) {
            WhoAmIOutput.Kind.STUDENT -> {
                OwnDay(store.student, modifier, content = studentDay)
            }

            WhoAmIOutput.Kind.FAMILY -> {
                OnlyFamilyDay(who, store, family, modifier)
            }

            WhoAmIOutput.Kind.ADULT -> {
                if (bill == null) {
                    AdultDay(who, store, attendance, navigator, family, modifier)
                } else if (who.schools.any { it.isFamily }) {
                    OnlyFamilyDay(who, store, family, modifier) { bill(false) }
                } else {
                    Box(modifier) { PageColumn { bill(true) } }
                }
            }

            // A kind of person newer than this build has no day here to show.
            WhoAmIOutput.Kind.UNKNOWN_DEFAULT_OPEN_API -> {
                NoSchool(modifier)
            }
        }
    }
}

private const val ATTENDANCE = "attendance"

/** A teacher's own children come under their day, from whichever school they go to. */
@Composable
private fun AdultDay(
    who: WhoAmIOutput,
    store: TodayStore,
    attendance: AttendanceStore,
    navigator: SchoolNavigator,
    family: FamilyOnToday,
    modifier: Modifier,
) {
    val onPhone by attendance.onPhone.collectAsStateWithLifecycle(emptyList())
    val fresh by store.teacher.freshState.collectAsStateWithLifecycle()
    val isOffline = fresh == LoadState.Failed(ApiError.Network)
    val howItWent = viewModel { HowItWentViewModel(store) }
    val scope = rememberCoroutineScope()
    val worksHere = who.schools.any { it.roles.isNotEmpty() }
    val hasFamily = who.schools.any { it.isFamily }
    val hasTown =
        who.schools.any { it.kind == WhoAmIOutputSchoolsInner.Kind.NETWORK && ("classes" in it.areas || "rounds" in it.areas) }
    val town = if (hasTown) store.town.collectShown().value else null
    // The day of the school their menu shows. Whoever has only some of its classes is answered with nothing.
    val school = LocalPeopleHere.current.school?.takeIf { it.kind == WhoAmIOutputSchoolsInner.Kind.SCHOOL && ATTENDANCE in it.areas }
    val classes = school?.let { store.school(it.id) }
    val classesRead = classes?.collectShown()?.value
    val hasNoClasses = classesRead == LoadState.Empty || (classesRead as? LoadState.Loaded)?.value?.classes?.isEmpty() == true
    // An empty day says so only once the town's own and the school's are empty too.
    val hasMore =
        (town != null && (town as? LoadState.Loaded)?.value?.run { schools.isEmpty() && tests.isEmpty() } != true) ||
            (classes != null && !hasNoClasses)
    val beside = listOfNotNull(store.town.takeIf { hasTown }, classes, store.family.takeIf { hasFamily })
    val ownDay: @Composable (ListTodayOutput) -> Unit = {
        TeacherDay(it, onPhone, isOffline, howItWent, navigator, hasMore)
        when (town) {
            is LoadState.Loaded -> TownDay(town.value, store, navigator)
            is LoadState.Failed -> DidNotLoad(onRetry = { scope.launch { store.town.refresh() } })
            else -> Unit
        }
        when (classesRead) {
            is LoadState.Loaded -> {
                if (!hasNoClasses) {
                    ClassesToday(
                        classesRead.value,
                        schoolId = school.id,
                        mayTake = school.areas[ATTENDANCE] == SchoolAreaAction.CHANGE,
                        showCover = !it.hasClasses && town == null,
                        navigator,
                    )
                }
            }

            is LoadState.Failed -> {
                if (!it.hasClasses || !isOffline || classesRead.error != ApiError.Network) {
                    DidNotLoad(onRetry = { scope.launch { classes.refresh() } })
                }
            }

            // Whoever teaches has their own day to look at, and may never have the school's.
            LoadState.Idle, LoadState.Loading -> {
                if (!it.hasClasses) Skeleton(Modifier.fillMaxWidth().height(120.dp))
            }

            else -> {}
        }
    }
    when {
        worksHere && hasFamily -> {
            // Collected out here so both are asked for at once.
            val children by store.family.collectShown()
            OwnDay(store.teacher, modifier, beside) {
                ownDay(it)
                (children as? LoadState.Loaded)?.let { loaded -> FamilyDay(loaded.value, who.schools, family, isOnly = false) }
            }
        }

        worksHere -> {
            OwnDay(store.teacher, modifier, beside) { ownDay(it) }
        }

        hasFamily -> {
            OnlyFamilyDay(who, store, family, modifier)
        }

        else -> {
            NoSchool(modifier)
        }
    }
}

/** A parent who doesn't also work at a school, or only pays for it, which comes after. */
@Composable
private fun OnlyFamilyDay(
    who: WhoAmIOutput,
    store: TodayStore,
    family: FamilyOnToday,
    modifier: Modifier,
    after: @Composable () -> Unit = {},
) = OwnDay(store.family, modifier, bar = { FamilyAwayBar(it, family.onAway) }) {
    FamilyDay(it, who.schools, family, isOnly = true)
    after()
}

/** Joining a school and opening one are the web's. */
@Composable
private fun NoSchool(modifier: Modifier) {
    val openSchoolPage = rememberOpenSchoolPage()
    val outside: @Composable () -> Unit = { InBrowserIcon() }
    Box(modifier) {
        PageColumn {
            SchoolCover(stringResource(R.string.school_none), PictureKind.School) {
                FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
                    Button({ openSchoolPage("new") }, Modifier.weight(1f), trailingIcon = outside, size = ButtonSize.Large) {
                        Text(stringResource(R.string.school_none_add))
                    }
                    OutlinedButton({ openSchoolPage("join") }, Modifier.weight(1f), trailingIcon = outside, size = ButtonSize.Large) {
                        Text(stringResource(R.string.school_none_code))
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun <T : Any> OwnDay(
    day: Resource<T>,
    modifier: Modifier,
    /** What else the page shows, read again with it. */
    beside: List<Resource<*>> = emptyList(),
    /** Stays at the bottom while the page scrolls. */
    bar: @Composable (T) -> Unit = {},
    content: @Composable ColumnScope.(T) -> Unit,
) {
    val state by day.collectShown()
    val isRefreshing by day.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { (listOf(day) + beside).forEach { scope.launch { it.refresh() } } }

    PullToRefreshBox(isRefreshing && state is LoadState.Loaded, refresh, modifier.fillMaxSize()) {
        ResourceContent(state, onRetry = refresh) { shown ->
            Column {
                Box(Modifier.weight(1f)) { PageColumn { content(shown) } }
                bar(shown)
            }
        }
    }
}
