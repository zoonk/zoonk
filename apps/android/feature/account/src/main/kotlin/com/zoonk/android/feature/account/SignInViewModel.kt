package com.zoonk.android.feature.account

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppleCallback
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoginMethod
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.SignInProvider
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.toApiError
import com.zoonk.android.ui.SheetWindow
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.io.IOException
import kotlin.coroutines.cancellation.CancellationException

enum class SignInWork { Google, Apple, Passkey, SendCode }

/** Main's central login: Google, Apple, a passkey, then an email code; a guest signing in keeps its progress. */
@OptIn(SavedStateHandleSaveableApi::class)
class SignInViewModel(
    private val account: AccountStore,
    private val passkeys: PasskeyStore,
    private val sessions: SessionStore,
    handle: SavedStateHandle,
) : ViewModel() {
    val emailField = handle.saveable(key = "emailField", saver = TextFieldState.Saver) { TextFieldState() }
    val email get() = emailField.text.toString()
    var codeSentTo by handle.saveable { mutableStateOf<String?>(null) }
        private set
    val code =
        EmailCodeEntry(
            handle,
            viewModelScope,
            send = { codeSentTo?.let { account.sendEmailCode(it) } },
            check = { typed -> codeSentTo?.let { failure(account.signInWithEmailCode(it, typed)) } },
        )
    var work by mutableStateOf<SignInWork?>(null)
        private set
    private var error by mutableStateOf<AccountFailure?>(null)
    private var failedEmail by mutableStateOf("")
    var failure: AccountFailure?
        get() = error.takeIf { email == failedEmail }
        private set(value) {
            failedEmail = email
            error = value
        }

    val hasPasskeys get() = passkeys.isSupported
    val window = SheetWindow()

    /** A passkey asked for and not answered yet. */
    private var asking: Job? = null
    private var hasOfferedPasskey by handle.saveable { mutableStateOf(false) }

    /** This visit to the ways in: leaving closes a passkey's prompt and what a way in answered. */
    val visit =
        Visit {
            stopAsking()
            failure = null
        }

    /** Apple's answer came back but no longer matched a sign-in this app started. */
    var appleExpired by mutableStateOf(false)
        private set

    /** The way in this device used last, which its button marks. */
    var lastLogin by mutableStateOf<LoginMethod?>(null)
        private set

    init {
        viewModelScope.launch { lastLogin = sessions.lastLogin() }
    }

    fun sendCode() {
        val normalized = email.trim().lowercase()
        if (work != null) return
        stopAsking()
        if (!isEmailLike(normalized)) {
            failure = AccountFailure.InvalidEmail
            return
        }
        run(SignInWork.SendCode) {
            failure = account.sendEmailCode(normalized)
            if (failure == null) {
                code.reset()
                codeSentTo = normalized
            }
        }
    }

    fun changeEmail() {
        if (code.isBusy) return
        codeSentTo = null
        code.reset()
        failure = null
    }

    /** Asks as the ways in open: only someone with a passkey on this device sees anything, and closing it says nothing. */
    fun offerPasskey() {
        if (hasOfferedPasskey || !hasPasskeys || work != null) return
        hasOfferedPasskey = true
        val started = visit.number
        asking =
            viewModelScope.launch {
                val answer = passkeys.askToSignIn(window::shown, onlyHere = true)
                asking = null
                if (answer is PasskeySignIn.Answered) signIn(answer, started)
            }
    }

    fun startPasskey() {
        if (work != null) return
        start(SignInWork.Passkey)
        val started = visit.number
        asking =
            viewModelScope.launch {
                val answer = passkeys.askToSignIn(window::shown)
                asking = null
                work = null
                when (answer) {
                    is PasskeySignIn.Answered -> {
                        signIn(answer, started)
                    }

                    PasskeySignIn.Canceled -> {}

                    PasskeySignIn.NoneHere -> {
                        failure = AccountFailure.NoPasskeyHere
                    }

                    is PasskeySignIn.NotStarted -> {
                        failure = accountFailure(answer.cause.toApiError(), (answer.cause as? ApiException)?.code, cause = answer.cause)
                    }

                    is PasskeySignIn.Failed -> {
                        failure = AccountFailure.PasskeyUnavailable
                        ShownFailures.report(ShownFailure.SignInFailed, SignInProvider.Passkey, answer.cause)
                    }
                }
            }
    }

    private fun signIn(
        passkey: PasskeySignIn.Answered,
        started: Int,
    ) = run(SignInWork.Passkey) {
        val refused = failure(passkeys.signIn(passkey))
        if (refused == AccountFailure.PasskeyDeleted) lastLogin = sessions.lastLogin()
        if (started == visit.number) failure = refused
    }

    /** Another way in takes the place of a passkey's prompt. */
    private fun stopAsking() {
        val prompt = asking ?: return
        asking = null
        prompt.cancel()
        if (work == SignInWork.Passkey) work = null
    }

    private fun start(kind: SignInWork) {
        stopAsking()
        work = kind
        failure = null
        appleExpired = false
    }

    /** The session Google's sheet opened over: its answer signs in only while that's still current. */
    private var googleStartedFrom: AuthenticatedSession? = null

    fun startGoogle() {
        googleStartedFrom = sessions.current
        start(SignInWork.Google)
    }

    fun finishGoogle(token: GoogleIdToken) {
        when (token) {
            GoogleIdToken.Canceled -> {
                work = null
            }

            is GoogleIdToken.Failed -> {
                work = null
                failure = AccountFailure.SignIn
                ShownFailures.report(ShownFailure.SignInFailed, SignInProvider.Google, token.cause)
            }

            is GoogleIdToken.Received -> {
                if (sessions.current != googleStartedFrom) {
                    work = null
                    return
                }
                viewModelScope.launch {
                    try {
                        show(account.signInWithGoogle(token.idToken))
                    } finally {
                        work = null
                    }
                }
            }
        }
    }

    /** The authorize page to open, or null when this session can't start one now. */
    suspend fun startApple(): String? {
        start(SignInWork.Apple)
        return try {
            sessions.startAppleSignIn()
        } catch (e: CancellationException) {
            work = null
            throw e
        } catch (e: IllegalStateException) {
            // Restoring or unavailable: no session to start from yet.
            work = null
            null
        } catch (e: IOException) {
            work = null
            failure = AccountFailure.SignIn
            null
        }
    }

    fun failApple(cause: String) {
        work = null
        failure = AccountFailure.SignIn
        ShownFailures.report(ShownFailure.SignInFailed, SignInProvider.Apple, cause)
    }

    /**
     * Back from Apple. The page closing without an answer clears nothing: a browser without Auth
     * Tab returns its answer through the App Link meanwhile, and clearing the pending sign-in would
     * race it.
     */
    fun finishApple(callback: AppleCallback?) {
        if (callback == null) {
            work = null
            return
        }
        viewModelScope.launch {
            try {
                val result = sessions.completeAppleSignIn(callback)
                val error = callback.error
                when {
                    error == APPLE_USER_CANCELED -> {}

                    error != null -> {
                        failure = AccountFailure.SignIn
                        val code = error.takeIf(APPLE_ERROR_CODE::matches) ?: "unrecognized"
                        ShownFailures.report(ShownFailure.SignInFailed, SignInProvider.Apple, code)
                    }

                    result == SignInResult.Obsolete -> {
                        appleExpired = true
                    }

                    else -> {
                        show(result)
                    }
                }
            } finally {
                work = null
            }
        }
    }

    private fun show(result: SignInResult) {
        failure(result)?.let { failure = it }
    }

    private fun failure(result: SignInResult): AccountFailure? = (result as? SignInResult.Failed)?.let { accountFailure(it.error, it.code) }

    private fun run(
        kind: SignInWork,
        block: suspend () -> Unit,
    ) {
        work = kind
        viewModelScope.launch {
            try {
                block()
            } finally {
                work = null
            }
        }
    }

    companion object {
        private const val APPLE_USER_CANCELED = "user_cancelled_authorize"

        /** Apple's error codes, such as `invalid_request`: anything else in the return link isn't Apple's and isn't sent. */
        private val APPLE_ERROR_CODE = Regex("[a-z_]{1,64}")
    }
}

/** A light check, as Apple's: the server has the last word. */
internal fun isEmailLike(email: String): Boolean {
    val parts = email.split("@")
    return parts.size == 2 && parts[0].isNotEmpty() && '.' in parts[1] && email.none(Char::isWhitespace)
}
