package com.zoonk.schools.student.subjects

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.schools.R
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.OwnMarksPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SubjectPage
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.readName
import kotlinx.coroutines.launch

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
            ResourceContent(state, onRetry = refresh) { mine ->
                PageColumn {
                    PageTitleRow(stringResource(R.string.school_place_subjects))
                    val earned = certificates.value?.certificates.orEmpty()
                    val shared = marks.value?.shared
                    val language = currentLocale().language
                    var expanded by rememberSaveable { mutableStateOf(false) }
                    if (mine.subjects.isEmpty() && earned.isEmpty() && shared == null) {
                        Text(stringResource(R.string.school_nothing_yet), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Doors {
                        mine.subjects.forEach { subject ->
                            val name = subject.name.readName(language, mine.languages)
                            Door(name, art = {
                                if (subject.language != null) {
                                    KindPicture(PictureKind.Talk, it)
                                } else {
                                    SubjectPicture(subject.key, it, mine.languages)
                                }
                            }) { navigator.open(SubjectPage(subject.id, name)) }
                        }
                        shared?.paper?.words?.myMarks?.let { name ->
                            Door(name, PictureKind.Grades) { navigator.open(OwnMarksPage(name)) }
                        }
                        if (earned.isNotEmpty()) {
                            Door(stringResource(R.string.school_certificates), PictureKind.ReportCard, picked = expanded) {
                                if (earned.size == 1) {
                                    navigator.open(CertificatePage(earned.single().code))
                                } else {
                                    expanded = !expanded
                                }
                            }
                        }
                    }
                    if (expanded && earned.size > 1) {
                        Doors {
                            earned.forEach { one ->
                                Door(one.title, PictureKind.ReportCard) { navigator.open(CertificatePage(one.code)) }
                            }
                        }
                    }
                }
            }
        }
    }
}
