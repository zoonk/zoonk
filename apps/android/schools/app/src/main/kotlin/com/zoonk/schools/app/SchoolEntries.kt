package com.zoonk.schools.app

import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.attendance.attendanceEntries
import com.zoonk.schools.classes.ClassesScreen
import com.zoonk.schools.classes.classesEntries
import com.zoonk.schools.data.PeopleHere
import com.zoonk.schools.family.familyEntries
import com.zoonk.schools.messages.TalksScreen
import com.zoonk.schools.messages.messagesEntries
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.PlaceRoot
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.studentEntries
import com.zoonk.schools.student.subjects.SubjectsScreen
import com.zoonk.schools.student.today.StudentDay
import com.zoonk.schools.today.TodayScreen

/** Every page of the app. A module adds its own with one line here, and a place's first page in its branch. */
internal fun schoolEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
): (NavKey) -> NavEntry<NavKey> =
    entryProvider {
        val family = familyOnToday(app, navigator)
        entry<PlaceRoot> { root ->
            when (root.place) {
                Place.Today -> TodayScreen(app.today, app.attendance, navigator, family) { StudentDay(it, app, navigator) }

                Place.Classes -> ClassesScreen(app.classes, navigator)

                Place.Subjects -> SubjectsScreen(app.students, navigator)

                Place.Messages -> TalksScreen(app.talks, schoolsHere()) { navigator.openTalk(it.id) }
            }
        }
        attendanceEntries(app, navigator)
        classesEntries(app, navigator)
        studentEntries(app, navigator)
        messagesEntries(app, navigator, askedInTalk(app, navigator))
        familyEntries(app, navigator, navigator::openTalk)
    }

/** The places [here] opens, in the bar's order. One joins with its page, so nothing leads nowhere. */
internal fun placesOf(here: PeopleHere): List<Place> =
    listOfNotNull(
        Place.Today,
        Place.Subjects.takeIf { here.current?.kind == WhoAmIOutput.Kind.STUDENT },
        Place.Classes.takeIf {
            here.school
                ?.areas
                .orEmpty()
                .containsKey("classes")
        },
        // A family has them everywhere, and the staff where the school keeps families.
        Place.Messages.takeIf { here.school?.run { isFamily || "messages" in areas } ?: false },
    )
