package com.zoonk.android.navigation

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.WithPageReads
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StopsLine

/**
 * Every entry behind [ShellGate], so a screen can assume what its route requires and no lane
 * gates its own pages.
 */
fun gatedEntries(
    entryProvider: (NavKey) -> NavEntry<NavKey>,
    access: State<LearnerAccess>,
    app: AppContainer,
    navigator: AppNavigator,
): (NavKey) -> NavEntry<NavKey> =
    { key ->
        val entry = entryProvider(key)
        NavEntry(entry) { route: NavKey ->
            ShellGate(route as AppRoute, access.value, app, navigator) { WithPageReads { entry.Content() } }
        }
    }

@Composable
fun ShellGate(
    route: AppRoute,
    access: LearnerAccess,
    app: AppContainer,
    navigator: AppNavigator,
    content: @Composable () -> Unit,
) {
    if (access.allows(route.requirement)) {
        content()
        return
    }

    RouteFrame(route, navigator) { padding ->
        when (access) {
            LearnerAccess.Visitor, LearnerAccess.SessionEnded -> {
                SignInGate(ended = access == LearnerAccess.SessionEnded, navigator, padding)
            }

            LearnerAccess.Unavailable -> {
                AccountUnavailable(app, Modifier.padding(padding))
            }

            is LearnerAccess.Learner -> {
                StartGoalGate(route, navigator, padding)
            }

            LearnerAccess.Restoring -> {
                PageLoading(Modifier.padding(padding))
            }

            LearnerAccess.SignedIn -> {}
        }
    }
}

@Composable
private fun StartGoalGate(
    route: AppRoute,
    navigator: AppNavigator,
    padding: PaddingValues,
) {
    val title =
        when (route) {
            is AppRoute.TestOut -> R.string.placementtest_test
            is AppRoute.FocusTest -> R.string.focustest_title
            is AppRoute.PlacementTest -> R.string.placementtest_title
            is AppRoute.LevelTest -> R.string.placementtest_any_language_level_title
            is AppRoute.MindMap, is AppRoute.MindMapStudy -> R.string.navigation_mind_maps
            is AppRoute.Speaking -> R.string.speaking_title
            AppRoute.MockChooser -> R.string.mock_take_exam
            else -> StudyPlace.entries.firstOrNull { it.isShowing(route) }?.label ?: R.string.navigation_plan
        }
    GateMessage(
        illustration = {
            StopsLine(
                stops =
                    listOf(
                        LineStop(LearnKind.Lesson),
                        LineStop(LearnKind.Practice),
                        LineStop(LearnKind.Review),
                        LineStop(LearnKind.Challenge),
                    ),
                next = 0,
                label = stringResource(R.string.gate_start_goal_title),
                modifier = Modifier.widthIn(max = 448.dp).padding(8.dp),
            )
        },
        title = stringResource(title),
        description = stringResource(R.string.gate_start_goal_description),
        padding = padding,
    ) { main ->
        Button(onClick = { navigator.showRoot(AppTab.Today) }, modifier = main) { Text(stringResource(R.string.gate_start_goal)) }
    }
}
