package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.WhoAmIOutput
import kotlinx.coroutines.CompletableDeferred
import java.io.IOException

/** Who the school says somebody is, as its API answers. */
fun who(
    kind: String,
    name: String,
    vararg schools: String,
): WhoAmIOutput =
    ApiJson.decodeFromString(
        """{"age":null,"accountId":${if (kind == "adult") "\"$name's account\"" else null},"email":null,"kind":"$kind","name":"$name","schools":[${schools.joinToString {
            """{"areas":{"classes":"see"},"color":null,"crestUrl":null,"hasLessons":true,"id":"$it","isFamily":${kind == "family"},"keepsRecords":true,
               "kind":"school","name":"School $it","personId":"$name at $it","place":"US-OR","roles":[],"timeZone":"UTC"}"""
        }}]}""",
    )

/** The school's side: whose each token is, and which it ended. */
class FakeSessionApi(
    private val people: MutableMap<String, WhoAmIOutput>,
) : SchoolSessionApi {
    val left = mutableListOf<String>()
    var isOffline = false
    var gate: CompletableDeferred<Unit>? = null

    fun end(token: String) {
        people -= token
    }

    override suspend fun whoAmI(session: AuthenticatedSession): WhoAmIOutput {
        gate?.await()
        if (isOffline) throw ApiException(ApiError.Network)
        return people[session.bearerToken] ?: throw ApiException(ApiError.Unauthorized, status = 401)
    }

    override suspend fun leave(session: AuthenticatedSession) {
        if (isOffline) throw ApiException(ApiError.Network)
        left += session.bearerToken
    }

    override suspend fun leaveEverywhere(session: AuthenticatedSession) {
        leave(session)
        people.remove(session.bearerToken)
    }
}

class MemoryPeople(
    var kept: PeopleHere = PeopleHere(),
) : PeopleHereFile {
    var isFull = false
    var isUnreadable = false

    override suspend fun read() = if (isUnreadable) throw IOException("The key didn't answer") else kept

    override suspend fun write(here: PeopleHere) {
        if (isFull) throw IOException("No room left")
        kept = here
    }

    override suspend fun delete() {
        kept = PeopleHere()
    }
}
