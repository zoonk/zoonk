package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.GateMessage
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.api.models.Today
import java.util.UUID
import kotlinx.coroutines.launch

/** Whose page an address is: the learner's own to change, somebody else's as others see it, or one they blocked. */
@Composable
fun PersonScreen(
    route: AppRoute.Person,
    app: AppContainer,
    navigator: AppNavigator,
) {
    WithPerson(route.username, app, navigator, own = { OwnPageScreen(route, app, navigator) }) { somebody ->
        PersonPage(somebody, app, navigator, route.tab, route.skillId?.let(UUID::fromString))
    }
}

/** One thing somebody made, their own to change. */
@Composable
fun ProjectScreen(
    route: AppRoute.PersonProject,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val id = UUID.fromString(route.projectId)
    WithPerson(route.username, app, navigator, own = { OwnProjectScreen(id, app, navigator) }) { somebody ->
        PersonProjectScreen(PersonItem(somebody.person.username, id), canBlock = somebody.isFollowing != null, app, navigator)
    }
}

/** [username] is null at the learner's own `/page`, and their own name leads to the same screen. */
@Composable
private fun WithPerson(
    username: String?,
    app: AppContainer,
    navigator: AppNavigator,
    own: @Composable () -> Unit,
    somebody: @Composable (PersonAtAddress.Somebody) -> Unit,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val account = (session as? SessionState.SignedIn)?.takeUnless { it.isGuest }?.account?.user
    if (username == null || username == account?.username) {
        if (account == null) OwnPageGate(navigator) else own()
        return
    }

    val page = app.people.person[username]
    val state by page.collectShown()
    val scope = rememberCoroutineScope()
    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { page.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) {
        when (it) {
            PersonAtAddress.Own -> own()
            is PersonAtAddress.Somebody -> somebody(it)
            is PersonAtAddress.Blocked -> BlockedPage(it, app, navigator)
        }
    }
}

/** A guest has no page until there's an account to keep it. */
@Composable
private fun OwnPageGate(navigator: AppNavigator) =
    PageScaffold(onBack = { navigator.back() }) { padding ->
        GateMessage(
            title = stringResource(R.string.people_your_page),
            description = stringResource(R.string.people_gate),
            padding = padding,
        ) { main -> Button(onClick = { navigator.open(AppRoute.Login) }, modifier = main) { Text(stringResource(R.string.gate_log_in)) } }
    }

/** In the place of somebody's page, for whoever blocked them: it happened, and it can be undone. */
@Composable
private fun BlockedPage(
    person: PersonAtAddress.Blocked,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val ties = viewModel(key = "blocked-${person.username}") { PersonTiesViewModel(person.username, app.people) }
    VisitOf(ties.visit)
    ActOn(ties.failed) { app.snackbars.show(R.string.people_save_failed) }

    PageScaffold(onBack = { navigator.back() }) { padding ->
        Column(
            Modifier.padding(padding).padding(pagePadding()),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            MarkIcon(R.drawable.ic_block, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            WholeWordsText(
                stringResource(R.string.people_blocked, person.name),
                MaterialTheme.typography.titleLarge,
                Modifier.pageTitle(),
            )
            OutlinedButton(onClick = ties::unblock, busy = ties.isBlocking) { Text(stringResource(R.string.people_undo)) }
        }
    }
}
