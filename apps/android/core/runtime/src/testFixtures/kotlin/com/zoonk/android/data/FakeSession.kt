package com.zoonk.android.data

class FakeSession(
    var session: AuthenticatedSession?,
) : SessionSource {
    val expired = mutableListOf<AuthenticatedSession>()
    var photo: String? = null
        private set
    override val current get() = session

    override suspend fun expire(session: AuthenticatedSession) {
        expired += session
        if (this.session == session) this.session = null
    }

    override fun showPhoto(
        session: AuthenticatedSession,
        photo: String?,
    ) {
        if (this.session == session) this.photo = photo
    }
}
