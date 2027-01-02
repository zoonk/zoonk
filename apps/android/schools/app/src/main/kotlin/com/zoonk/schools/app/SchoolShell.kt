package com.zoonk.schools.app

import androidx.compose.animation.ContentTransform
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.material3.Icon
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
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.ui.NavDisplay
import androidx.navigation3.ui.defaultPopTransitionSpec
import androidx.navigation3.ui.defaultTransitionSpec
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.app.LocalSnackbarAnchors
import com.zoonk.android.app.SnackbarAnchors
import com.zoonk.android.data.WithPageReads
import com.zoonk.android.navigation.rememberShellEntries
import com.zoonk.android.ui.components.layoutAppFrame
import com.zoonk.android.ui.scaffold.LocalShownOnTop
import com.zoonk.android.ui.scaffold.ProvideBarEdge
import com.zoonk.android.ui.scaffold.ShellPlace
import com.zoonk.android.ui.scaffold.ShellPlaces
import com.zoonk.android.ui.scaffold.ShellSnackbarHost
import com.zoonk.android.ui.scaffold.insets
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.schools.api.models.SeeAlarmsOutput
import com.zoonk.schools.navigation.ClassDestination
import com.zoonk.schools.navigation.Place
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.LocalHasAlarm
import kotlin.math.roundToInt

/** Where somebody can go, and what's open. With one place there's no bar, and a task takes the whole window. */
@Composable
internal fun SchoolShell(
    navigator: SchoolNavigator,
    places: List<Place>,
    hidePlaces: Boolean,
    entryProvider: (NavKey) -> NavEntry<NavKey>,
    alarms: Map<String, SeeAlarmsOutput>,
) {
    // A role that ended took its place with it.
    LaunchedEffect(places) { if (navigator.place !in places) navigator.show(Place.Today) }

    val selected = if (Place.Classes in places && navigator.current is ClassDestination) Place.Classes else navigator.place
    val entries =
        rememberShellEntries(
            Place.entries,
            navigator.place,
            navigator::stack,
            navigator.tasks,
            remember(navigator, entryProvider) { { key -> entryProvider(key).onTop(key, navigator) } },
        )
    val anchors = remember { SnackbarAnchors() }
    val type =
        if (hidePlaces || navigator.isTaskOpen || places.size < 2) {
            NavigationSuiteType.None
        } else {
            NavigationSuiteScaffoldDefaults.calculateFromAdaptiveInfo(windowAdaptiveInfo())
        }

    CompositionLocalProvider(LocalSnackbarAnchors provides anchors, LocalNavigationSuiteType provides type) {
        Surface(Modifier.layoutAppFrame()) {
            NavigationSuiteScaffoldLayout(
                navigationSuite = { ShellPlaces(type, places.map { it.shownBy(navigator, selected) }) },
                navigationSuiteType = type,
            ) {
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
                    Column {
                        Box(Modifier.weight(1f)) {
                            CompositionLocalProvider(LocalHasAlarm provides alarms.isNotEmpty()) {
                                NavDisplay(
                                    entries = entries,
                                    transitionSpec = { if (navigator.isSwitchingPlaces) STILL else defaultTransitionSpec<NavKey>()(this) },
                                    popTransitionSpec = {
                                        if (navigator.isSwitchingPlaces) {
                                            STILL
                                        } else {
                                            defaultPopTransitionSpec<NavKey>()(
                                                this,
                                            )
                                        }
                                    },
                                    onBack = { navigator.back() },
                                )
                            }
                        }
                        // A message that comes up stands over an alarm, never on it.
                        Box(
                            Modifier.onGloballyPositioned {
                                if (alarms.isEmpty()) anchors.remove(ALARMS) else anchors.set(ALARMS, it.boundsInRoot().top)
                            },
                        ) { AlarmBars(alarms) }
                    }
                    if (!navigator.isTaskOpen) {
                        ShellSnackbarHost(anchors, { contentBottom }, Modifier.align(Alignment.BottomCenter))
                    }
                }
            }
        }
    }
}

@Composable
private fun Place.shownBy(
    navigator: SchoolNavigator,
    selected: Place,
): ShellPlace {
    val isSelected = this == selected
    return ShellPlace(stringResource(label), isSelected, onOpen = { navigator.show(this) }) {
        Icon(painterResource(if (isSelected) selectedIcon else icon), contentDescription = null)
    }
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

/** What the alarms' bar is called among the bars a message stands over. */
private const val ALARMS = "alarms"

private val STILL = ContentTransform(EnterTransition.None, ExitTransition.None)
