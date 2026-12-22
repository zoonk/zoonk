package com.zoonk.android.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.SignInResult
import kotlinx.coroutines.launch

class DebugSignInReceiver : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        val token = intent.getStringExtra("token")
        if (token.isNullOrBlank()) {
            logFailure("The token extra is missing or blank.")
            return
        }
        val container = (context.applicationContext as ZoonkApplication).container
        val pending = goAsync()
        container.scope.launch {
            try {
                when (val result = container.sessions.signIn { token }) {
                    SignInResult.SignedIn -> Log.i(TAG, "Debug sign-in succeeded.")
                    SignInResult.Obsolete -> logFailure("Another sign-in or sign-out finished first. Get a fresh session token.")
                    is SignInResult.Failed -> logFailure(result.error.recovery())
                }
            } finally {
                pending.finish()
            }
        }
    }
}

private fun ApiError.recovery(): String =
    when (this) {
        ApiError.Network -> "The API request failed. Check that the local API is running and reachable from this device."
        ApiError.NotFound -> "The API could not find the account. Check the Debug build's API URL and get a token from that API."
        ApiError.Unauthorized -> "The API rejected the session token. Get a fresh session token from the Debug build's API."
        ApiError.Unavailable, ApiError.UpdateNeeded -> "The API could not validate the session. Check the API logs."
    }

private fun logFailure(reason: String) = Log.w(TAG, "Debug sign-in failed. $reason Run $BROADCAST_COMMAND")

private const val TAG = "ZoonkSession"
private const val BROADCAST_COMMAND =
    "adb shell am broadcast -a com.zoonk.debug.SIGN_IN -n com.zoonk.debug/com.zoonk.android.app.DebugSignInReceiver --es token '<session-token>'"
