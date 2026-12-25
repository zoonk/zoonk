package com.zoonk.schools.data

import com.zoonk.android.data.SealedFolder
import com.zoonk.api.ApiJson
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import java.io.IOException
import kotlin.time.Duration.Companion.days

/** Where [KeptThings] are, each in a file of its own. Everything throws [IOException]. */
interface KeptFiles {
    suspend fun readAll(prefix: String): Map<String, ByteArray>

    suspend fun write(
        name: String,
        content: ByteArray,
    )

    suspend fun delete(name: String)
}

class SealedKeptFiles(
    private val folder: SealedFolder,
) : KeptFiles {
    override suspend fun readAll(prefix: String) = folder.readAll(prefix)

    override suspend fun write(
        name: String,
        content: ByteArray,
    ) = folder.write(name, content)

    override suspend fun delete(name: String) = folder.delete(name)
}

/** [accountId] is whose it is, as in [com.zoonk.android.data.AuthenticatedSession]. */
@Serializable
data class Kept<T>(
    val accountId: String,
    val untilMillis: Long,
    val value: T,
)

/**
 * What a phone holds for a room with no signal, sealed and two days at most, each for the one person who left it. First names,
 * marks, choices, a student's own day and what they wrote on a test: no health, no notes, no family's words.
 */
class KeptThings(
    private val files: KeptFiles,
    private val now: () -> Long = System::currentTimeMillis,
) {
    suspend fun <T> keep(
        name: String,
        accountId: String,
        content: KSerializer<T>,
        value: T,
    ) {
        val kept = Kept(accountId, now() + KEPT_FOR, value)
        files.write(name, ApiJson.encodeToString(Kept.serializer(content), kept).encodeToByteArray())
    }

    /** What's inside its two days, whoever left it. What isn't, or what an older build wrote another way, is deleted. */
    suspend fun <T> read(
        prefix: String,
        content: KSerializer<T>,
    ): List<Kept<T>> =
        files.readAll(prefix).mapNotNull { (name, bytes) ->
            decode(bytes, content)?.takeIf { it.untilMillis > now() }.also { if (it == null) files.delete(name) }
        }

    suspend fun forget(name: String) = files.delete(name)

    /** They logged out, so what they had here to read is gone. What they did and the school doesn't have yet stays for them. */
    suspend fun forgetCopiesOf(accountId: String) =
        files.readAll("").filterKeys { !it.startsWith(UNSENT) }.forEach { (name, bytes) ->
            if (decode(bytes, JsonElement.serializer())?.accountId in listOf(accountId, null)) files.delete(name)
        }

    private fun <T> decode(
        bytes: ByteArray,
        content: KSerializer<T>,
    ): Kept<T>? =
        try {
            ApiJson.decodeFromString(Kept.serializer(content), bytes.decodeToString())
        } catch (_: SerializationException) {
            null
        }

    companion object {
        /** What the name of each unsent change starts with. */
        const val UNSENT = "waiting:"

        private val KEPT_FOR = 2.days.inWholeMilliseconds
    }
}
