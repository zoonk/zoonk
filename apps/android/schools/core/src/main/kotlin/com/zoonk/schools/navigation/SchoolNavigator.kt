package com.zoonk.schools.navigation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberNavBackStack
import com.zoonk.schools.R
import kotlinx.serialization.Serializable
import com.zoonk.android.R as ZoonkR

/** A page of Zoonk School. Each module declares its own, `@Serializable`, and draws them in its own entries. */
interface SchoolPage : NavKey {
    /** Takes the whole window until it's done or closed, such as a class's attendance or a test. */
    val isTask: Boolean get() = false
}

/** Where the app's bar leads, as the web's does on a phone. Each person has the ones their school gives them. */
enum class Place(
    @param:StringRes val label: Int,
    @param:DrawableRes val icon: Int,
    @param:DrawableRes val selectedIcon: Int = icon,
) {
    Today(R.string.school_place_today, ZoonkR.drawable.ic_sunny, ZoonkR.drawable.ic_sunny_filled),
    Subjects(R.string.school_place_subjects, ZoonkR.drawable.ic_menu_book),

    /** With no lessons a student has no subjects to find their marks in. */
    Marks(R.string.school_place_marks, ZoonkR.drawable.ic_bar_chart, ZoonkR.drawable.ic_bar_chart_filled),
    Classes(R.string.school_place_classes, ZoonkR.drawable.ic_group),
    Messages(R.string.school_place_messages, ZoonkR.drawable.ic_chat_bubble),
}

/** The page a place opens on. */
@Serializable
data class PlaceRoot(
    val place: Place,
) : SchoolPage

/** One window's navigation, and the only way a screen opens another: a back stack for each place, and the tasks over them. */
@Stable
class SchoolNavigator(
    private val stacks: Map<Place, NavBackStack<NavKey>>,
    private val selected: MutableState<Place>,
    val tasks: NavBackStack<NavKey>,
) {
    val place: Place get() = selected.value
    val current: SchoolPage get() = (tasks.lastOrNull() ?: stack(place).last()) as SchoolPage
    val isTaskOpen: Boolean get() = tasks.isNotEmpty()

    var isSwitchingPlaces = false
        private set

    fun stack(place: Place): NavBackStack<NavKey> = stacks.getValue(place)

    /** Shows a place where it was left, closing any task. The one on screen goes back to its first page. */
    fun show(place: Place) {
        tasks.clear()
        if (place == this.place) stack(place).popTo(1) else selected.value = place
        isSwitchingPlaces = true
    }

    /** A page goes on the place on screen, after closing any task, and a task over everything. One already open is gone back to. */
    fun open(page: SchoolPage) {
        when {
            page is PlaceRoot -> {
                show(page.place)
                stack(page.place).popTo(1)
            }

            page.isTask -> {
                tasks.push(page)
            }

            else -> {
                tasks.clear()
                stack(place).push(page)
            }
        }
        isSwitchingPlaces = false
    }

    /** As the system's back does. False when there's nothing left to go back to. */
    fun back(): Boolean {
        val stack = stack(place)
        when {
            tasks.isNotEmpty() -> tasks.removeAt(tasks.lastIndex)
            stack.size > 1 -> stack.removeAt(stack.lastIndex)
            place != Place.Today -> selected.value = Place.Today
            else -> return false
        }
        isSwitchingPlaces = false
        return true
    }

    private fun NavBackStack<NavKey>.push(page: SchoolPage) {
        val index = indexOf(page)
        if (index >= 0) popTo(index + 1) else add(page)
    }

    private fun NavBackStack<NavKey>.popTo(size: Int) {
        while (this.size > size) removeAt(lastIndex)
    }
}

/** Saved with the window, and gone with whoever it's for. */
@Composable
fun rememberSchoolNavigator(): SchoolNavigator {
    val today = rememberNavBackStack(PlaceRoot(Place.Today))
    val subjects = rememberNavBackStack(PlaceRoot(Place.Subjects))
    val marks = rememberNavBackStack(PlaceRoot(Place.Marks))
    val classes = rememberNavBackStack(PlaceRoot(Place.Classes))
    val messages = rememberNavBackStack(PlaceRoot(Place.Messages))
    val tasks = rememberNavBackStack()
    val selected = rememberSaveable { mutableStateOf(Place.Today) }
    return remember(today, subjects, marks, classes, messages, tasks, selected) {
        SchoolNavigator(
            mapOf(
                Place.Today to today,
                Place.Subjects to subjects,
                Place.Marks to marks,
                Place.Classes to classes,
                Place.Messages to messages,
            ),
            selected,
            tasks,
        )
    }
}
