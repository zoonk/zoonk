package com.zoonk.android.feature.stats

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.BeltLevel
import com.zoonk.android.ui.components.TextButton

/** The tab roots' belt and level (main's `LevelLink`), which open Statistics; nothing until the summary says them. */
@Composable
fun LevelButton(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val level = summary.value?.level ?: return
    val belt = Belt.fromKey(level.color.value) ?: return
    val open = { navigator.open(AppRoute.Statistics) }
    val action = stringResource(R.string.navigation_statistics)

    TextButton(
        onClick = open,
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
        modifier =
            Modifier.semantics {
                onClick(label = action) {
                    open()
                    true
                }
            },
    ) {
        BeltLevel(belt, level.level.toInt(), inWords = LocalNavigationSuiteType.current == NavigationSuiteType.NavigationDrawer)
    }
}
