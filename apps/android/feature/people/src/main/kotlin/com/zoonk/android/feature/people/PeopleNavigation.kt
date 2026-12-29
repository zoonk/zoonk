package com.zoonk.android.feature.people

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

fun EntryProviderScope<NavKey>.peopleEntries(
    app: AppContainer,
    navigator: AppNavigator,
) {
    entry<AppRoute.Person> { route -> PersonScreen(route, app, navigator) }
    entry<AppRoute.PersonProject> { route -> ProjectScreen(route, app, navigator) }
}
