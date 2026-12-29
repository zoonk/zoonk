package com.zoonk.android.feature.account

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import com.zoonk.android.data.askOnSheet

sealed interface GoogleIdToken {
    data class Received(
        val idToken: String,
    ) : GoogleIdToken

    data object Canceled : GoogleIdToken

    /** [cause] names the failure for the report: an exception's class, never its message. */
    data class Failed(
        val cause: String,
    ) : GoogleIdToken
}

/**
 * Credential Manager's "Sign in with Google" sheet for the API's Web client ([serverClientId]).
 * [activityContext] must be an activity's: the sheet shows over it.
 */
suspend fun requestGoogleIdToken(
    activityContext: Context,
    serverClientId: String,
): GoogleIdToken {
    val request =
        GetCredentialRequest
            .Builder()
            .addCredentialOption(GetSignInWithGoogleOption.Builder(serverClientId).build())
            .build()
    return try {
        val manager = CredentialManager.create(activityContext)
        val answer =
            askOnSheet(activityContext) { sheet, cancellation, executor, callback ->
                manager.getCredentialAsync(sheet, request, cancellation, executor, callback)
            }
        val credential = answer.credential
        if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            GoogleIdToken.Received(GoogleIdTokenCredential.createFrom(credential.data).idToken)
        } else {
            GoogleIdToken.Failed(credential.type)
        }
    } catch (e: GetCredentialCancellationException) {
        GoogleIdToken.Canceled
    } catch (e: GetCredentialException) {
        GoogleIdToken.Failed(e.javaClass.simpleName)
    } catch (e: GoogleIdTokenParsingException) {
        GoogleIdToken.Failed(e.javaClass.simpleName)
    }
}
