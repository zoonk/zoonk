package com.zoonk.android.feature.account

import android.app.Activity
import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoginMethod
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.PasskeyAnswer
import com.zoonk.android.data.Passkeys
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.perform
import com.zoonk.api.models.DeletedPasskey
import com.zoonk.api.models.Passkey
import com.zoonk.api.models.PasskeyAttempt
import com.zoonk.api.models.PasskeyAttemptResponse
import com.zoonk.api.models.PasskeyConfirmation
import com.zoonk.api.models.PasskeyCreation
import com.zoonk.api.models.PasskeyDeletionResponse
import com.zoonk.api.models.PasskeyProof
import com.zoonk.api.models.PasskeySessionRequest
import com.zoonk.api.models.PasskeyUpdate
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException

interface PasskeyApi {
    suspend fun startSignIn(): PasskeyAttempt

    /** Sends [current]'s bearer so a guest's progress moves to the account. */
    suspend fun signIn(
        attemptToken: String,
        responseJson: String,
        current: AuthenticatedSession?,
    ): String

    suspend fun list(session: AuthenticatedSession): List<Passkey>

    suspend fun startAdding(
        session: AuthenticatedSession,
        proof: PasskeyProof,
    ): PasskeyAttemptResponse

    suspend fun save(
        session: AuthenticatedSession,
        passkey: PasskeyCreation,
    ): Passkey

    suspend fun rename(
        session: AuthenticatedSession,
        id: String,
        name: String,
    ): Passkey

    /** Deletes it, or says how to prove it's them first. */
    suspend fun delete(
        session: AuthenticatedSession,
        id: String,
        proof: PasskeyProof,
    ): PasskeyDeletionResponse
}

class LivePasskeyApi(
    private val api: ApiClients,
) : PasskeyApi {
    override suspend fun startSignIn() = perform { api.clients(null).sessions.createPasskeySignInAttempt() }

    override suspend fun signIn(
        attemptToken: String,
        responseJson: String,
        current: AuthenticatedSession?,
    ) = perform { api.clients(current).sessions.createPasskeySession(PasskeySessionRequest(attemptToken, responseJson)) }.token

    override suspend fun list(session: AuthenticatedSession) = perform { api.clients(session).passkeys.listPasskeys() }.passkeys

    override suspend fun startAdding(
        session: AuthenticatedSession,
        proof: PasskeyProof,
    ) = perform { api.clients(session).passkeys.createPasskeyAttempt(proof) }

    override suspend fun save(
        session: AuthenticatedSession,
        passkey: PasskeyCreation,
    ) = perform { api.clients(session).passkeys.createPasskey(passkey) }

    override suspend fun rename(
        session: AuthenticatedSession,
        id: String,
        name: String,
    ) = perform { api.clients(session).passkeys.updatePasskey(UUID.fromString(id), PasskeyUpdate(name)) }

    override suspend fun delete(
        session: AuthenticatedSession,
        id: String,
        proof: PasskeyProof,
    ) = perform { api.clients(session).passkeys.deletePasskey(UUID.fromString(id), proof) }
}

sealed interface PasskeySignIn {
    /** A passkey answered; [PasskeyStore.signIn] trades it for a session while [startedFrom] is still the current one. */
    class Answered internal constructor(
        internal val attempt: PasskeyAttempt,
        internal val responseJson: String,
        internal val startedFrom: AuthenticatedSession?,
    ) : PasskeySignIn

    data object Canceled : PasskeySignIn

    data object NoneHere : PasskeySignIn

    data class NotStarted(
        val cause: Exception,
    ) : PasskeySignIn

    /** The device's prompt failed; [cause] names why for the report. */
    data class Failed(
        val cause: String,
    ) : PasskeySignIn
}

@Serializable
sealed interface PasskeyChange {
    @Serializable
    data object Add : PasskeyChange

    @Serializable
    data class Delete(
        val id: String,
    ) : PasskeyChange
}

sealed interface PasskeyStep {
    class Proved internal constructor(
        internal val change: PasskeyChange,
        internal val attempt: PasskeyAttempt?,
    ) : PasskeyStep

    class ProofNeeded internal constructor(
        internal val change: PasskeyChange,
        internal val confirmation: PasskeyConfirmation,
    ) : PasskeyStep

    data class Stopped(
        val result: PasskeyResult,
    ) : PasskeyStep
}

sealed interface PasskeyResult {
    data object Done : PasskeyResult

    data object Canceled : PasskeyResult

    /** No passkey can confirm it here, so a code we email does. */
    data object CodeNeeded : PasskeyResult

    /** None of their passkeys confirmed it, and a code still can. */
    data object CodeWorks : PasskeyResult

    /** None of their passkeys confirmed it, and nothing else can. */
    data object NotConfirmed : PasskeyResult

    data object AlreadyAdded : PasskeyResult

    data class Failed(
        val failure: AccountFailure,
    ) : PasskeyResult

    /** Another session took over meanwhile: nothing to show. */
    data object Obsolete : PasskeyResult
}

class PasskeyStore(
    private val api: PasskeyApi,
    private val device: Passkeys,
    private val sessions: SessionStore,
    private val cache: AppCache,
) {
    val passkeys = cache.resource(Audience.SignedIn) { session -> session?.let { api.list(it) } }

    val isSupported get() = device.isSupported

    suspend fun askToSignIn(
        host: suspend () -> Activity,
        onlyHere: Boolean = false,
    ): PasskeySignIn {
        val startedFrom = sessions.current
        val attempt =
            try {
                api.startSignIn()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                return PasskeySignIn.NotStarted(e)
            }
        return when (val answer = device.sign(host, attempt.requestJson, onlyHere)) {
            is PasskeyAnswer.Signed -> PasskeySignIn.Answered(attempt, answer.responseJson, startedFrom)
            PasskeyAnswer.Canceled -> PasskeySignIn.Canceled
            PasskeyAnswer.NoneHere, PasskeyAnswer.AlreadyMade -> PasskeySignIn.NoneHere
            is PasskeyAnswer.Failed -> PasskeySignIn.Failed(answer.cause)
        }
    }

    suspend fun signIn(passkey: PasskeySignIn.Answered): SignInResult {
        if (sessions.current != passkey.startedFrom) return SignInResult.Obsolete
        val result =
            sessions.signIn(method = LoginMethod.Passkey) { current ->
                api.signIn(passkey.attempt.attemptToken, passkey.responseJson, current)
            }
        if (result is SignInResult.Failed && result.code == PASSKEY_NOT_FOUND) {
            sessions.forgetPasskeyLogin()
            passkey.deletedPasskey()?.let { device.forget(it) }
        }
        return result
    }

    /** Whether [session], which just signed up, can make a passkey here with nothing more to prove. */
    suspend fun mayOffer(session: AuthenticatedSession): Boolean =
        try {
            device.canCreate && api.startAdding(session, PasskeyProof()).attempt != null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            false
        }

    /** Asks the API for [change], with the [emailCode] that proves it's them when they have one. [carryOn] does the rest. */
    suspend fun start(
        change: PasskeyChange,
        session: AuthenticatedSession,
        emailCode: String? = null,
    ): PasskeyStep = ask(change, session, PasskeyProof(emailCode = emailCode))

    /** Takes a started change to its end: one of their passkeys proves it's them if nothing has, then it's made. */
    suspend fun carryOn(
        step: PasskeyStep,
        session: AuthenticatedSession,
        host: suspend () -> Activity,
    ): PasskeyResult {
        val proved =
            when (step) {
                is PasskeyStep.ProofNeeded -> prove(step, session, host)
                is PasskeyStep.Proved, is PasskeyStep.Stopped -> step
            }
        return when (proved) {
            is PasskeyStep.Stopped -> proved.result
            is PasskeyStep.Proved -> proved.attempt?.let { create(it, session, host) } ?: PasskeyResult.Done
            is PasskeyStep.ProofNeeded -> proved.confirmation.unconfirmed()
        }
    }

    /** Null once renamed, or when another session took over meanwhile. */
    suspend fun rename(
        session: AuthenticatedSession,
        id: String,
        name: String,
    ): AccountFailure? {
        if (sessions.current != session) return null
        val result =
            cache.save {
                cache.mutate { api.rename(it, id, name) }.also { result ->
                    if (result is MutationResult.Done) {
                        changeList { all -> all.map { if (it.id == id) result.value else it } }
                    }
                }
            }
        return (result as? MutationResult.Failed)?.let {
            passkeys.invalidate()
            it.failure()
        }
    }

    private suspend fun prove(
        needed: PasskeyStep.ProofNeeded,
        session: AuthenticatedSession,
        host: suspend () -> Activity,
    ): PasskeyStep {
        val requestJson = needed.confirmation.requestJson
        if (requestJson == null || (!device.isSupported && needed.confirmation.emailCodeWorks)) {
            return PasskeyStep.Stopped(PasskeyResult.CodeNeeded)
        }
        val answer = device.sign(host, requestJson) as? PasskeyAnswer.Signed ?: return needed
        return ask(needed.change, session, PasskeyProof(passkeyResponseJson = answer.responseJson))
    }

    private suspend fun ask(
        change: PasskeyChange,
        session: AuthenticatedSession,
        proof: PasskeyProof,
    ): PasskeyStep {
        if (sessions.current != session) return PasskeyStep.Stopped(PasskeyResult.Obsolete)
        val answer =
            when (change) {
                PasskeyChange.Add -> cache.request(explained = ::isExplained) { api.startAdding(it, proof) }
                is PasskeyChange.Delete -> delete(change.id, proof)
            }
        return when (answer) {
            is MutationResult.Done -> {
                val (attempt, confirmation) = answer.value
                if (confirmation == null) PasskeyStep.Proved(change, attempt) else PasskeyStep.ProofNeeded(change, confirmation)
            }

            is MutationResult.Failed -> {
                PasskeyStep.Stopped(answer.result())
            }

            MutationResult.Obsolete -> {
                PasskeyStep.Stopped(PasskeyResult.Obsolete)
            }
        }
    }

    /** One that's already gone counts as deleted. */
    private suspend fun delete(
        id: String,
        proof: PasskeyProof,
    ): MutationResult<PasskeyAttemptResponse> =
        cache.save {
            val answer = cache.mutate(explained = ::isExplained) { api.delete(it, id, proof) }
            val isGone = answer is MutationResult.Failed && answer.error == ApiError.NotFound
            if (isGone || (answer is MutationResult.Done && answer.value.confirmation == null)) {
                changeList { all -> all.filterNot { it.id == id } }
            }
            when (answer) {
                is MutationResult.Done -> {
                    answer.value.deletedPasskey?.let { device.forget(it) }
                    MutationResult.Done(PasskeyAttemptResponse(attempt = null, confirmation = answer.value.confirmation))
                }

                is MutationResult.Failed -> {
                    if (isGone) MutationResult.Done(PasskeyAttemptResponse(attempt = null, confirmation = null)) else answer
                }

                MutationResult.Obsolete -> {
                    MutationResult.Obsolete
                }
            }
        }

    private suspend fun create(
        attempt: PasskeyAttempt,
        session: AuthenticatedSession,
        host: suspend () -> Activity,
    ): PasskeyResult {
        val made =
            when (val answer = device.create(host, attempt.requestJson)) {
                is PasskeyAnswer.Signed -> answer.responseJson
                PasskeyAnswer.Canceled -> return PasskeyResult.Canceled
                PasskeyAnswer.AlreadyMade -> return PasskeyResult.AlreadyAdded
                PasskeyAnswer.NoneHere, is PasskeyAnswer.Failed -> return PasskeyResult.Failed(AccountFailure.PasskeyChange)
            }
        if (sessions.current != session) return PasskeyResult.Obsolete
        val saved =
            cache.save {
                cache.mutate(explained = ::isExplained) { api.save(it, PasskeyCreation(attempt.attemptToken, made, DEVICE_NAME)) }.also {
                    if (it is MutationResult.Done) changeList { all -> all + it.value }
                }
            }
        return when (saved) {
            is MutationResult.Done -> PasskeyResult.Done
            is MutationResult.Failed -> saved.result()
            MutationResult.Obsolete -> PasskeyResult.Obsolete
        }
    }

    /** A read of the list on its way may predate the write, so another takes its place. */
    private fun changeList(change: (List<Passkey>) -> List<Passkey>) {
        passkeys.invalidate()
        passkeys.update(change)
    }

    private fun PasskeySignIn.Answered.deletedPasskey(): DeletedPasskey? {
        val credentialId = Json.parseToJsonElement(responseJson).jsonObject["id"] ?: return null
        val rpId = Json.parseToJsonElement(attempt.requestJson).jsonObject["rpId"] ?: return null
        return DeletedPasskey(credentialId = credentialId.jsonPrimitive.content, rpId = rpId.jsonPrimitive.content)
    }

    private fun isExplained(failed: MutationResult.Failed) =
        failed.code == PASSKEY_CONFIRMATION_REQUIRED || emailCodeFailure(failed.code) != null

    private fun PasskeyConfirmation.unconfirmed() = if (emailCodeWorks) PasskeyResult.CodeWorks else PasskeyResult.NotConfirmed

    private fun MutationResult.Failed.result(): PasskeyResult =
        if (code == PASSKEY_CONFIRMATION_REQUIRED) PasskeyResult.NotConfirmed else PasskeyResult.Failed(failure())

    private fun MutationResult.Failed.failure(): AccountFailure =
        emailCodeFailure(code) ?: if (error == ApiError.Network) AccountFailure.Network else AccountFailure.PasskeyChange

    private companion object {
        /** What main calls a passkey made on this kind of device (`getDeviceName`), the same in every language. */
        const val DEVICE_NAME = "Android"
        const val PASSKEY_NOT_FOUND = "PASSKEY_NOT_FOUND"
        const val PASSKEY_CONFIRMATION_REQUIRED = "PASSKEY_CONFIRMATION_REQUIRED"
    }
}
