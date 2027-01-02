package com.zoonk.schools.student.work

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.DayItemOpens
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.LessonPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.page
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** Opens a lesson for the class: it has no page until a student of it gets there first. */
internal class OpenItemViewModel(
    private val students: StudentStore,
) : ViewModel() {
    val visit = Visit()
    val opened = visit.outcome<String>()
    val failed = visit.outcome<Unit>()

    /** The [DayItem.key] of the one on its way. */
    var openingKey by mutableStateOf<String?>(null)
        private set

    fun open(item: DayItem) {
        val lesson = (item.opens as? DayItemOpens.DayItemOpensClassSubjectIdCourseIdLessonIdValue)?.value ?: return
        if (openingKey != null) return
        val asked = visit.number
        openingKey = item.key
        viewModelScope.launch {
            when (val result = students.openLesson(lesson)) {
                is MutationResult.Done -> opened.send(asked, result.value)
                is MutationResult.Failed -> failed.send(asked, Unit)
                MutationResult.Obsolete -> Unit
            }
            openingKey = null
        }
    }
}

/** What a press on something to do leads to, on whatever page lists it. */
internal class ItemOpener(
    private val openingKey: String?,
    private val onOpen: (DayItem) -> Unit,
) {
    fun isOpening(item: DayItem) = item.key == openingKey

    fun open(item: DayItem) = onOpen(item)
}

@Composable
internal fun rememberItemOpener(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
): ItemOpener {
    val model = viewModel { OpenItemViewModel(app.students) }
    VisitOf(model.visit)
    ActOn(model.opened) { navigator.open(LessonPage(it)) }
    ActOn(model.failed) { app.snackbars.show(ZoonkR.string.suggestion_save_failed) }
    return ItemOpener(model.openingKey) { item ->
        val page = item.page
        if (page == null) model.open(item) else navigator.open(page)
    }
}
