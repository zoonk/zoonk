package com.zoonk.schools.app

import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import com.zoonk.schools.attendance.attendanceEntries
import com.zoonk.schools.classes.ClassesScreen
import com.zoonk.schools.classes.classesEntries
import com.zoonk.schools.data.PeopleHere
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.PlaceRoot
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SentMessagePage
import com.zoonk.schools.room.roomEntries
import com.zoonk.schools.tests.testsEntries
import com.zoonk.schools.today.TodayScreen
import com.zoonk.schools.writing.writingEntries

/** Every page of the app. A module adds its own with one line here, and a place's first page in its branch. */
internal fun schoolEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
): (NavKey) -> NavEntry<NavKey> =
    entryProvider {
        entry<PlaceRoot> { root ->
            when (root.place) {
                Place.Today -> TodayScreen(app.today, app.attendance, navigator)

                Place.Classes -> ClassesScreen(app.classes, navigator)

                // Not in the bar until each has its page.
                Place.Subjects, Place.Messages -> Unit
            }
        }
        attendanceEntries(app, navigator)
        classesEntries(app, navigator)
        roomEntries(app, navigator)
        testsEntries(app, navigator)
        writingEntries(app, navigator, onTalk = { navigator.open(SentMessagePage(it)) })
    }

/** The places [here] opens, in the bar's order. One joins with its page, so nothing leads nowhere. */
internal fun placesOf(here: PeopleHere): List<Place> =
    listOfNotNull(
        Place.Today,
        Place.Classes.takeIf {
            here.school
                ?.areas
                .orEmpty()
                .containsKey("classes")
        },
    )
