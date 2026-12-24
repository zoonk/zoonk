package com.zoonk.android.data

import android.content.Context
import android.util.AtomicFile
import com.google.crypto.tink.Aead
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.security.GeneralSecurityException

/**
 * Many things by name that only this app on this device can read, each in a file of its own, so writing one never writes the rest.
 * A file whose key was lost is deleted: nobody can read it again. No backup copies any of them.
 *
 * Everything throws [IOException], also where the device's Keystore fails outright.
 */
class SealedFolder internal constructor(
    private val folder: File,
    private val purpose: String,
    openKey: () -> Aead,
) {
    constructor(context: Context, name: String, seal: SealedFile.Seal) :
        this(File(context.noBackupFilesDir, name), seal.associatedData, { seal.open(context) })

    private val aead by lazy(openKey)
    private val turn = Mutex()

    suspend fun readAll(prefix: String = ""): Map<String, ByteArray> =
        onDisk {
            // A write cut short leaves its half beside the last whole one, under one of AtomicFile's own endings.
            val names = folder.list().orEmpty().map { it.removeSuffix(".new").removeSuffix(".bak") }
            names
                .distinct()
                .filter { it.startsWith(prefix) }
                .mapNotNull { name -> open(name)?.let { name to it } }
                .toMap()
        }

    /** The whole of [content] or, when the phone dies midway, what was there before. */
    suspend fun write(
        name: String,
        content: ByteArray,
    ) = onDisk {
        require(NAME.matches(name)) { "$name can't be a file's name" }
        val sealed = aead.encrypt(content, seal(name))
        folder.mkdirs()
        val file = file(name)
        val output = file.startWrite()
        try {
            output.write(sealed)
            file.finishWrite(output)
        } catch (e: IOException) {
            file.failWrite(output)
            throw e
        }
    }

    suspend fun delete(name: String) = onDisk { file(name).delete() }

    private fun open(name: String): ByteArray? {
        val sealed =
            try {
                file(name).readFully()
            } catch (_: FileNotFoundException) {
                return null
            }
        val key = aead
        return try {
            key.decrypt(sealed, seal(name))
        } catch (_: GeneralSecurityException) {
            file(name).delete()
            null
        }
    }

    private fun file(name: String) = AtomicFile(File(folder, name))

    /** One file can't be passed off as another. */
    private fun seal(name: String) = "$purpose/$name".encodeToByteArray()

    private suspend fun <R> onDisk(block: () -> R): R = withContext(Dispatchers.IO) { turn.withLock { keystoreFailuresAsIO(block) } }

    private companion object {
        val NAME = Regex("[A-Za-z0-9:_-]+")
    }
}
