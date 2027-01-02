package com.zoonk.android.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator

/**
 * What a shell's display shows, decorated per stack so each entry keeps its saved state and ViewModels while it's on its stack,
 * shown or not: the first place's stack, the [shown] place's above it (so back from another place's root leads to the first),
 * then the tasks.
 */
@Composable
fun <Place : Enum<Place>> rememberShellEntries(
    places: List<Place>,
    shown: Place,
    stack: (Place) -> NavBackStack<NavKey>,
    tasks: NavBackStack<NavKey>,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
): List<NavEntry<NavKey>> {
    val placeEntries = places.associateWith { place -> key(place) { rememberStackEntries(stack(place), place.name, entryProvider) } }
    val taskEntries = key("tasks") { rememberStackEntries(tasks, "tasks", entryProvider) }

    return setOf(places.first(), shown).flatMap(placeEntries::getValue) + taskEntries
}

/** One stack's entries, their content keys scoped to the stack: the same page can be open in two places, and each keeps its own state. */
@Composable
private fun rememberStackEntries(
    stack: NavBackStack<NavKey>,
    scope: String,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
): List<NavEntry<NavKey>> {
    val scopedProvider =
        remember(scope, entryProvider) {
            { key: NavKey ->
                val entry = entryProvider(key)
                NavEntry(key, contentKey = "$scope/${entry.contentKey}", metadata = entry.metadata) { entry.Content() }
            }
        }

    return rememberDecoratedNavEntries(
        backStack = stack,
        entryDecorators = listOf(rememberSaveableStateHolderNavEntryDecorator(), rememberViewModelStoreNavEntryDecorator()),
        entryProvider = scopedProvider,
    )
}
