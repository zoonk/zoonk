package com.zoonk.android.data

import kotlinx.serialization.Serializable

/** How the API takes a session's token: an account's as its bearer, a student's or a family's in a header of the school's. */
@Serializable
enum class SessionKind { Account, School }

/** [localId] is random and not secret, for keys that must tell sessions apart without the token. */
@Serializable
data class AuthenticatedSession(
    val accountId: String,
    val bearerToken: String,
    val localId: String,
    val kind: SessionKind = SessionKind.Account,
) {
    /** The header that signs a request, by name and value. */
    val header: Pair<String, String>
        get() =
            when (kind) {
                SessionKind.Account -> "Authorization" to "Bearer $bearerToken"
                SessionKind.School -> "x-zoonk-school-session" to bearerToken
            }

    override fun toString() = "AuthenticatedSession(accountId=$accountId, localId=$localId)"
}

interface SessionSource {
    val current: AuthenticatedSession?

    /** Signs [session] out only if it's still the current one. */
    suspend fun expire(session: AuthenticatedSession)
}
