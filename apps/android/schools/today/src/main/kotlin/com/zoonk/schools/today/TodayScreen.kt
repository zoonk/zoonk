package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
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
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.StatusMessage
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.data.AttendanceStore
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.rememberOpenSchoolPage
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** Whoever is signed in opens on their own day, and only theirs is asked for. */
@Composable
fun TodayScreen(
    store: TodayStore,
    attendance: AttendanceStore,
    navigator: SchoolNavigator,
    family: FamilyOnToday,
    /** A student's, which their own module draws. */
    studentDay: @Composable ColumnScope.(OpenMyDayOutput) -> Unit,
) {
    val who = LocalPeopleHere.current.current?.who ?: return
    TabRootScaffold { padding ->
        val modifier = Modifier.padding(padding)
        when (who.kind) {
            WhoAmIOutput.Kind.STUDENT -> OwnDay(store.student, modifier, studentDay)

            WhoAmIOutput.Kind.FAMILY -> OwnDay(store.family, modifier) { FamilyDay(it, who.schools, family, isOnly = true) }

            WhoAmIOutput.Kind.ADULT -> AdultDay(who, store, attendance, navigator, family, modifier)

            // A kind of person newer than this build has no day here to show.
            WhoAmIOutput.Kind.UNKNOWN_DEFAULT_OPEN_API -> NoSchool(modifier)
        }
    }
}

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
    val worksHere = who.schools.any { it.roles.isNotEmpty() }
    val hasFamily = who.schools.any { it.isFamily }
    val howItWent = viewModel { HowItWentViewModel(store) }
    when {
        worksHere && hasFamily -> {
            // Collected out here so both are asked for at once.
            val children by store.family.collectShown()
            OwnDay(store.teacher, modifier) {
                TeacherDay(it, onPhone, isOffline, howItWent, navigator)
                (children as? LoadState.Loaded)?.let { loaded -> FamilyDay(loaded.value, who.schools, family, isOnly = false) }
            }
        }

        worksHere -> {
            OwnDay(store.teacher, modifier) { TeacherDay(it, onPhone, isOffline, howItWent, navigator) }
        }

        hasFamily -> {
            OwnDay(store.family, modifier) { FamilyDay(it, who.schools, family, isOnly = true) }
        }

        else -> {
            NoSchool(modifier)
        }
    }
}

/** Joining a school and opening one are the web's. */
@Composable
private fun NoSchool(modifier: Modifier) {
    val openSchoolPage = rememberOpenSchoolPage()
    val outside: @Composable () -> Unit = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) }
    StatusMessage(ZoonkR.drawable.ic_school, stringResource(R.string.school_none), description = null, modifier) {
        Button({ openSchoolPage("join") }, trailingIcon = outside, size = ButtonSize.Large) {
            Text(stringResource(R.string.school_none_code))
        }
        OutlinedButton({ openSchoolPage("new") }, trailingIcon = outside, size = ButtonSize.Large) {
            Text(stringResource(R.string.school_none_add))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun <T : Any> OwnDay(
    day: Resource<T>,
    modifier: Modifier,
    content: @Composable ColumnScope.(T) -> Unit,
) {
    val state by day.collectShown()
    val isRefreshing by day.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { scope.launch { day.refresh() } }

    PullToRefreshBox(isRefreshing && state is LoadState.Loaded, refresh, modifier.fillMaxSize()) {
        when (val shown = state) {
            is LoadState.Loaded -> {
                Column(
                    Modifier.verticalScroll(rememberBarScrollState()).centeredColumn(PAGE_WIDTH).padding(pagePadding()),
                    Arrangement.spacedBy(32.dp),
                ) {
                    PageTitleRow(stringResource(R.string.school_place_today))
                    content(shown.value)
                }
            }

            is LoadState.Failed -> {
                LoadFailedMessage(onRetry = refresh)
            }

            else -> {
                PageLoading()
            }
        }
    }
}
