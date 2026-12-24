package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.verticalScroll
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
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMessage
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.data.ClassesStore
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.schoolSubject
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

private val PAGE_WIDTH = 720.dp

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
            when (val shown = state) {
                is LoadState.Loaded -> Classes(shown.value, onOpen = navigator::open)
                is LoadState.Failed -> LoadFailedMessage(onRetry = refresh)
                else -> PageLoading()
            }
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
    val language = currentLocale().language
    val yours = stringResource(R.string.school_classes_yours)
    val groups = remember(list, language, yours) { list.toGroups(language, yours) }
    Column(
        Modifier.verticalScroll(rememberBarScrollState()).centeredColumn(PAGE_WIDTH).padding(pagePadding()),
        Arrangement.spacedBy(28.dp),
    ) {
        PageTitleRow(stringResource(R.string.school_place_classes))
        groups.forEach { group ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                group.name?.let { SectionHeader(it) }
                Column(Modifier.bleed(16.dp).dividedRows()) {
                    group.rows.forEachIndexed { index, row ->
                        if (index > 0) ListDivider()
                        ClassLine(row, onOpen = { onOpen(ClassPage(row.classId, row.name, row.subjectId)) })
                    }
                }
            }
        }
    }
}

@Composable
private fun ClassLine(
    row: ClassRow,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { Text(row.name) },
        onClick = onOpen,
        leading = row.subjectKey?.let { { SubjectGlyph(schoolSubject(it)) } },
        supporting = row.subjectName?.let { { Text(it) } },
        meta =
            row.progress?.let { share ->
                {
                    val said = stringResource(R.string.school_classes_taught, formatPercent(share.toDouble(), currentLocale()))
                    Meter(share, Modifier.width(72.dp), contentDescription = said)
                }
            },
        trailing = {
            Text(
                pluralStringResource(R.plurals.school_classes_students, row.students, row.students),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data,
            )
        },
        chevron = true,
    )
}
