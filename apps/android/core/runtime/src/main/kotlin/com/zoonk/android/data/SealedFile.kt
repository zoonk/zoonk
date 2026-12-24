package com.zoonk.android.data

import android.content.Context
import androidx.datastore.core.CorruptionException
import androidx.datastore.core.DataStoreFactory
import androidx.datastore.core.Serializer
import androidx.datastore.core.handlers.ReplaceFileCorruptionHandler
import androidx.datastore.dataStoreFile
import androidx.datastore.tink.AeadSerializer
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.security.GeneralSecurityException
import java.security.ProviderException

/**
 * A file only this app on this device can read: [seal] names its key, which the device's Keystore holds. One that can't be
 * decrypted (the key was lost) starts over as [empty].
 */
class SealedFile<T>(
    private val context: Context,
    private val name: String,
    private val seal: Seal,
    private val empty: T,
    private val content: KSerializer<T>,
    private val json: Json = Json { ignoreUnknownKeys = true },
) {
    /** [associatedData] ties the file to what it's for, so another file sealed with the same key can't stand in for it. */
    class Seal(
        val masterKey: String,
        val keyset: String,
        val preferences: String,
        val associatedData: String,
    )

    // Keystore work is slow: made on first use, off the main thread.
    private val store by lazy {
        DataStoreFactory.create(
            serializer = AeadSerializer(aead(), JsonContent(), seal.associatedData.encodeToByteArray()),
            corruptionHandler = ReplaceFileCorruptionHandler { empty },
            scope = CoroutineScope(SupervisorJob() + Dispatchers.IO),
            produceFile = { context.dataStoreFile(name) },
        )
    }

    /** Throws [IOException], also where the device's Keystore fails outright. */
    suspend fun read(): T = withContext(Dispatchers.IO) { keystoreFailuresAsIO { store.data.first() } }

    /** Throws [IOException], as [read]. */
    suspend fun update(change: (T) -> T) {
        withContext(Dispatchers.IO) { keystoreFailuresAsIO { store.updateData { change(it) } } }
    }

    private inline fun <R> keystoreFailuresAsIO(block: () -> R): R =
        try {
            block()
        } catch (e: GeneralSecurityException) {
            throw IOException(e)
        } catch (e: ProviderException) {
            throw IOException(e)
        }

    private fun aead(): Aead {
        AeadConfig.register()
        val keyset =
            try {
                keysetManager()
            } catch (e: GeneralSecurityException) {
                startOver()
            } catch (e: IOException) {
                startOver()
            }
        return keyset.keysetHandle.getPrimitive(RegistryConfiguration.get(), Aead::class.java)
    }

    private fun startOver(): AndroidKeysetManager {
        context.deleteSharedPreferences(seal.preferences)
        return keysetManager()
    }

    private fun keysetManager() =
        AndroidKeysetManager
            .Builder()
            .withSharedPref(context, seal.keyset, seal.preferences)
            .withKeyTemplate(KeyTemplates.get("AES256_GCM"))
            .withMasterKeyUri(seal.masterKey)
            .build()

    private inner class JsonContent : Serializer<T> {
        override val defaultValue = empty

        override suspend fun readFrom(input: InputStream): T =
            try {
                json.decodeFromString(content, input.readBytes().decodeToString())
            } catch (e: SerializationException) {
                throw CorruptionException("Unreadable $name", e)
            }

        override suspend fun writeTo(
            t: T,
            output: OutputStream,
        ) {
            output.write(json.encodeToString(content, t).encodeToByteArray())
        }
    }
}
