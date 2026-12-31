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
import com.zoonk.android.feature.certificates.CertificateRequirements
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
                SignInGate(
                    ask = if (access == LearnerAccess.SessionEnded) GateAsk.LogInAgain else GateAsk.LogIn,
                    navigator,
                    padding,
                    page = gatePage(route),
                    intro = if (route == AppRoute.Certificates) ({ CertificateRequirements() }) else null,
                )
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
    GateMessage(
        title =
            stringResource(
                when (route) {
                    is AppRoute.TestOut -> R.string.placementtest_test
                    is AppRoute.MindMapStudy -> R.string.navigation_mind_maps
                    else -> gatePage(route)?.title ?: R.string.navigation_plan
                },
            ),
        description = stringResource(R.string.gate_start_goal_description),
        padding = padding,
        action = { main ->
            Button(onClick = { navigator.showRoot(AppTab.Learn) }, modifier = main) { Text(stringResource(R.string.gate_start_goal)) }
        },
    ) {
        StopsLine(
            stops =
                listOf(
                    LineStop(LearnKind.Lesson),
                    LineStop(LearnKind.Lesson),
                    LineStop(LearnKind.Review),
                    LineStop(LearnKind.Challenge),
                ),
            next = 0,
            label = stringResource(R.string.gate_start_goal_title),
            modifier = Modifier.widthIn(max = 448.dp).padding(8.dp),
        )
    }
}

/** The title and line main keeps over [route]'s gate; none where the gate is a task's whole screen (`AuthGateScreen`). */
private fun gatePage(route: AppRoute): GatePage? =
    when (route) {
        is AppRoute.FocusTest -> {
            GatePage(R.string.focustest_title, R.string.gate_focus_test_description)
        }

        is AppRoute.PlacementTest -> {
            GatePage(R.string.placementtest_title, R.string.gate_placement_test_description)
        }

        is AppRoute.LevelTest -> {
            GatePage(R.string.placementtest_any_language_level_title, R.string.gate_level_test_description)
        }

        is AppRoute.MindMap, is AppRoute.MindMaps -> {
            GatePage(R.string.navigation_mind_maps, R.string.gate_mind_maps_description)
        }

        AppRoute.Speaking, AppRoute.SpeakingExam, AppRoute.YourCalls -> {
            GatePage(R.string.navigation_speaking, R.string.gate_speaking_description)
        }

        is AppRoute.Exam -> {
            GatePage(R.string.navigation_exam, R.string.gate_exam_description)
        }

        AppRoute.MockChooser -> {
            GatePage(R.string.mock_take_exam, R.string.gate_mock_description)
        }

        AppRoute.Mistakes -> {
            GatePage(R.string.navigation_mistakes, R.string.gate_mistakes_description)
        }

        is AppRoute.Lessons -> {
            GatePage(R.string.navigation_lessons, R.string.gate_lessons_description)
        }

        is AppRoute.Chapter -> {
            GatePage(R.string.gate_chapter_title, R.string.gate_chapter_description)
        }

        is AppRoute.LanguageUnit -> {
            GatePage(R.string.gate_unit_title, R.string.gate_unit_description)
        }

        is AppRoute.Buddy -> {
            GatePage(R.string.gate_buddy_title, R.string.gate_buddy_description)
        }

        is AppRoute.Person, is AppRoute.PersonProject -> {
            GatePage(R.string.people_your_page, R.string.people_gate)
        }

        AppRoute.Collection -> {
            GatePage(R.string.collection_title, R.string.gate_collection_description)
        }

        is AppRoute.GoalSetup -> {
            GatePage(R.string.gate_setup_title, R.string.gate_setup_description)
        }

        AppRoute.Statistics -> {
            GatePage(R.string.navigation_statistics)
        }

        AppRoute.StatsLevel -> {
            GatePage(R.string.stats_level)
        }

        AppRoute.StatsEnergy -> {
            GatePage(R.string.stats_energy)
        }

        AppRoute.StatsActivity -> {
            GatePage(R.string.stats_activity)
        }

        AppRoute.StatsScore -> {
            GatePage(R.string.stats_score)
        }

        AppRoute.StatsPatterns -> {
            GatePage(R.string.stats_patterns)
        }

        AppRoute.Profile -> {
            GatePage(R.string.settings_profile)
        }

        AppRoute.AboutYou, is AppRoute.ProfileQuestionEdit -> {
            GatePage(R.string.profile_questions_title)
        }

        AppRoute.Reminders -> {
            GatePage(R.string.reminders_title)
        }

        AppRoute.PrivacySettings -> {
            GatePage(R.string.settings_privacy)
        }

        AppRoute.Certificates, is AppRoute.Certificate, is AppRoute.ClaimedCertificates -> {
            GatePage(R.string.certificates_title)
        }

        is AppRoute.Plan, is AppRoute.Subject -> {
            GatePage(R.string.navigation_plan, R.string.gate_plan_description)
        }

        else -> {
            null
        }
    }
