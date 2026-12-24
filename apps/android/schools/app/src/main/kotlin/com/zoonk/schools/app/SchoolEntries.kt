package com.zoonk.schools.app

import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import com.zoonk.schools.data.PeopleHere
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.PlaceRoot
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.today.TodayScreen

/** Every page of the app. A module adds its own with one line here, and a place's first page in its branch. */
internal fun schoolEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
): (NavKey) -> NavEntry<NavKey> =
    entryProvider {
        entry<PlaceRoot> { root ->
            when (root.place) {
                Place.Today -> TodayScreen(app.today)

                // Not in the bar until each has its page.
                Place.Subjects, Place.Classes, Place.Messages -> Unit
            }
        }
    }

/** The places [here] opens, in the bar's order. One joins with its page, so nothing leads nowhere. */
@Suppress("UnusedParameter") // Until the second place, which asks who they are.
internal fun placesOf(here: PeopleHere): List<Place> = listOf(Place.Today)
