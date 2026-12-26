package com.zoonk.schools.data

/** The disk of one phone, which outlives the app. */
class MemoryFiles : KeptFiles {
    val files = mutableMapOf<String, ByteArray>()

    override suspend fun readAll(prefix: String) = files.filterKeys { it.startsWith(prefix) }

    override suspend fun write(
        name: String,
        content: ByteArray,
    ) {
        files[name] = content
    }

    override suspend fun delete(name: String) {
        files -= name
    }
}
