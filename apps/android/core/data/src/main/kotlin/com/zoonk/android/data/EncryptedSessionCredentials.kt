package com.zoonk.android.data

import android.content.Context
import kotlinx.serialization.Serializable

@Serializable
data class SessionFile(
    val session: StoredSession? = null,
    val pendingApple: PendingAppleSignIn? = null,
    val restoreChecked: Boolean = false,
    val lastLogin: LoginMethod? = null,
)

/** Losing the file's key signs the learner out. */
class EncryptedSessionCredentials(
    context: Context,
) : SessionCredentials {
    private val file =
        SealedFile(
            context,
            name = "session.pb",
            seal =
                SealedFile.Seal(
                    masterKey = "android-keystore://zoonk_session_key",
                    keyset = "session_keyset",
                    preferences = "zoonk_session_keyset",
                    associatedData = "zoonk-session",
                ),
            empty = SessionFile(),
            content = SessionFile.serializer(),
        )

    override suspend fun read(): StoredSession? = file.read().session

    override suspend fun write(session: StoredSession?) = file.update { it.copy(session = session) }

    override suspend fun pendingApple(): PendingAppleSignIn? = file.read().pendingApple

    override suspend fun writePendingApple(pending: PendingAppleSignIn?) = file.update { it.copy(pendingApple = pending) }

    override suspend fun restoreChecked(): Boolean = file.read().restoreChecked

    override suspend fun markRestoreChecked() = file.update { it.copy(restoreChecked = true) }

    override suspend fun lastLogin(): LoginMethod? = file.read().lastLogin

    override suspend fun writeLastLogin(method: LoginMethod?) = file.update { it.copy(lastLogin = method) }
}
