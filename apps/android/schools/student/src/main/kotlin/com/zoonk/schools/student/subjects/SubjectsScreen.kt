package com.zoonk.schools.student.subjects

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.OpenMySubjectsOutput
import com.zoonk.schools.api.models.OpenMySubjectsOutputSubjectsInner
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.OwnMarksPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SubjectPage
import com.zoonk.schools.student.study.PAGE_WIDTH
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.schoolSubject
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** A student's subjects, the certificates they've earned and, once a teacher shared some, their marks. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SubjectsScreen(
    store: StudentStore,
    navigator: SchoolNavigator,
) {
    val state by store.subjects.collectShown()
    val isRefreshing by store.subjects.isRefreshing.collectAsStateWithLifecycle()
    val certificates by store.certificates.collectShown()
    val marks by store.marks.collectShown()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = {
        listOf(store.subjects, store.certificates, store.marks).forEach { scope.launch { it.refresh() } }
    }

    TabRootScaffold { bars ->
        PullToRefreshBox(isRefreshing && state is LoadState.Loaded, refresh, Modifier.padding(bars).fillMaxSize()) {
            when (val shown = state) {
                is LoadState.Loaded -> {
                    Column(
                        Modifier.verticalScroll(rememberBarScrollState()).centeredColumn(PAGE_WIDTH).padding(pagePadding()),
                        Arrangement.spacedBy(32.dp),
                    ) {
                        PageTitleRow(stringResource(R.string.school_place_subjects))
                        Subjects(shown.value, navigator)
                        DaySection(stringResource(R.string.school_certificates), certificates.value?.certificates.orEmpty()) { one ->
                            ListRow(
                                headline = { Text(one.title) },
                                onClick = { navigator.open(CertificatePage(one.code)) },
                                leading = { MarkIcon(ZoonkR.drawable.ic_workspace_premium) },
                            )
                        }
                        marks.value?.shared?.let { shared ->
                            Box(Modifier.fillMaxWidth()) {
                                val name = shared.paper.words.myMarks
                                OutlinedButton(onClick = { navigator.open(OwnMarksPage(name)) }) { Text(name) }
                            }
                        }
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
}

@Composable
private fun Subjects(
    mine: OpenMySubjectsOutput,
    navigator: SchoolNavigator,
) {
    if (mine.subjects.isEmpty()) {
        Text(
            stringResource(R.string.school_nothing_yet),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
        return
    }
    val language = currentLocale().language
    DayRows(mine.subjects) { subject ->
        val name = subject.name.readName(language, mine.languages)
        SubjectLine(subject, name, onOpen = { navigator.open(SubjectPage(subject.id, name)) })
    }
}

@Composable
private fun SubjectLine(
    subject: OpenMySubjectsOutputSubjectsInner,
    name: String,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { Text(name) },
        onClick = onOpen,
        leading = { SubjectGlyph(schoolSubject(subject.key)) },
        meta =
            subject.share?.let { share ->
                {
                    val done = stringResource(R.string.school_goal_share, formatPercent(share, currentLocale()))
                    Meter(share.toFloat(), Modifier.width(96.dp), contentDescription = done)
                }
            },
        chevron = true,
    )
}
