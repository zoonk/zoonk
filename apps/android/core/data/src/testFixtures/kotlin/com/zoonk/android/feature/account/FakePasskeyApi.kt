package com.zoonk.android.feature.account

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.models.DeletedPasskey
import com.zoonk.api.models.Passkey
import com.zoonk.api.models.PasskeyAttempt
import com.zoonk.api.models.PasskeyAttemptResponse
import com.zoonk.api.models.PasskeyConfirmation
import com.zoonk.api.models.PasskeyCreation
import com.zoonk.api.models.PasskeyDeletionResponse
import com.zoonk.api.models.PasskeyProof
import kotlinx.coroutines.CompletableDeferred

/** An account's passkeys. A change needs [confirmation] proved first, by [code] or by a passkey's answer. */
class FakePasskeyApi : PasskeyApi {
    val passkeys = mutableListOf<Passkey>()
    var confirmation: PasskeyConfirmation? = null
    val code = "123456"
    val signInBearers = mutableListOf<String?>()
    var signInFailure: ApiException? = null
    var startGate: CompletableDeferred<Unit>? = null

    override suspend fun startSignIn() = PasskeyAttempt("sign-in", """{"rpId":"zoonk.test"}""")

    override suspend fun signIn(
        attemptToken: String,
        responseJson: String,
        current: AuthenticatedSession?,
    ): String {
        signInBearers += current?.bearerToken
        signInFailure?.let { throw it }
        return "token-b"
    }

    override suspend fun list(session: AuthenticatedSession) = passkeys.toList()

    override suspend fun startAdding(
        session: AuthenticatedSession,
        proof: PasskeyProof,
    ): PasskeyAttemptResponse {
        startGate?.await()
        val asked = asked(proof)
        return PasskeyAttemptResponse(PasskeyAttempt("add", "new passkey options").takeIf { asked == null }, asked)
    }

    override suspend fun save(
        session: AuthenticatedSession,
        passkey: PasskeyCreation,
    ) = Passkey(createdAt = null, id = "new", name = passkey.name).also { passkeys += it }

    override suspend fun rename(
        session: AuthenticatedSession,
        id: String,
        name: String,
    ) = Passkey(createdAt = null, id = id, name = name)

    override suspend fun delete(
        session: AuthenticatedSession,
        id: String,
        proof: PasskeyProof,
    ): PasskeyDeletionResponse {
        val asked = asked(proof)
        if (asked == null) passkeys.removeAll { it.id == id }
        return PasskeyDeletionResponse(asked, DeletedPasskey("credential of $id", "zoonk.test").takeIf { asked == null })
    }

    private fun asked(proof: PasskeyProof): PasskeyConfirmation? {
        if (proof.emailCode != null && proof.emailCode != code) throw ApiException(ApiError.Unavailable, "EMAIL_SIGN_IN_CODE_INVALID", 400)
        if (proof.emailCode != null || proof.passkeyResponseJson != null) confirmation = null
        return confirmation
    }
}
