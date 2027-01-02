package com.zoonk.schools.files

import android.content.ContentResolver
import android.net.Uri
import com.zoonk.android.feature.onboarding.WEB_PHOTO_TYPES
import com.zoonk.android.feature.onboarding.picked
import com.zoonk.android.feature.onboarding.shrunkPhoto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream

/** What one request to the schools' side may carry (the web's `MAX_WORK_FILE_MB`). */
const val MOST_FILE_MB = 4
private const val MOST_BYTES = MOST_FILE_MB * 1024 * 1024

/** A file as it goes out: its name, its type and what's in it. */
class FileToSend(
    val name: String,
    val type: String,
    val bytes: ByteArray,
) {
    internal fun part(): MultipartBody.Part = MultipartBody.Part.createFormData("file", name, bytes.toRequestBody(type.toMediaTypeOrNull()))
}

sealed interface ReadToSend {
    data class Ready(
        val file: FileToSend,
    ) : ReadToSend

    data object TooBig : ReadToSend

    data object Unreadable : ReadToSend
}

/**
 * What somebody picked or photographed, not read yet: a view model reads it, so turning the phone meanwhile loses nothing.
 * [isTaken] is a photo this app's camera button made, which nobody keeps.
 */
class PickedToSend(
    private val resolver: ContentResolver,
    val uri: Uri,
    val isTaken: Boolean = false,
) {
    /**
     * Reads it for [send] and lets it go, whatever became of it: a photo of a child's page never stays on a phone that goes from
     * hand to hand.
     */
    suspend fun use(send: suspend (ReadToSend) -> Unit) =
        try {
            send(read())
        } finally {
            if (isTaken) withContext(NonCancellable + Dispatchers.IO) { resolver.delete(uri, null, null) }
        }

    /** A photo comes back upright and small enough to send. */
    internal suspend fun read(): ReadToSend =
        withContext(Dispatchers.IO) {
            try {
                val picked = resolver.picked(uri)
                val type = picked.mimeType.orEmpty()
                if (!type.startsWith("image/") && (picked.size ?: 0) > MOST_BYTES) return@withContext ReadToSend.TooBig
                val sent = picked.shrunkPhoto(kinds = WEB_PHOTO_TYPES)
                val bytes = sent.open().use { it.readAtMost(MOST_BYTES) } ?: return@withContext ReadToSend.TooBig
                ReadToSend.Ready(FileToSend(sent.name, sent.mimeType ?: "application/octet-stream", bytes))
            } catch (_: IOException) {
                ReadToSend.Unreadable
            } catch (_: SecurityException) {
                // The app it came from took it back.
                ReadToSend.Unreadable
            }
        }
}

/** Null for more than [most], without holding more than that. Some apps don't say how big a file is. */
private fun InputStream.readAtMost(most: Int): ByteArray? {
    val read = ByteArrayOutputStream()
    val part = ByteArray(DEFAULT_BUFFER_SIZE)
    while (true) {
        val count = read(part)
        if (count < 0) return read.toByteArray()
        if (read.size() + count > most) return null
        read.write(part, 0, count)
    }
}
