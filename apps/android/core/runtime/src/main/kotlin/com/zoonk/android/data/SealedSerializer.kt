package com.zoonk.android.data

import android.content.Context
import androidx.datastore.core.Serializer
import androidx.datastore.tink.AeadSerializer
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.security.GeneralSecurityException
import java.security.ProviderException

/** What [plain] writes, sealed with a key the device's Keystore holds. Throws [IOException] also where the Keystore fails outright. */
internal class SealedSerializer<T>(
    private val context: Context,
    private val seal: SealedFile.Seal,
    private val plain: Serializer<T>,
) : Serializer<T> {
    // Keystore work is slow: made on first use, off the main thread.
    private val sealed by lazy { AeadSerializer(aead(), plain, seal.associatedData.encodeToByteArray()) }

    override val defaultValue: T get() = plain.defaultValue

    override suspend fun readFrom(input: InputStream): T = keystoreFailuresAsIO { sealed.readFrom(input) }

    override suspend fun writeTo(
        t: T,
        output: OutputStream,
    ) = keystoreFailuresAsIO { sealed.writeTo(t, output) }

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
}
