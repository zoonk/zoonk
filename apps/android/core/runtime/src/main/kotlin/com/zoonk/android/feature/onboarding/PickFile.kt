package com.zoonk.android.feature.onboarding

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.zoonk.android.app.sharedFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit
import java.util.UUID

/** Where the photos this app's camera button takes wait until they're sent. */
fun cameraFolder(context: Context) = File(context.cacheDir, "camera")

/** A photo's own file in the cache, named as a camera names one, which the app's file provider lends the camera. */
fun cameraFile(context: Context): Uri {
    // A file name, never shown as a date: the ISO time's digits, as "20261209_193015".
    val digits =
        LocalDateTime
            .now()
            .truncatedTo(ChronoUnit.SECONDS)
            .toString()
            .filter(Char::isDigit)
    val taken = "${digits.take(8)}_${digits.drop(8).padEnd(6, '0')}"
    val file = File(cameraFolder(context), "${UUID.randomUUID()}/IMG_$taken.jpg").apply { parentFile?.mkdirs() }
    return sharedFile(context, file)
}

/** What many Android versions call a CSV file, which the API knows as `text/csv`. */
const val ANDROID_CSV_TYPE = "text/comma-separated-values"

/** What the system's picker or camera gave, by the name its app says. Off the main thread: what holds it may be a cloud drive, which answers when it can. */
suspend fun ContentResolver.picked(uri: Uri): PickedFile =
    withContext(Dispatchers.IO) {
        var name = uri.lastPathSegment ?: "file"
        var size: Long? = null
        query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                cursor.getString(0)?.let { name = it }
                if (!cursor.isNull(1)) size = cursor.getLong(1)
            }
        }
        val mimeType = getType(uri).let { if (it == ANDROID_CSV_TYPE) "text/csv" else it }
        PickedFile(name = name, mimeType = mimeType, size = size, open = {
            openInputStream(uri)
                ?: throw IOException("Unreadable $uri")
        })
    }
