package com.zoonk.android.data

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.SignalUnknownCredentialRequest
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import androidx.credentials.exceptions.domerrors.InvalidStateError
import androidx.credentials.exceptions.domerrors.NotAllowedError
import androidx.credentials.exceptions.publickeycredential.CreatePublicKeyCredentialDomException
import androidx.credentials.exceptions.publickeycredential.GetPublicKeyCredentialDomException
import androidx.credentials.exceptions.publickeycredential.SignalCredentialStateException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject

/**
 * Credential Manager's passkeys. Requests and answers are WebAuthn's own JSON, passed on unread. [host] is the window
 * its sheet opens on, asked for only when it does, since the one shown before may be gone.
 */
interface Passkeys {
    /** Android has passkeys from version 9. */
    val isSupported: Boolean

    /** Android keeps its passkeys behind the screen lock, so without one a device can only make them on another. */
    val canCreate: Boolean

    /** With [onlyHere], shows nothing unless this device can offer a passkey at once. */
    suspend fun sign(
        host: suspend () -> Activity,
        requestJson: String,
        onlyHere: Boolean = false,
    ): PasskeyAnswer

    suspend fun create(
        host: suspend () -> Activity,
        requestJson: String,
    ): PasskeyAnswer

    /** Stops the device offering the passkey that signed [responseJson], which its account no longer has. */
    suspend fun forget(
        requestJson: String,
        responseJson: String,
    )

    object None : Passkeys {
        override val isSupported = false
        override val canCreate = false

        override suspend fun sign(
            host: suspend () -> Activity,
            requestJson: String,
            onlyHere: Boolean,
        ) = PasskeyAnswer.NoneHere

        override suspend fun create(
            host: suspend () -> Activity,
            requestJson: String,
        ) = PasskeyAnswer.NoneHere

        override suspend fun forget(
            requestJson: String,
            responseJson: String,
        ) = Unit
    }
}

sealed interface PasskeyAnswer {
    data class Signed(
        val responseJson: String,
    ) : PasskeyAnswer

    data object Canceled : PasskeyAnswer

    data object NoneHere : PasskeyAnswer

    /** This device already holds a passkey of the account's. */
    data object AlreadyMade : PasskeyAnswer

    /** [cause] names the failure for the report: an exception's class, never its message. */
    data class Failed(
        val cause: String,
    ) : PasskeyAnswer
}

class DevicePasskeys(
    private val context: Context,
) : Passkeys {
    private val manager by lazy { CredentialManager.create(context) }

    override val isSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

    override val canCreate get() = isSupported && context.getSystemService(KeyguardManager::class.java).isDeviceSecure

    override suspend fun sign(
        host: suspend () -> Activity,
        requestJson: String,
        onlyHere: Boolean,
    ): PasskeyAnswer {
        val request =
            GetCredentialRequest(
                listOf(GetPublicKeyCredentialOption(requestJson)),
                preferImmediatelyAvailableCredentials = onlyHere,
            )
        return try {
            val answer =
                askOnSheet(host()) { sheet, cancellation, executor, callback ->
                    manager.getCredentialAsync(sheet, request, cancellation, executor, callback)
                }
            when (val credential = answer.credential) {
                is PublicKeyCredential -> PasskeyAnswer.Signed(credential.authenticationResponseJson)
                else -> PasskeyAnswer.Failed(credential.type)
            }
        } catch (e: GetCredentialException) {
            when {
                e is GetCredentialCancellationException -> PasskeyAnswer.Canceled

                // WebAuthn's own word for a prompt the person closed or left too long.
                e is GetPublicKeyCredentialDomException && e.domError is NotAllowedError -> PasskeyAnswer.Canceled

                e is NoCredentialException -> PasskeyAnswer.NoneHere

                // No Play services, so nothing here holds passkeys.
                e is GetCredentialProviderConfigurationException || e is GetCredentialUnsupportedException -> PasskeyAnswer.NoneHere

                else -> PasskeyAnswer.Failed(e.javaClass.simpleName)
            }
        }
    }

    override suspend fun create(
        host: suspend () -> Activity,
        requestJson: String,
    ): PasskeyAnswer =
        try {
            val made =
                askOnSheet(host()) { sheet, cancellation, executor, callback ->
                    manager.createCredentialAsync(sheet, CreatePublicKeyCredentialRequest(requestJson), cancellation, executor, callback)
                }
            when (made) {
                is CreatePublicKeyCredentialResponse -> PasskeyAnswer.Signed(made.registrationResponseJson)
                else -> PasskeyAnswer.Failed(made.type)
            }
        } catch (e: CreateCredentialException) {
            val domError = (e as? CreatePublicKeyCredentialDomException)?.domError
            when {
                e is CreateCredentialCancellationException || domError is NotAllowedError -> PasskeyAnswer.Canceled
                domError is InvalidStateError -> PasskeyAnswer.AlreadyMade
                else -> PasskeyAnswer.Failed(e.javaClass.simpleName)
            }
        }

    override suspend fun forget(
        requestJson: String,
        responseJson: String,
    ) {
        val rpId = Json.parseToJsonElement(requestJson).jsonObject["rpId"] ?: return
        val credentialId = Json.parseToJsonElement(responseJson).jsonObject["id"] ?: return
        val unknown =
            buildJsonObject {
                put("rpId", rpId)
                put("credentialId", credentialId)
            }
        try {
            manager.signalCredentialState(SignalUnknownCredentialRequest(unknown.toString()))
        } catch (e: SignalCredentialStateException) {
            // Not every provider can be told; it then offers the passkey again.
        }
    }
}
