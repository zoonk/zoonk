package com.zoonk.schools.student.study

import com.zoonk.schools.api.models.NextStop
import com.zoonk.schools.navigation.LessonPage
import com.zoonk.schools.navigation.PracticePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage

/** What an activity of a path opens as. */
internal val NextStop.page: SchoolPage
    get() = if (kind == NextStop.Kind.PRACTICE) PracticePage(assignmentId) else LessonPage(assignmentId)

/** In the place of the one that ended, so going back never returns to it. */
internal fun SchoolNavigator.goOn(page: SchoolPage) {
    back()
    open(page)
}
