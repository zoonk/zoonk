package com.zoonk.android.navigation

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.StopMessage
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.PAGE_GAP
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.rememberBarScrollState

@Composable
fun AccountUnavailable(
    app: AppContainer,
    modifier: Modifier = Modifier,
) {
    BeforeFold(modifier) { beforeFold ->
        Column(
            modifier = beforeFold.fillMaxSize().verticalScroll(rememberBarScrollState()).padding(vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            AccountUnavailableNotice(app, Modifier.taskColumn())
        }
    }
}

@Composable
fun AccountUnavailableNotice(
    app: AppContainer,
    modifier: Modifier = Modifier,
    inBar: Boolean = true,
) {
    if (app.sessions.current == null) {
        LoadFailedMessage(onRetry = app::retrySessionRestore, modifier = modifier, inBar = inBar)
        return
    }
    EmptyState(
        title = stringResource(R.string.account_unavailable),
        description = stringResource(R.string.account_unavailable_description),
        modifier = modifier,
        icon = R.drawable.ic_wifi_off,
    ) {
        LoadFailureRetry(app::retrySessionRestore, inBar = inBar)
    }
}

/** A gated page's own title and line, which its gate stands under. */
data class GatePage(
    @param:StringRes val title: Int,
    @param:StringRes val description: Int? = null,
)

/** Whom main's gate speaks to: a visitor, a learner whose session ended, or a guest, who has a plan but no account. */
enum class GateAsk { LogIn, LogInAgain, CreateAccount }

/**
 * Main's `AuthGate`: under the [page] it stands in and what that page still says ([intro]), or, with no page, main's
 * `AuthGateScreen`, a task's whole screen.
 */
@Composable
fun SignInGate(
    ask: GateAsk,
    navigator: AppNavigator,
    padding: PaddingValues,
    page: GatePage?,
    intro: (@Composable () -> Unit)? = null,
) {
    val title =
        when (ask) {
            GateAsk.LogIn -> R.string.gate_sign_in_title
            GateAsk.LogInAgain -> R.string.gate_session_ended_title
            GateAsk.CreateAccount -> R.string.gate_create_account_title
        }.let { stringResource(it) }
    val description =
        when (ask) {
            GateAsk.LogIn -> null
            GateAsk.LogInAgain -> stringResource(R.string.gate_session_ended_description)
            GateAsk.CreateAccount -> stringResource(R.string.gate_create_account_description)
        }
    val logIn = { navigator.open(AppRoute.Login) }
    val ways: @Composable (Modifier) -> Unit = { main ->
        when (ask) {
            GateAsk.LogIn -> {
                QuietAction(onClick = { navigator.open(AppRoute.StartGoal()) }) { Text(stringResource(R.string.gate_build_plan)) }
                Button(onClick = logIn, modifier = main) { Text(stringResource(R.string.gate_log_in)) }
            }

            // A learner who was logged out still has a plan; a second start would make a new one.
            GateAsk.LogInAgain -> {
                Button(onClick = logIn, modifier = main) { Text(stringResource(R.string.gate_log_in)) }
            }

            GateAsk.CreateAccount -> {
                QuietAction(onClick = logIn) { Text(stringResource(R.string.gate_log_in)) }
                Button(onClick = logIn, modifier = main) { Text(stringResource(R.string.limit_create_account)) }
            }
        }
    }

    if (page == null) {
        GateFrame(padding, ways) {
            StopMessage(R.drawable.ic_lock, title, description, Modifier.taskColumn().padding(vertical = 24.dp), Modifier.pageTitle())
        }
    } else {
        // One line at most: the gate's own, or else the page's.
        val line = if (description == null) page.description?.let { stringResource(it) } else null
        GateMessage(stringResource(page.title), line, padding, ways) {
            intro?.invoke()
            EmptyState(title = title, description = description, icon = R.drawable.ic_lock)
        }
    }
}

/**
 * A gate that is the page's whole content: the page's title and line, what the gate says right under them, and its ways in
 * ([action], the main one given the `main` modifier of [TaskActions]) in the page's bottom bar.
 */
@Composable
fun GateMessage(
    title: String,
    description: String?,
    padding: PaddingValues,
    action: @Composable (main: Modifier) -> Unit,
    message: @Composable () -> Unit,
) {
    GateFrame(padding, action) {
        Column(Modifier.fillMaxWidth().padding(pagePadding()), verticalArrangement = Arrangement.spacedBy(PAGE_GAP)) {
            PageHeader(title, description)
            message()
        }
    }
}

@Composable
private fun GateFrame(
    padding: PaddingValues,
    action: @Composable (main: Modifier) -> Unit,
    content: @Composable () -> Unit,
) {
    Column(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
        BeforeFold(Modifier.weight(1f)) { beforeFold ->
            Column(
                modifier = beforeFold.fillMaxSize().verticalScroll(rememberBarScrollState()),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) { content() }
        }
        BottomBar { TaskActions(content = action) }
    }
}
