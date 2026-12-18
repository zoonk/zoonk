package com.zoonk.android.feature.settings

import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.navigation3.ListDetailSceneStrategy
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

/**
 * The hub is the list; its pages are the details beside it from a tablet up, with the first page
 * (Profile, or Preferences without an account) shown until another is picked, as main does.
 */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
fun EntryProviderScope<NavKey>.settingsEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Settings>(
        metadata =
            ListDetailSceneStrategy.listPane(
                detailPlaceholder = {
                    val session by app.sessions.state.collectAsStateWithLifecycle()
                    if ((session as? SessionState.SignedIn)?.isGuest == false) {
                        ProfileScreen(app, navigator)
                    } else {
                        PreferencesScreen(app, navigator)
                    }
                },
            ),
    ) { SettingsScreen(app, navigator) }
    entry<AppRoute.Preferences>(metadata = ListDetailSceneStrategy.detailPane()) { PreferencesScreen(app, navigator) }
    entry<AppRoute.Profile>(metadata = ListDetailSceneStrategy.detailPane()) { ProfileScreen(app, navigator) }
    entry<AppRoute.Reminders>(metadata = ListDetailSceneStrategy.detailPane()) { RemindersScreen(app, navigator) }
    entry<AppRoute.World> { WorldScreen(it.id, app, navigator) }
    entry<AppRoute.HowYouLearn>(metadata = ListDetailSceneStrategy.detailPane()) { HowYouLearnScreen(app, navigator) }
    entry<AppRoute.AboutYou>(metadata = ListDetailSceneStrategy.detailPane()) { AboutYouScreen(app, navigator) }
    entry<AppRoute.PrivacySettings>(metadata = ListDetailSceneStrategy.detailPane()) { PrivacyScreen(app, navigator) }
    entry<AppRoute.ProfileQuestionEdit>(
        metadata = ListDetailSceneStrategy.detailPane(),
    ) { ProfileQuestionScreen(it.question, app, navigator, fromToday = it.fromToday) }
}
