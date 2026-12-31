package com.zoonk.android.feature.speaking

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

fun EntryProviderScope<NavKey>.speakingEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Speaking> { SpeakingScreen(app, navigator) }
    entry<AppRoute.SpeakingExam> { SpeakingExamScreen(app, navigator) }
    entry<AppRoute.YourCalls> { YourCallsScreen(app, navigator) }
}
