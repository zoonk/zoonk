package com.zoonk.android.navigation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.BottomBar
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

@Composable
fun SignInGate(
    ended: Boolean,
    navigator: AppNavigator,
    padding: PaddingValues,
) {
    GateMessage(
        title = stringResource(if (ended) R.string.gate_session_ended_title else R.string.gate_sign_in_title),
        description = if (ended) stringResource(R.string.gate_session_ended_description) else null,
        padding = padding,
    ) { main ->
        // A learner who was logged out still has a plan; a second start would make a new one.
        if (!ended) {
            OutlinedButton(onClick = { navigator.open(AppRoute.StartGoal()) }) { Text(stringResource(R.string.gate_build_plan)) }
        }
        Button(onClick = { navigator.open(AppRoute.Login) }, modifier = main) { Text(stringResource(R.string.gate_log_in)) }
    }
}

/**
 * A gate that is the page's whole content: its ways in ([action], the main one
 * given the `main` modifier of [TaskActions]) in the page's bottom bar.
 */
@Composable
fun GateMessage(
    illustration: (@Composable () -> Unit)? = null,
    title: String,
    description: String?,
    padding: PaddingValues,
    action: @Composable (main: Modifier) -> Unit,
) {
    Column(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
        BeforeFold(Modifier.weight(1f)) { beforeFold ->
            Box(
                modifier =
                    beforeFold
                        .fillMaxSize()
                        .verticalScroll(rememberBarScrollState())
                        .padding(24.dp),
                contentAlignment = if (illustration == null) Alignment.Center else Alignment.TopStart,
            ) {
                if (illustration != null) {
                    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
                        PageHeader(title, description)
                        illustration()
                    }
                } else {
                    CenteredMessage(R.drawable.ic_lock, title, description)
                }
            }
        }
        BottomBar { TaskActions(content = action) }
    }
}

/** What a screen with nothing to read or fill in says, for the middle of it: its mark, the title and one line. */
@Composable
fun CenteredMessage(
    @DrawableRes icon: Int,
    title: String,
    description: String?,
    modifier: Modifier = Modifier,
    iconSize: Dp = 24.dp,
    iconTint: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Icon(
            painterResource(icon),
            contentDescription = null,
            modifier = Modifier.size(iconSize),
            tint = iconTint,
        )
        StepTitle(title, textAlign = TextAlign.Center)
        if (description != null) {
            Text(
                text = description,
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
    }
}
