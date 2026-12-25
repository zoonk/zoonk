package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.material3.DrawerDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarDefaults
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailDefaults
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.rememberWholeWordsStyle

/** Where an app's bar or rail leads. [title] draws the label's words, for one that isn't known yet. */
class ShellPlace(
    val label: String,
    val isSelected: Boolean,
    val onOpen: () -> Unit,
    val modifier: Modifier = Modifier,
    val title: @Composable (words: @Composable () -> Unit) -> Unit = { it() },
    /** Decorative: the label names the place. */
    val icon: @Composable () -> Unit,
)

/** An app's places, in a bar or a rail. Their labels share one size, so no word breaks. */
@Composable
fun ShellPlaces(
    type: NavigationSuiteType,
    places: List<ShellPlace>,
) {
    when (type) {
        NavigationSuiteType.NavigationBar -> {
            BoxWithConstraints {
                val label = labelOf(places, (maxWidth - BAR_ITEM_GAP * (places.size - 1)) / places.size)
                NavigationBar {
                    places.forEach { NavigationBarItem(it.isSelected, it.onOpen, it.icon, it.modifier, label = label(it)) }
                }
            }
        }

        NavigationSuiteType.NavigationRail -> {
            val label = labelOf(places, RAIL_LABEL_WIDTH)
            NavigationRail {
                places.forEach { NavigationRailItem(it.isSelected, it.onOpen, it.icon, it.modifier, label = label(it)) }
            }
        }

        else -> {}
    }
}

@Composable
private fun labelOf(
    places: List<ShellPlace>,
    width: Dp,
): (ShellPlace) -> @Composable () -> Unit {
    val style = rememberWholeWordsStyle(places.map { it.label }, MaterialTheme.typography.labelMedium, width)
    return { place -> { place.title { WholeWordsText(place.label, style) } } }
}

/** The insets the places already pad for, so the pages beside them don't again. */
@Composable
fun NavigationSuiteType.insets(): WindowInsets =
    when (this) {
        NavigationSuiteType.NavigationBar -> NavigationBarDefaults.windowInsets.only(WindowInsetsSides.Bottom)
        NavigationSuiteType.NavigationRail -> NavigationRailDefaults.windowInsets.only(WindowInsetsSides.Start)
        NavigationSuiteType.NavigationDrawer -> DrawerDefaults.windowInsets.only(WindowInsetsSides.Start)
        else -> WindowInsets(0)
    }

/** Material's gap between the navigation bar's items. */
private val BAR_ITEM_GAP = 8.dp

/** The room under a rail item's icon for its label. */
private val RAIL_LABEL_WIDTH = 72.dp
