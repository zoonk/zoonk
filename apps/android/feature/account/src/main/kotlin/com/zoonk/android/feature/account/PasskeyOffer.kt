package com.zoonk.android.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.R
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.HostSheets
import com.zoonk.android.ui.SheetWindow
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Duration.Companion.seconds

/** What follows the name of a new account: a passkey is offered once where one can be made, and signing up is over. */
@OptIn(SavedStateHandleSaveableApi::class)
class SignUpViewModel(
    private val passkeys: PasskeyStore,
    handle: SavedStateHandle,
) : ViewModel() {
    enum class Step { Naming, Offer, Over }

    /** The session that was asked for its name here, by its local id: only a new account is. */
    private var signingUp by handle.saveable { mutableStateOf<String?>(null) }
    var step by handle.saveable { mutableStateOf(Step.Naming) }
        private set

    /** An account restored after Android reclaimed the app isn't back yet, and the login screen isn't its place. */
    val isUnderWay get() = signingUp != null

    fun isNaming(session: AuthenticatedSession) = signingUp == session.localId && step == Step.Naming

    var isCreating by mutableStateOf(false)
        private set
    private var deciding: Job? = null
    private var creating: Job? = null

    val window = SheetWindow()
    val visit = Visit(onEnd = { creating?.cancel() })
    private val failure = visit.outcome<Unit>()
    val hasFailed get() = failure.value != null

    fun askForName(session: AuthenticatedSession) {
        signingUp = session.localId
        step = Step.Naming
    }

    /** [session]'s account has a name: one that just said it here may be offered a passkey, and any other is done. */
    fun finishNaming(session: AuthenticatedSession) {
        if (signingUp != session.localId) {
            step = Step.Over
            return
        }
        if (step != Step.Naming || deciding != null) return
        deciding =
            viewModelScope.launch {
                val mayOffer = withTimeoutOrNull(OFFER_WAIT) { passkeys.mayOffer(session) } == true
                step = if (mayOffer) Step.Offer else Step.Over
                deciding = null
            }
    }

    fun create(session: AuthenticatedSession) {
        if (isCreating) return
        val started = visit.number
        failure.clear()
        isCreating = true
        creating =
            viewModelScope.launch {
                try {
                    when (passkeys.carryOn(passkeys.start(PasskeyChange.Add, session), session, window::shown)) {
                        PasskeyResult.Done -> {
                            step = Step.Over
                        }

                        PasskeyResult.Canceled, PasskeyResult.Obsolete -> {}

                        else -> {
                            failure.send(started, Unit)
                        }
                    }
                } finally {
                    isCreating = false
                }
            }
    }

    fun skip() {
        if (!isCreating) step = Step.Over
    }

    private companion object {
        /** A slow connection never keeps a new account from the app for an offer. */
        val OFFER_WAIT = 5.seconds
    }
}

@Composable
internal fun PasskeyOffer(signUp: SignUpViewModel) {
    VisitOf(signUp.visit)
    HostSheets(signUp.window)

    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Icon(painterResource(R.drawable.ic_scan_face), contentDescription = null, modifier = Modifier.size(48.dp))
        StepTitle(stringResource(R.string.account_passkey_offer_title), textAlign = TextAlign.Center)
        Text(
            text = stringResource(R.string.account_passkey_offer_description),
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
    }
}

/** [PasskeyOffer]'s two ways on, for the task's bottom bar. */
@Composable
internal fun PasskeyOfferActions(
    signUp: SignUpViewModel,
    session: AuthenticatedSession,
) {
    TaskActionBar {
        TaskActions { main ->
            QuietAction(onClick = signUp::skip, enabled = !signUp.isCreating) {
                Text(stringResource(R.string.account_skip_passkey))
            }
            Button(onClick = { signUp.create(session) }, modifier = main, busy = signUp.isCreating) {
                Text(stringResource(R.string.account_create_passkey))
            }
        }
    }
}
