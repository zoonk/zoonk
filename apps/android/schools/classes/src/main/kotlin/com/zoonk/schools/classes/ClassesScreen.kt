package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.OutlinedIconButton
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
import com.zoonk.schools.api.models.SeeSchoolDayOutput
import com.zoonk.schools.api.models.SeeSchoolDayOutputClassesInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.today.end
import com.zoonk.schools.today.start
import com.zoonk.schools.ui.CircleState
import com.zoonk.schools.ui.ClassCard
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.circleAt
import com.zoonk.schools.ui.isClassNameCut
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showClockTime
import com.zoonk.schools.ui.showNearDay
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.Instant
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
    // How many are here, for whoever sees attendance.
    val day = remember(school) { if ("attendance" in school.areas) app.today.school(school.id) else null }
    val state by list.collectShown()
    val isRefreshing by list.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { listOfNotNull(list, day).forEach { scope.launch { it.refresh() } } }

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
                Classes(list, day, app, onOpen = navigator::open)
            }
        }
    }
    if (root) TabRootScaffold { body(it) } else PageScaffold(onBack = { navigator.back() }) { body(it) }
}

@Composable
private fun Classes(
    list: ListClassesOutput,
    schoolDay: Resource<SeeSchoolDayOutput>?,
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
    val grades = groups.filterNot { it.isMine }
    val attendance = if (grades.isEmpty()) null else schoolDay?.collectShown()?.value?.value
    // On a day without classes the circles say nothing.
    val hereToday = attendance?.takeIf { it.day == it.today }?.classes.orEmpty()
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val grade = (grades.find { it.name == picked } ?: grades.firstOrNull()).takeIf { grades.sumOf { it.rows.size } > EASY_TO_SEE }
    PageColumn(gap = 28.dp) {
        PageTitleRow(stringResource(R.string.school_place_classes)) {
            if (add && list.classes.isNotEmpty()) {
                OutlinedIconButton({ web("classes/new") }) {
                    Icon(painterResource(ZoonkR.drawable.ic_add), stringResource(R.string.school_class_new))
                }
            }
        }
        if (list.classes.isEmpty()) {
            if (add) {
                SchoolCover(stringResource(R.string.school_classes_first), PictureKind.School) {
                    CoverButton(stringResource(R.string.school_class_new), inBrowser = true) { web("classes/new") }
                }
            } else {
                SchoolCover(stringResource(R.string.school_classes_none), PictureKind.Nothing, ground = CoverGround.Calm)
            }
        }
        groups.filter { it.isMine || grade == null || it == grade }.forEach { group ->
            if (group == grade) GradePicker(grades, grade) { picked = it }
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
                        val own = taught[row.classId]
                        val topic =
                            next?.plans?.firstOrNull()?.title ?: own
                                ?.subjects
                                ?.firstOrNull()
                                ?.topic
                                ?.title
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
                            hereToday.find { it.id == row.classId }.takeUnless { group.isMine },
                            now,
                        ) { onOpen(ClassPage(row.classId, row.name)) }
                    }
                }
            }
        }
    }
}

/** As many as somebody finds one in at a glance. With more, the grades narrow them. */
private const val EASY_TO_SEE = 20

@Composable
private fun GradePicker(
    grades: List<ClassGroup>,
    current: ClassGroup,
    onPick: (String?) -> Unit,
) = FlowRow(
    Modifier.fillMaxWidth().selectableGroup(),
    horizontalArrangement = Arrangement.spacedBy(8.dp),
    verticalArrangement = Arrangement.spacedBy(8.dp),
) {
    for (grade in grades) {
        val name = grade.name.orEmpty()
        Box(
            Modifier
                .clip(CircleShape)
                .selectable(grade == current, role = Role.RadioButton) { onPick(grade.name) }
                .semantics { contentDescription = name },
        ) {
            ClassCircle(
                name,
                Modifier.clearAndSetSemantics {},
                state = if (grade == current) CircleState.Picked else CircleState.Plain,
            )
        }
    }
}

@Composable
private fun ListedClass(
    row: ClassRow,
    today: LocalDate?,
    about: String?,
    on: Boolean,
    /** Today's attendance, for whoever sees it. */
    attendance: SeeSchoolDayOutputClassesInner?,
    now: Instant,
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
        line =
            attendance?.came?.let { stringResource(R.string.school_look_here, it.here, it.of) }
                ?: next ?: row.teachers?.takeIf { isClassNameCut(row.name) },
        state = if (on) CircleState.Now else attendance?.circleAt(now) ?: CircleState.Plain,
        onOpen = onOpen,
    )
}
