package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.today.end
import com.zoonk.schools.today.start
import com.zoonk.schools.ui.CircleState
import com.zoonk.schools.ui.ClassCard
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.isClassNameCut
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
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
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    root: Boolean = true,
) {
    val school = LocalPeopleHere.current.school ?: return
    val list = remember(school.id) { app.classes.list(school.id) }
    val state by list.collectShown()
    val isRefreshing by list.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { scope.launch { list.refresh() } }

    var opened by rememberSaveable(school.id) { mutableStateOf(false) }
    val body: @Composable (PaddingValues) -> Unit = { padding ->
        PullToRefreshBox(isRefreshing && state is LoadState.Loaded, refresh, Modifier.padding(padding).fillMaxSize()) {
            ResourceContent(state, onRetry = refresh) { list ->
                val only = list.classes.singleOrNull()
                if (root && only != null && !opened) {
                    LaunchedEffect(only.id) {
                        opened = true
                        navigator.open(ClassPage(only.id, only.name))
                    }
                }
                Classes(list, app, onOpen = navigator::open)
            }
        }
    }
    if (root) TabRootScaffold { body(it) } else PageScaffold(onBack = { navigator.back() }) { body(it) }
}

@Composable
private fun Classes(
    list: ListClassesOutput,
    app: SchoolsContainer,
    onOpen: (ClassPage) -> Unit,
) {
    val web = rememberOpenSchoolPage()
    val add =
        LocalPeopleHere.current.school
            ?.areas
            ?.get("classes") == SchoolAreaAction.CHANGE
    val locale = currentLocale()
    val yours = stringResource(R.string.school_classes_yours)
    val nobody = stringResource(R.string.school_classes_nobody)
    val groups = remember(list, locale, yours, nobody) { list.toGroups(locale.language, yours, nobody) }
    val now by rememberNow()
    val day =
        if (list.classes.any { one -> one.subjects.any { it.isMine } }) {
            app.today.teacher
                .collectShown()
                .value.value
        } else {
            null
        }
    val schedule = remember(day) { day?.meetings.orEmpty().groupBy { it.classId } }
    val taught = remember(day) { day?.classes.orEmpty().associateBy { it.classId } }
    PageColumn(gap = 28.dp) {
        PageTitleRow(stringResource(R.string.school_place_classes)) {
            if (add && list.classes.isNotEmpty()) {
                IconButton({ web("classes/new") }) {
                    Icon(painterResource(ZoonkR.drawable.ic_add), stringResource(R.string.school_class_new))
                }
            }
        }
        if (list.classes.isEmpty()) {
            if (add) {
                SchoolCover(stringResource(R.string.school_classes_first), PictureKind.School) {
                    CoverButton(stringResource(R.string.school_class_new)) { web("classes/new") }
                }
            } else {
                SchoolCover(stringResource(R.string.school_classes_none), PictureKind.Nothing, ground = CoverGround.Calm)
            }
        }
        groups.forEach { group ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                group.name?.let { SectionHeader(it) }
                Doors {
                    for (row in group.rows) {
                        val meetings = schedule[row.classId].orEmpty()
                        val on =
                            meetings.firstOrNull { meeting ->
                                val start = meeting.start
                                val end = meeting.end
                                start != null && end != null && start <= now && now < end
                            }
                        val next = meetings.find { it.day == row.next?.day && it.starts == row.next.starts }
                        val upcoming = day?.next?.takeIf { it.classId == row.classId && it.day == row.next?.day }
                        val topic = next?.plans?.firstOrNull()?.title ?: upcoming?.plans?.firstOrNull()?.title
                        val own = taught[row.classId]
                        val subject =
                            own
                                ?.subjects
                                ?.firstOrNull()
                                ?.takeIf { own.next != null || own.subjects.size == 1 }
                                ?.subjectName
                                ?.readName(locale.language, list.languages)
                        ListedClass(
                            row,
                            list.today?.toJavaLocalDate(),
                            row.teachers ?: topic ?: subject,
                            on != null,
                        ) { onOpen(ClassPage(row.classId, row.name)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun ListedClass(
    row: ClassRow,
    today: LocalDate?,
    about: String?,
    on: Boolean,
    onOpen: () -> Unit,
) {
    val next =
        when {
            on -> {
                stringResource(R.string.school_today_now)
            }

            row.next == null || today == null -> {
                null
            }

            row.next.day.toJavaLocalDate() == today -> {
                showClockTime(row.next.starts)
            }

            else -> {
                stringResource(
                    R.string.school_classes_next,
                    showNearDay(row.next.day.toJavaLocalDate(), today),
                    showClockTime(row.next.starts),
                ).labelCased(currentLocale())
            }
        }
    ClassCard(
        row.name,
        about,
        line = next ?: row.teachers?.takeIf { isClassNameCut(row.name) },
        state = if (on) CircleState.Now else CircleState.Plain,
        onOpen = onOpen,
    )
}
