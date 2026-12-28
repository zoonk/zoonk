package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMessage
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.data.ClassesStore
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.showClockTime
import com.zoonk.schools.ui.showNearDay
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

/** A teacher's classes in one list, or a school's by grade, at the school the menu shows. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClassesScreen(
    store: ClassesStore,
    navigator: SchoolNavigator,
) {
    val school = LocalPeopleHere.current.school ?: return
    val list = remember(school.id) { store.list(school.id) }
    val state by list.collectShown()
    val isRefreshing by list.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { scope.launch { list.refresh() } }

    TabRootScaffold { padding ->
        PullToRefreshBox(isRefreshing && state is LoadState.Loaded, refresh, Modifier.padding(padding).fillMaxSize()) {
            ResourceContent(state, onRetry = refresh) { Classes(it, onOpen = navigator::open) }
        }
    }
}

@Composable
private fun Classes(
    list: ListClassesOutput,
    onOpen: (ClassPage) -> Unit,
) {
    if (list.classes.isEmpty()) {
        return StatusMessage(ZoonkR.drawable.ic_group, stringResource(R.string.school_classes_none), description = null) {}
    }
    val locale = currentLocale()
    val yours = stringResource(R.string.school_classes_yours)
    val nobody = stringResource(R.string.school_classes_nobody)
    val groups = remember(list, locale, yours, nobody) { list.toGroups(locale.language, yours, nobody) }
    PageColumn(gap = 28.dp) {
        PageTitleRow(stringResource(R.string.school_place_classes))
        groups.forEach { group ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                group.name?.let { SectionHeader(it) }
                DayRows(group.rows) { row -> ClassLine(row, list.today?.toJavaLocalDate()) { onOpen(ClassPage(row.classId, row.name)) } }
            }
        }
    }
}

@Composable
private fun ClassLine(
    row: ClassRow,
    today: LocalDate?,
    onOpen: () -> Unit,
) {
    val students = pluralStringResource(R.plurals.school_classes_students, row.students, row.students)
    val next =
        if (row.next == null || today == null) {
            null
        } else {
            stringResource(
                R.string.school_classes_next,
                showNearDay(row.next.day.toJavaLocalDate(), today),
                showClockTime(row.next.starts),
            ).labelCased(currentLocale())
        }
    ListRow(
        headline = { Text(row.name) },
        onClick = onOpen,
        supporting = { Text(factsLine(row.about, students)) },
        meta = next?.let { { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) } },
    )
}
