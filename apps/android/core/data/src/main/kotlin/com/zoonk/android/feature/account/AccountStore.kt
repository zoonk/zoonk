package com.zoonk.android.feature.account

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.LoginMethod
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.toApiError
import com.zoonk.api.ApiJson
import com.zoonk.api.models.MeUser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlin.coroutines.cancellation.CancellationException

/** Signing in, starting as a guest and setting up the profile, through [SessionStore]. */
class AccountStore(
    private val api: AccountApi,
    private val sessions: SessionStore,
    private val cache: AppCache,
) {
    /** For the first write a visitor makes (a goal, a course, a lesson): it then belongs to a guest. */
    suspend fun startAsGuest(): SignInResult = sessions.signIn(asGuest = true) { api.guest() }

    /** Null when the code went out. */
    suspend fun sendEmailCode(email: String): AccountFailure? =
        try {
            api.sendEmailCode(email)
            null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            codeNotSent(e, ShownFailure.SignInFailed)
        }

    suspend fun signInWithEmailCode(
        email: String,
        code: String,
    ): SignInResult = sessions.signIn(method = LoginMethod.Email) { current -> api.emailSession(email, code, current) }

    suspend fun signInWithGoogle(idToken: String): SignInResult =
        sessions.signIn(method = LoginMethod.Google) { current -> api.google(idToken, current) }

    suspend fun usernameSuggestion(): String? =
        try {
            sessions.current?.let { api.usernameSuggestion(it) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            null
        }

    /** Null when it couldn't be checked: saving decides. */
    suspend fun isUsernameAvailable(username: String): Boolean? =
        try {
            api.isUsernameAvailable(username)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            null
        }

    /** Null when saved, or when another session took over meanwhile. A null field leaves the saved one. */
    suspend fun saveProfile(
        name: String?,
        username: String? = null,
    ): AccountFailure? =
        cache.save {
            val result =
                cache.mutate(invalidating = setOf(DataDomain.UserSession), explained = {
                    it.code == USERNAME_TAKEN ||
                        it.status == WORDS_REFUSED
                }) { session ->
                    session to
                        api.updateProfile(session, name, username)
                }
            when (result) {
                is MutationResult.Done -> {
                    val (session, account) = result.value
                    sessions.showAccount(session, account)
                    null
                }

                is MutationResult.Failed -> {
                    when {
                        result.code == USERNAME_TAKEN -> AccountFailure.UsernameTaken
                        result.status == WORDS_REFUSED -> AccountFailure.NameRefused
                        result.error == ApiError.Network -> AccountFailure.Network
                        else -> AccountFailure.Save
                    }
                }

                MutationResult.Obsolete -> {
                    null
                }
            }
        }

    /** The learner's data as pretty JSON, nulls kept: everything Zoonk keeps about them. Null when it couldn't be read. */
    suspend fun exportData(): String? {
        val session = sessions.current ?: return null
        return try {
            val data = api.exportData(session)
            withContext(Dispatchers.Default) { ExportJson.encodeToString(JsonElement.serializer(), data) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e.toApiError() == ApiError.Unauthorized) sessions.expire(session)
            null
        }
    }

    /**
     * Deletes the account the learner sees ([session]). A session too old to delete it answers
     * [AccountDeletion.NeedsCode]: a code to the account's email then proves it's them.
     */
    suspend fun deleteAccount(
        session: AuthenticatedSession,
        email: String,
        code: String? = null,
    ): AccountDeletion {
        if (sessions.current != session) return AccountDeletion.Obsolete
        return try {
            AccountDeletion.Deleted(api.deleteAccount(session, code, email))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val error = e.toApiError()
            val errorCode = (e as? ApiException)?.code
            when {
                sessions.current != session -> {
                    AccountDeletion.Obsolete
                }

                errorCode == "FORBIDDEN" && code == null -> {
                    AccountDeletion.NeedsCode
                }

                errorCode == "ACCOUNT_DELETION_INVALID_OTP" -> {
                    AccountDeletion.Failed(AccountFailure.WrongCode)
                }

                errorCode == "ACCOUNT_DELETION_OTP_EXPIRED" -> {
                    AccountDeletion.Failed(AccountFailure.CodeExpired)
                }

                errorCode == "ACCOUNT_DELETION_OTP_LOCKED" -> {
                    AccountDeletion.Failed(AccountFailure.CodeLocked)
                }

                error == ApiError.Unauthorized && errorCode == "UNAUTHORIZED" -> {
                    sessions.expire(session)
                    AccountDeletion.Obsolete
                }

                error == ApiError.Network -> {
                    AccountDeletion.Failed(AccountFailure.Network)
                }

                else -> {
                    ShownFailures.report(ShownFailure.ChangeNotSaved, e)
                    AccountDeletion.Failed(AccountFailure.Delete)
                }
            }
        }
    }

    /** Null when the code went out. */
    suspend fun sendConfirmationCode(
        session: AuthenticatedSession,
        email: String,
    ): AccountFailure? =
        try {
            api.sendConfirmationCode(session, email)
            null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            codeNotSent(e, ShownFailure.ChangeNotSaved)
        }

    /** After deletion: the session belonged to an account that no longer exists. */
    suspend fun forgetDeletedAccount(session: AuthenticatedSession) = sessions.forgetDeletedAccount(session)
}

sealed interface AccountDeletion {
    /** [appleAuthorizationRevoked] is null without a linked Apple account. */
    data class Deleted(
        val appleAuthorizationRevoked: Boolean?,
    ) : AccountDeletion

    data object NeedsCode : AccountDeletion

    data class Failed(
        val failure: AccountFailure,
    ) : AccountDeletion

    /** Another session took over meanwhile: nothing to show. */
    data object Obsolete : AccountDeletion
}

private val ExportJson =
    Json(from = ApiJson) {
        prettyPrint = true
        explicitNulls = true
    }

/** Main's profile setup asks a new account for a name and a username before anything else. */
val MeUser.needsProfileSetup: Boolean
    get() = name.isBlank() || username == null

enum class AccountFailure {
    InvalidEmail,
    DisposableEmail,
    Network,
    RateLimited,
    WrongCode,
    CodeExpired,
    CodeLocked,
    UsernameTaken,

    /** Their page is public, and the name or the username can't be on it. */
    NameRefused,
    Save,
    SignIn,
    CodeNotSent,
    Delete,
    PasskeyDeleted,
    NoPasskeyHere,

    /** The device refused to ask for a passkey, whoever is logging in. */
    PasskeyUnavailable,
    PasskeyChange,
}

/**
 * The [generic] failure is reported as [shows], once per failed request, so call it once per answer; [cause], when the
 * caller has it, lets the report name the request and why.
 */
fun accountFailure(
    error: ApiError,
    code: String?,
    shows: ShownFailure = ShownFailure.SignInFailed,
    cause: Throwable? = null,
    generic: AccountFailure = AccountFailure.SignIn,
): AccountFailure =
    when {
        error == ApiError.Network -> {
            AccountFailure.Network
        }

        code == "VALIDATION_ERROR" -> {
            AccountFailure.InvalidEmail
        }

        code == "DISPOSABLE_EMAIL_NOT_ALLOWED" -> {
            AccountFailure.DisposableEmail
        }

        code == "RATE_LIMIT_EXCEEDED" -> {
            AccountFailure.RateLimited
        }

        code == "PASSKEY_NOT_FOUND" -> {
            AccountFailure.PasskeyDeleted
        }

        else -> {
            emailCodeFailure(code) ?: generic.also {
                if (cause !=
                    null
                ) {
                    ShownFailures.report(shows, cause)
                } else {
                    ShownFailures.report(shows, error, code = code)
                }
            }
        }
    }

/** A lost connection is a code that wasn't sent, which says more than "Check your connection". */
private fun codeNotSent(
    cause: Exception,
    shows: ShownFailure,
): AccountFailure {
    val failure =
        accountFailure(cause.toApiError(), (cause as? ApiException)?.code, shows, cause, generic = AccountFailure.CodeNotSent)
    return if (failure == AccountFailure.Network) AccountFailure.CodeNotSent else failure
}

internal fun emailCodeFailure(code: String?): AccountFailure? =
    when (code) {
        "EMAIL_SIGN_IN_CODE_INVALID" -> AccountFailure.WrongCode
        "EMAIL_SIGN_IN_CODE_EXPIRED" -> AccountFailure.CodeExpired
        "EMAIL_SIGN_IN_CODE_LOCKED" -> AccountFailure.CodeLocked
        else -> null
    }

private const val USERNAME_TAKEN = "CONFLICT"
private const val WORDS_REFUSED = 422
