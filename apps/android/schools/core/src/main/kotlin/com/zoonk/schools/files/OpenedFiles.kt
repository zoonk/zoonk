package com.zoonk.schools.files

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.webkit.MimeTypeMap
import com.zoonk.android.app.sharedFile
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.feature.audio.VoiceFiles
import com.zoonk.schools.data.SchoolSessions
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import java.io.File

/**
 * A document somebody handed in or sent, in the app this phone opens its kind with. The copy it's opened from is this session's
 * alone, and goes with it or the next time the app starts.
 */
class OpenedFiles(
    context: Context,
    http: OkHttpClient,
    isPrivate: (HttpUrl) -> Boolean,
    private val sessions: SchoolSessions,
) {
    private val folder = File(context.cacheDir, "work-files")
    private val files = VoiceFiles(folder, http, isPrivate, sessions)

    /** False when it couldn't be had, or nothing here opens it. */
    suspend fun open(
        context: Context,
        url: String,
    ): Boolean {
        val file =
            try {
                files.file(url, sessions.current)
            } catch (_: ApiException) {
                return false
            }
        val type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension) ?: "*/*"
        val open =
            Intent(
                Intent.ACTION_VIEW,
            ).setDataAndType(sharedFile(context, file), type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return try {
            context.startActivity(open)
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    fun forget(session: AuthenticatedSession) = files.forget(session)

    /** Call it off the main thread, as the app starts. */
    fun forgetAll() {
        folder.deleteRecursively()
    }
}
