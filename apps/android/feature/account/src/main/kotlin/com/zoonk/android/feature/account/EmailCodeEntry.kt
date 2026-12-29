package com.zoonk.android.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.delete
import androidx.compose.foundation.text.input.then
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.R
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.fitTo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

enum class ResendStatus { Sent, RateLimited, Failed }

/**
 * A code we emailed, as main's `useCodeEntry`: [check] tries what's typed, null when it went through, and [send] emails
 * another. A wrong code isn't tried again, since each try spends one of the few it has.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class EmailCodeEntry(
    handle: SavedStateHandle,
    private val scope: CoroutineScope,
    private val send: suspend () -> AccountFailure?,
    private val check: suspend (code: String) -> AccountFailure?,
) {
    val field = handle.saveable(key = "emailCode", saver = TextFieldState.Saver) { TextFieldState() }
    val typed get() = field.text.toString()
    private var rejectedCode by handle.saveable { mutableStateOf<String?>(null) }
    val isRejected get() = typed == rejectedCode
    private var error by mutableStateOf<AccountFailure?>(null)
    private var failedCode by mutableStateOf("")
    var failure: AccountFailure?
        get() = if (isRejected) AccountFailure.WrongCode else error.takeIf { typed == failedCode }
        private set(value) {
            failedCode = typed
            error = value
        }
    var resend by mutableStateOf<ResendStatus?>(null)
        private set
    var isChecking by mutableStateOf(false)
        private set
    var isSending by mutableStateOf(false)
        private set
    val isBusy get() = isChecking || isSending

    /** The code never went out. */
    private var isUnsent by mutableStateOf(false)

    /** A code that expired, was locked or never went out can't be tried; only a new one helps. */
    val needsNewCode get() = isUnsent || failure == AccountFailure.CodeExpired || failure == AccountFailure.CodeLocked

    /** A full code that wasn't turned away already. */
    val canSubmit get() = typed.length == CODE_LENGTH && !isRejected && !isSending

    private var watching: Job? = null
    val visit =
        Visit {
            watching?.cancel()
            watching = null
            reset()
        }

    /** Starts over for a code just asked for; [unsent] is why it didn't go out. */
    fun reset(unsent: AccountFailure? = null) {
        field.clearText()
        rejectedCode = null
        resend = null
        failure = unsent
        isUnsent = unsent != null
    }

    /** A full code is checked at once, as main's code boxes submit when filled. */
    fun observe() {
        if (watching != null) return
        val started = visit.number
        watching =
            scope.launch(start = CoroutineStart.UNDISPATCHED) {
                snapshotFlow { typed }.drop(1).collect { code ->
                    if (started == visit.number && code.length == CODE_LENGTH) submit()
                }
            }
    }

    fun submit() {
        if (isBusy || needsNewCode || isRejected) return
        resend = null
        if (typed.length != CODE_LENGTH) {
            failure = AccountFailure.WrongCode
            return
        }
        val started = visit.number
        val checked = typed
        isChecking = true
        scope.launch {
            try {
                val answer = check(checked)
                if (started != visit.number) return@launch
                failure = answer
                if (answer == AccountFailure.WrongCode) rejectedCode = checked
            } finally {
                isChecking = false
            }
        }
    }

    fun sendAgain() {
        if (isBusy) return
        val started = visit.number
        resend = null
        isSending = true
        scope.launch {
            try {
                val unsent = send()
                if (started != visit.number) return@launch
                if (unsent == null) reset()
                resend =
                    when (unsent) {
                        null -> ResendStatus.Sent
                        AccountFailure.RateLimited -> ResendStatus.RateLimited
                        else -> ResendStatus.Failed
                    }
            } finally {
                isSending = false
            }
        }
    }

    companion object {
        const val CODE_LENGTH = 6
    }
}

/** Entering a code sent to [email], under its screen's or sheet's own title: [submit] checks it, and [leave] is the way out. */
@Composable
internal fun EmailCodeForm(
    code: EmailCodeEntry,
    email: String,
    submit: String,
    leave: String,
    onLeave: () -> Unit,
) {
    val focus = remember { FocusRequester() }
    VisitOf(code.visit)
    LaunchedEffect(code) { code.observe() }
    LaunchedEffect(Unit) { focus.requestFocus() }

    AuthDescription(stringResource(R.string.account_check_email_description, email))
    EmailCodeField(code, Modifier.fillMaxWidth().focusRequester(focus), onGo = code::submit)

    Column {
        if (code.needsNewCode) {
            WorkingButton(stringResource(R.string.account_send_new_code), isWorking = code.isSending, onClick = code::sendAgain)
        } else {
            WorkingButton(
                submit,
                isWorking = code.isChecking,
                onClick = code::submit,
                enabled = code.canSubmit,
            )
        }

        EmailCodeStatus(code, Modifier.padding(top = 8.dp))

        FlowRow(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
            if (!code.needsNewCode) {
                // Not while a code is checked: its answer would land on the new code's empty box.
                TextButton(busy = code.isSending, onClick = code::sendAgain, enabled = !code.isBusy) {
                    Text(stringResource(R.string.account_send_again))
                }
            }
            TextButton(onClick = onLeave, enabled = !code.isBusy) { Text(leave) }
        }
    }
}

/** [onGo] is the keyboard's Go; without one its key only closes the keyboard. */
@Composable
internal fun EmailCodeField(
    code: EmailCodeEntry,
    modifier: Modifier = Modifier,
    onGo: (() -> Unit)? = null,
) {
    val failure = code.failure
    val message = failure?.takeIf { code.resend == null }?.let { failureMessage(it) }

    OutlinedTextField(
        state = code.field,
        inputTransformation = VerificationCodeInput,
        modifier =
            modifier.semantics {
                contentType = ContentType.SmsOtpCode
                if (message != null) error(message)
            },
        label = stringResource(R.string.account_code_label),
        isError = failure == AccountFailure.WrongCode || code.needsNewCode,
        enabled = !code.needsNewCode,
        readOnly = code.isChecking,
        lineLimits = TextFieldLineLimits.SingleLine,
        keyboardOptions =
            KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = if (onGo == null) ImeAction.Done else ImeAction.Go),
        onKeyboardAction = onGo?.let { go -> { go() } },
    )
}

@Composable
internal fun EmailCodeStatus(
    code: EmailCodeEntry,
    modifier: Modifier = Modifier,
) {
    val message =
        when (code.resend) {
            ResendStatus.Sent -> stringResource(R.string.account_new_code_sent)
            ResendStatus.RateLimited -> stringResource(R.string.account_new_code_wait)
            ResendStatus.Failed -> stringResource(R.string.account_new_code_failed)
            null -> code.failure?.let { failureMessage(it) }
        }
    AuthStatus(message, modifier, quiet = code.resend == ResendStatus.Sent)
}

private val VerificationCodeInput =
    InputTransformation {
        for (index in length - 1 downTo 0) {
            if (charAt(index) !in '0'..'9') delete(index, index + 1)
        }
    }.then(InputTransformation.fitTo(EmailCodeEntry.CODE_LENGTH))
