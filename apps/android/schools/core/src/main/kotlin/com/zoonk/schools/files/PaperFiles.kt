package com.zoonk.schools.files

import android.content.Context
import android.net.Uri
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException

/**
 * The one paper somebody has open, as a file a printer or the app they share it with can read. A child's marks don't stay on a
 * phone: it goes as another opens, as its person leaves and as the app starts.
 */
class PaperFiles(
    private val context: Context,
) {
    private val folder = File(context.cacheDir, "papers")

    /** Throws [IOException]. */
    suspend fun keep(
        name: String,
        bytes: ByteArray,
    ): File =
        withContext(Dispatchers.IO) {
            forget()
            if (!folder.mkdirs()) throw IOException("No folder for a paper")
            File(folder, "${name.replace(NOT_IN_A_NAME, " ").trim()}.pdf").apply { writeBytes(bytes) }
        }

    fun lend(file: File): Uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)

    fun forget() {
        folder.deleteRecursively()
    }

    private companion object {
        val NOT_IN_A_NAME = Regex("[\\\\/:*?\"<>|\\p{Cntrl}]+")
    }
}
