package com.zoonk.android.feature.stages

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

fun EntryProviderScope<NavKey>.planEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Plan> { route -> PlanScreen(app, navigator, route.focus, route.focusGoalId) }
}
