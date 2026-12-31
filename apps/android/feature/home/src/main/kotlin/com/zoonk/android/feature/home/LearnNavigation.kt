package com.zoonk.android.feature.home

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

fun EntryProviderScope<NavKey>.learnEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Learn> { LearnScreen(app, navigator) }
    entry<AppRoute.Stage> { LearnScreen(app, navigator, it.stageId) }
    entry<AppRoute.Practice> { PracticeScreen(app, navigator) }
}
