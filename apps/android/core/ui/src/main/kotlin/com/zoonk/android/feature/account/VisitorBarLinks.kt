package com.zoonk.android.feature.account

import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.data.SessionState
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.TextButton

/**
 * What someone without an account can use from a bar, as main's: the catalog, the prices and the way
 * in. The drawer lists the catalog and the prices where it shows, and a bar short of room keeps
 * "Log in" and lets them go; [beside] is the room the bar's other items need. A guest gets "Log in" alone, since their
 * account may already be made, and a learner with an account nothing.
 */
@Composable
fun VisitorBarLinks(
    app: AppContainer,
    navigator: AppNavigator,
    beside: Dp = 0.dp,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val guest = (session as? SessionState.SignedIn)?.isGuest == true
    if (session !is SessionState.SignedOut && !guest) return

    val inDrawer = LocalNavigationSuiteType.current == NavigationSuiteType.NavigationDrawer

    Layout(
        content = {
            if (!guest && !inDrawer) {
                TextButton(onClick = { navigator.open(AppRoute.Catalog()) }) { Text(stringResource(R.string.navigation_courses)) }
                TextButton(onClick = { navigator.open(AppRoute.Subscription) }) { Text(stringResource(R.string.account_menu_pricing)) }
            }
            TextButton(onClick = { navigator.open(AppRoute.Login) }) { Text(stringResource(R.string.gate_log_in)) }
        },
    ) { measurables, constraints ->
        val loose = constraints.copy(minWidth = 0)
        val all = measurables.map { it.measure(loose) }
        val room = constraints.maxWidth - beside.roundToPx()
        val shown = if (all.sumOf { it.width } <= room) all else all.takeLast(1)
        val height = shown.maxOf { it.height }

        layout(shown.sumOf { it.width }, height) {
            var x = 0
            shown.forEach { placeable ->
                placeable.placeRelative(x, (height - placeable.height) / 2)
                x += placeable.width
            }
        }
    }
}
