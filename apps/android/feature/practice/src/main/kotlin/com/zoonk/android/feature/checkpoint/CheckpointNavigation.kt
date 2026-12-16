package com.zoonk.android.feature.checkpoint

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

/** [call] is a language unit's checkpoint, which is a call the conversation feature draws; any other unit's is `otherwise`. */
fun EntryProviderScope<NavKey>.checkpointEntries(
    app: AppContainer,
    navigator: AppNavigator,
    call: @Composable (route: AppRoute.Checkpoint, otherwise: @Composable () -> Unit) -> Unit,
) {
    entry<AppRoute.Checkpoint> { route -> call(route) { CheckpointScreen(route, app, navigator) } }
}
