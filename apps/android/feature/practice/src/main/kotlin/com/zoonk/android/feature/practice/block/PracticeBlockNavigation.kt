package com.zoonk.android.feature.practice.block

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

/** [mapReview] draws a block that reviews mind maps, which are the plan feature's. */
fun EntryProviderScope<NavKey>.practiceBlockEntries(
    app: AppContainer,
    navigator: AppNavigator,
    mapReview: @Composable (MapReview) -> Unit,
) {
    entry<AppRoute.QuestionBlock> { QuestionBlockScreen(it, app, navigator, mapReview) }
}
