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
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.SeeSchoolDayOutput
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
import com.zoonk.schools.ui.shown
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import com.zoonk.android.R as ZoonkR

/** The classes a teacher teaches, in every school of theirs, then the rest of the school's by grade. */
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
    val refresh: () -> Unit = { listOfNotNull(list, app.today.teacher, day).forEach { scope.launch { it.refresh() } } }

    val body: @Composable (PaddingValues) -> Unit = { padding ->
        PullToRefreshBox(isRefreshing && state is LoadState.Loaded, refresh, Modifier.padding(padding).fillMaxSize()) {
            ResourceContent(state, onRetry = refresh) { Classes(it, day, app, onOpen = navigator::open) }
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
    val nobody = stringResource(R.string.school_classes_nobody)
    val grades = remember(list, locale, nobody) { list.toGroups(locale.language, nobody) }
    val day =
        app.today.teacher
            .collectShown()
            .value.value
    val own = remember(list, day) { listOwnClasses(list, day) }
    val attendance = if (grades.isEmpty()) null else schoolDay?.collectShown()?.value?.value
    // On a day without classes the circles say nothing.
    val hereToday = attendance?.takeIf { it.day == it.today }?.classes.orEmpty()
    val now by rememberNow()
    PageColumn(gap = 28.dp) {
        PageTitleRow(stringResource(R.string.school_place_classes)) {
            if (add && own.size + grades.size > 0) {
                OutlinedIconButton({ web("classes/new") }) {
                    Icon(painterResource(ZoonkR.drawable.ic_add), stringResource(R.string.school_class_new))
                }
            }
        }
        if (own.isEmpty() && grades.isEmpty()) {
            if (add) {
                SchoolCover(stringResource(R.string.school_classes_first), PictureKind.School) {
                    CoverButton(stringResource(R.string.school_class_new), inBrowser = true) { web("classes/new") }
                }
            } else {
                SchoolCover(stringResource(R.string.school_classes_none), PictureKind.Nothing, ground = CoverGround.Calm)
            }
        }
        if (own.isNotEmpty()) OwnClasses(own, day, list, now, onOpen)
        OtherClasses(grades, isUnderOwn = own.isNotEmpty()) { row ->
            val here = hereToday.find { it.id == row.classId }
            ClassCard(
                row.name,
                row.teachers,
                line =
                    here?.came?.let { stringResource(R.string.school_look_here, it.here, it.of) }
                        ?: row.teachers?.takeIf { isClassNameCut(row.name) },
                state = here?.circleAt(now) ?: CircleState.Plain,
            ) { onOpen(ClassPage(row.classId, row.name)) }
        }
    }
}

/** Each with what it's about next and when. */
@Composable
private fun OwnClasses(
    own: List<ClassRow>,
    day: ListTodayOutput?,
    list: ListClassesOutput,
    now: Instant,
    onOpen: (ClassPage) -> Unit,
) {
    val locale = currentLocale()
    val schools = remember(day) { day?.schools.orEmpty().associateBy { it.id } }
    val meetings = remember(day) { day?.meetings.orEmpty().groupBy { it.classId } }
    val taught = remember(day) { day?.classes.orEmpty().associateBy { it.classId } }
    Doors {
        for (row in own) {
            val school = schools[row.schoolId]
            val today = school?.let { now.atZone(ZoneId.of(it.timeZone)).toLocalDate() } ?: list.today?.toJavaLocalDate()
            val theirs = meetings[row.classId].orEmpty()
            val isOn =
                theirs.any { meeting ->
                    val start = meeting.start
                    val end = meeting.end
                    start != null && end != null && start <= now && now < end
                }
            val subjects = taught[row.classId]?.subjects.orEmpty()
            val next = subjects.firstOrNull()
            val topic =
                theirs
                    .find { it.day.toJavaLocalDate() == row.day && it.starts == row.starts }
                    ?.plans
                    ?.firstOrNull()
                    ?.title ?: next?.topic?.title
            // What they give there next, or the one thing they give there.
            val subject = next?.takeIf { row.day != null || subjects.size == 1 }?.subjectName
            ClassCard(
                row.name,
                topic ?: subject?.readName(locale.language, theirs.firstOrNull()?.languages ?: list.languages),
                line = if (isOn) stringResource(R.string.school_today_now) else row.showNext(today),
                state = if (isOn) CircleState.Now else CircleState.Plain,
                crest = school?.takeIf { schools.size > 1 }?.shown,
            ) { onOpen(ClassPage(row.classId, row.name)) }
        }
    }
}

@Composable
private fun ClassRow.showNext(today: LocalDate?): String? {
    if (day == null || starts == null || today == null) return null
    if (day == today) return showClockTime(starts)
    return "${showNearDay(day, today)} ${showClockTime(starts)}".labelCased(currentLocale())
}

/** As many as somebody finds one in at a glance. With more, the grades narrow them. */
private const val EASY_TO_SEE = 20

/** The rest of a school's, by grade, with who has each. */
@Composable
private fun OtherClasses(
    grades: List<ClassGroup>,
    isUnderOwn: Boolean,
    card: @Composable (ClassRow) -> Unit,
) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val isLong = grades.sumOf { it.rows.size } > EASY_TO_SEE
    val current = grades.find { it.name == picked } ?: grades.firstOrNull()
    val others = stringResource(R.string.school_classes_others)
    if (isLong && current != null) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (isUnderOwn) SectionHeader(others)
            GradePicker(grades, current) { picked = it }
        }
    }
    for (grade in if (isLong) listOfNotNull(current) else grades) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            (grade.name ?: others.takeIf { isUnderOwn && !isLong })?.let { SectionHeader(it) }
            Doors { for (row in grade.rows) card(row) }
        }
    }
}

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
