package com.zoonk.android.feature.conversation

import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

/** [ask] is the buddy's button on a call's result, which the buddy's own feature draws. */
fun EntryProviderScope<NavKey>.conversationEntries(
    app: AppContainer,
    navigator: AppNavigator,
    ask: @Composable (TutorScope.Call) -> Unit,
) {
    entry<AppRoute.Call> { route -> CallPageScreen(route, app, navigator, ask) }
    entry<AppRoute.Conversation> { route -> ConversationScreen(route, app, navigator, ask) }
}
