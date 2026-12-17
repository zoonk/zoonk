package com.zoonk.android.feature.explain

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

/** [declined] is the page for a goal Zoonk turned down, with its way to another one, which onboarding draws. */
fun EntryProviderScope<NavKey>.explainEntries(
    app: AppContainer,
    navigator: AppNavigator,
    declined: @Composable (question: String, onNewGoal: () -> Unit) -> Unit,
) {
    entry<AppRoute.Explain> { route -> ExplainScreen(route, app, navigator, declined) }
}
