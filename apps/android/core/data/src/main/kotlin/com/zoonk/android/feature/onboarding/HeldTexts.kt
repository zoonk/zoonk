package com.zoonk.android.feature.onboarding

import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * Pasted text a goal box holds on the device until it's registered, so a reclaimed process finds it again. Saved state
 * keeps the box's order and titles; the text itself is kept here, since a paste can be 200,000 characters, past what
 * saved state carries.
 */
interface HeldTexts {
    fun keep(
        key: String,
        text: String,
    )

    fun forget(key: String)

    /** Null when it was never kept here or is gone. */
    suspend fun read(key: String): String?

    /** Keeps nothing: the text lives as long as the box's view model. */
    object Unkept : HeldTexts {
        override fun keep(
            key: String,
            text: String,
        ) = Unit

        override fun forget(key: String) = Unit

        override suspend fun read(key: String): String? = null
    }
}

/**
 * One file per held text in [directory], which no backup copies, written in the order asked so a forget never lands
 * before its keep. A box's text goes once it's registered, removed or another learner's box starts; files a closed task
 * left behind go after [maxAge].
 */
class FileHeldTexts(
    private val directory: File,
    private val scope: CoroutineScope,
    io: CoroutineDispatcher = Dispatchers.IO,
    maxAge: Long = TimeUnit.DAYS.toMillis(7),
) : HeldTexts {
    private val writes = io.limitedParallelism(1)

    init {
        scope.launch(writes) {
            val oldest = System.currentTimeMillis() - maxAge
            directory.listFiles()?.filter { it.lastModified() < oldest }?.forEach(File::delete)
        }
    }

    override fun keep(
        key: String,
        text: String,
    ) {
        scope.launch(writes) {
            try {
                directory.mkdirs()
                file(key).writeText(text)
            } catch (e: IOException) {
                // A disk that refuses it leaves the text in the box for as long as the process lives; it never crashes the app.
            }
        }
    }

    override fun forget(key: String) {
        scope.launch(writes) { file(key).delete() }
    }

    override suspend fun read(key: String): String? =
        withContext(writes) {
            try {
                file(key).takeIf(File::exists)?.readText()
            } catch (e: IOException) {
                null
            }
        }

    // A box's keys are UUIDs it made; anything else is read as a name, never a path.
    private fun file(key: String) = File(directory, key.replace(Regex("[^0-9A-Za-z-]"), "_"))
}
