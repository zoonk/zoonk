package com.zoonk.android.feature.skilltest

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.GateAsk
import com.zoonk.android.navigation.SignInGate
import com.zoonk.android.ui.scaffold.TaskScaffold

fun EntryProviderScope<NavKey>.skillTestEntries(
    app: AppContainer,
    navigator: AppNavigator,
    call: @Composable (SkillTestCall) -> Unit,
) {
    entry<AppRoute.SkillTest> { SkillTestScreen(it, app, navigator, call) }
}

@Composable
internal fun SkillTestLogIn(navigator: AppNavigator) =
    TaskScaffold(
        onClose = navigator::closeTask,
        lonePage = true,
    ) { padding -> SignInGate(GateAsk.CreateAccount, navigator, padding, page = null) }
