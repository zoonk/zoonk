package com.zoonk.schools.app

import androidx.compose.animation.ContentTransform
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.only
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarDefaults
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailDefaults
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Surface
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldLayout
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import androidx.navigation3.ui.defaultPopTransitionSpec
import androidx.navigation3.ui.defaultTransitionSpec
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.app.LocalSnackbarAnchors
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.app.SnackbarAnchors
import com.zoonk.android.data.WithPageReads
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.layoutAppFrame
import com.zoonk.android.ui.components.rememberWholeWordsStyle
import com.zoonk.android.ui.scaffold.LocalShownOnTop
import com.zoonk.android.ui.scaffold.ProvideBarEdge
import com.zoonk.android.ui.scaffold.ShellSnackbarHost
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.SchoolNavigator
import kotlin.math.roundToInt

/** Where somebody can go, and what's open. With one place there's no bar, and a task takes the whole window. */
@Composable
internal fun SchoolShell(
    navigator: SchoolNavigator,
    places: List<Place>,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
) {
    // A role that ended took its place with it.
    LaunchedEffect(places) { if (navigator.place !in places) navigator.show(Place.Today) }

    val entries = navigator.rememberEntries(remember(navigator, entryProvider) { { key -> entryProvider(key).onTop(key, navigator) } })
    val anchors = remember { SnackbarAnchors() }
    val type =
        if (navigator.isTaskOpen || places.size < 2) {
            NavigationSuiteType.None
        } else {
            NavigationSuiteScaffoldDefaults.calculateFromAdaptiveInfo(windowAdaptiveInfo())
        }

    CompositionLocalProvider(LocalSnackbarAnchors provides anchors, LocalNavigationSuiteType provides type) {
        Surface(Modifier.layoutAppFrame()) {
            NavigationSuiteScaffoldLayout(navigationSuite = { Places(navigator, places, type) }, navigationSuiteType = type) {
                var contentBottom by remember { mutableFloatStateOf(0f) }
                var below by remember { mutableIntStateOf(0) }
                Box(
                    Modifier
                        .consumeWindowInsets(type.insets())
                        // The keyboard covers the places too, so a page rises only by what's left of it.
                        .consumeWindowInsets(WindowInsets(bottom = below))
                        .onGloballyPositioned {
                            contentBottom = it.boundsInRoot().bottom
                            below = it.findRootCoordinates().size.height - contentBottom.roundToInt()
                        },
                ) {
                    NavDisplay(
                        entries = entries,
                        transitionSpec = { if (navigator.isSwitchingPlaces) STILL else defaultTransitionSpec<NavKey>()(this) },
                        popTransitionSpec = { if (navigator.isSwitchingPlaces) STILL else defaultPopTransitionSpec<NavKey>()(this) },
                        onBack = { navigator.back() },
                    )
                    if (!navigator.isTaskOpen) {
                        ShellSnackbarHost(
                            LocalSnackbarHostState.current,
                            anchors,
                            { contentBottom },
                            Modifier.align(Alignment.BottomCenter),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Places(
    navigator: SchoolNavigator,
    places: List<Place>,
    type: NavigationSuiteType,
) {
    val labels = places.map { stringResource(it.label) }
    when (type) {
        NavigationSuiteType.NavigationBar -> {
            BoxWithConstraints {
                val width = (maxWidth - BAR_ITEM_GAP * (places.size - 1)) / places.size
                val style = rememberWholeWordsStyle(labels, MaterialTheme.typography.labelMedium, width)
                NavigationBar {
                    places.forEachIndexed { index, place ->
                        NavigationBarItem(
                            selected = place == navigator.place,
                            onClick = { navigator.show(place) },
                            icon = { PlaceIcon(place, place == navigator.place) },
                            label = { WholeWordsText(labels[index], style) },
                        )
                    }
                }
            }
        }

        NavigationSuiteType.NavigationRail -> {
            val style = rememberWholeWordsStyle(labels, MaterialTheme.typography.labelMedium, RAIL_LABEL_WIDTH)
            NavigationRail {
                places.forEachIndexed { index, place ->
                    NavigationRailItem(
                        selected = place == navigator.place,
                        onClick = { navigator.show(place) },
                        icon = { PlaceIcon(place, place == navigator.place) },
                        label = { WholeWordsText(labels[index], style) },
                    )
                }
            }
        }

        else -> {}
    }
}

@Composable
private fun PlaceIcon(
    place: Place,
    isSelected: Boolean,
) = Icon(painterResource(if (isSelected) place.selectedIcon else place.icon), contentDescription = null)

/** The insets the bar or the rail already pads for. */
@Composable
private fun NavigationSuiteType.insets(): WindowInsets =
    when (this) {
        NavigationSuiteType.NavigationBar -> NavigationBarDefaults.windowInsets.only(WindowInsetsSides.Bottom)
        NavigationSuiteType.NavigationRail -> NavigationRailDefaults.windowInsets.only(WindowInsetsSides.Start)
        else -> WindowInsets(0)
    }

/** Today's stack, the place's on screen above it, so back from another place's first page leads to Today, then the tasks. */
@Composable
private fun SchoolNavigator.rememberEntries(entryProvider: (NavKey) -> NavEntry<NavKey>): List<NavEntry<NavKey>> {
    val placeEntries = Place.entries.associateWith { key(it) { rememberStackEntries(stack(it), it.name, entryProvider) } }
    val taskEntries = key("tasks") { rememberStackEntries(tasks, "tasks", entryProvider) }
    val shown = if (place == Place.Today) emptyList() else placeEntries.getValue(place)
    return placeEntries.getValue(Place.Today) + shown + taskEntries
}

/** One stack's entries, each keeping its state and view models while it's there. The same page may be open in two places. */
@Composable
private fun rememberStackEntries(
    stack: NavBackStack<NavKey>,
    scope: String,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
): List<NavEntry<NavKey>> {
    val scoped =
        remember(scope, entryProvider) {
            { key: NavKey ->
                val entry = entryProvider(key)
                NavEntry(key, contentKey = "$scope/${entry.contentKey}", metadata = entry.metadata) { entry.Content() }
            }
        }
    return rememberDecoratedNavEntries(
        backStack = stack,
        entryDecorators = listOf(rememberSaveableStateHolderNavEntryDecorator(), rememberViewModelStoreNavEntryDecorator()),
        entryProvider = scoped,
    )
}

/** The page opened last, whose title takes the focus. Going to another place leaves it on the bar. */
private fun NavEntry<NavKey>.onTop(
    key: NavKey,
    navigator: SchoolNavigator,
): NavEntry<NavKey> {
    val entry = this
    return NavEntry(key, contentKey, metadata) {
        CompositionLocalProvider(LocalShownOnTop provides (navigator.current == key && !navigator.isSwitchingPlaces)) {
            ProvideBarEdge { WithPageReads { entry.Content() } }
        }
    }
}

private val STILL = ContentTransform(EnterTransition.None, ExitTransition.None)
private val BAR_ITEM_GAP = 8.dp
private val RAIL_LABEL_WIDTH = 72.dp
