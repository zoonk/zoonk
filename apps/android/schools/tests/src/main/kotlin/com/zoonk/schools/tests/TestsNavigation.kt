package com.zoonk.schools.tests

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.PilePage
import com.zoonk.schools.navigation.SchoolNavigator
import kotlinx.coroutines.launch

fun EntryProviderScope<NavKey>.testsEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    entry<PilePage> { page ->
        val pile = remember { app.tests.pile(page.assignmentId) }
        val model = viewModel { PileViewModel(app.tests, page.assignmentId) }
        val close: () -> Unit = { navigator.back() }
        val scope = rememberCoroutineScope()
        // What this phone kept is on the screen before the school answers.
        LaunchedEffect(Unit) { app.tests.restore(page.assignmentId) }
        val state by pile.collectShown()
        ResourceScaffold(state, close, onRetry = { scope.launch { pile.refresh() } }, onGoHome = close) { shown ->
            LaunchedEffect(shown) { model.open(shown) }
            PileScreen(page.title, page.assignmentId, model, app, onClose = close)
        }
    }
}
