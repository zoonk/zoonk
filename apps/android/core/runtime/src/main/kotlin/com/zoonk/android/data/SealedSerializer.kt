package com.zoonk.android.data

import android.content.Context
import androidx.datastore.core.CorruptionException
import androidx.datastore.core.Serializer
import androidx.datastore.tink.AeadSerializer
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** What [plain] writes, sealed. A file whose key the device lost starts over empty, since nobody can read it again. */
internal class SealedSerializer<T>(
    private val context: Context,
    private val seal: SealedFile.Seal,
    private val plain: Serializer<T>,
) : Serializer<T> {
    // Keystore work is slow: made on first use, which is off the main thread.
    private val sealed by lazy { AeadSerializer(seal.open(context), plain, seal.associatedData.encodeToByteArray()) }

    override val defaultValue: T get() = plain.defaultValue

    override suspend fun readFrom(input: InputStream): T =
        try {
            keystoreFailuresAsIO { sealed.readFrom(input) }
        } catch (e: IOException) {
            throw CorruptionException("Unreadable", e)
        }

    override suspend fun writeTo(
        t: T,
        output: OutputStream,
    ) = keystoreFailuresAsIO { sealed.writeTo(t, output) }
}
