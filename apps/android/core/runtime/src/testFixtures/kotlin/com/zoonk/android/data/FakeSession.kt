package com.zoonk.android.data

class FakeSession(
    var session: AuthenticatedSession?,
) : SessionSource {
    val expired = mutableListOf<AuthenticatedSession>()
    override val current get() = session

    override suspend fun expire(session: AuthenticatedSession) {
        expired += session
        if (this.session == session) this.session = null
    }
}
