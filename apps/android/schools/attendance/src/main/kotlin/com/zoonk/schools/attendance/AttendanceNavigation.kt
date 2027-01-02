package com.zoonk.schools.attendance

import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.RollPlace
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.SchoolNavigator
import kotlinx.datetime.LocalDate

fun EntryProviderScope<NavKey>.attendanceEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    entry<AttendancePage> { page ->
        val place = RollPlace(page.classId, page.day?.let(LocalDate::parse), page.slot)
        AttendanceScreen(viewModel { AttendanceViewModel(app.attendance, place, createSavedStateHandle()) }, onBack = { navigator.back() })
    }
}
