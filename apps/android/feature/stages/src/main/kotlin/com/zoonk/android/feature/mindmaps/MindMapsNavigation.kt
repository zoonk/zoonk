package com.zoonk.android.feature.mindmaps

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

fun EntryProviderScope<NavKey>.mindMapsEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.MindMaps> { MindMapsScreen(it, app, navigator) }
    entry<AppRoute.MindMap> { MindMapScreen(it, app, navigator) }
    entry<AppRoute.MindMapStudy> { MindMapStudyScreen(it, app, navigator) }
    entry<AppRoute.OwnMindMap> { OwnMindMapScreen(it, app, navigator) }
    entry<AppRoute.PublicMindMap> { PublicMindMapScreen(it, app, navigator) }
    entry<AppRoute.SharedMindMap> { SharedMindMapScreen(it, app, navigator) }
}
