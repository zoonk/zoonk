package com.zoonk.schools.classes

import androidx.annotation.StringRes
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.classes.paths.PathsPage
import com.zoonk.schools.classes.paths.PathsScreen
import com.zoonk.schools.navigation.ClassDestination
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.ClassWorkPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import kotlinx.serialization.Serializable

@Serializable
data object AllClassesPage : ClassDestination

@Serializable
internal data class StudentsPage(
    val page: ClassPage,
) : ClassDestination

internal enum class DetailOf(
    @param:StringRes val title: Int,
) {
    Work(R.string.school_student_work),
    Days(R.string.school_student_away),
    Notes(R.string.school_student_notes_page),
    Family(R.string.school_student_family),
}

@Serializable
internal data class StudentDetail(
    val page: StudentPage,
    val part: DetailOf,
) : ClassDestination

/** [onOpenTalk] opens a talk by one of its messages. */
fun EntryProviderScope<NavKey>.classesEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onOpenTalk: (deliveryId: String) -> Unit,
) {
    entry<AllClassesPage> { ClassesScreen(app, navigator, root = false) }
    entry<StudentsPage> { ClassScreen(it.page, app, navigator, students = true) }
    entry<LanguageWeekPage> { LanguageWeek(it, app.classes, navigator) }
    entry<ClassWorkPage> { ClassWork(it.page, app, navigator) }
    entry<ClassPage> { ClassScreen(it, app, navigator) }
    entry<StudentDetail> { StudentScreen(it.page, app, viewModel { NoteViewModel(app.classes) }, navigator, onOpenTalk, it.part) }
    entry<PathsPage> { PathsScreen(it, app, navigator) }
    entry<SkillPage> { SkillScreen(it, app, navigator) }
    entry<StudentPage> { StudentScreen(it, app, viewModel { NoteViewModel(app.classes) }, navigator, onOpenTalk) }
}
