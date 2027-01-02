package com.zoonk.android.data

import android.content.Context
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.ProviderException

/** Opens the key a [SealedFile.Seal] names, or a new one where the old can't be read. Slow: off the main thread. */
internal fun SealedFile.Seal.open(context: Context): Aead {
    AeadConfig.register()

    fun keysetManager() =
        AndroidKeysetManager
            .Builder()
            .withSharedPref(context, keyset, preferences)
            .withKeyTemplate(KeyTemplates.get("AES256_GCM"))
            .withMasterKeyUri(masterKey)
            .build()

    fun startOver(): AndroidKeysetManager {
        context.deleteSharedPreferences(preferences)
        return keysetManager()
    }

    val manager =
        try {
            keysetManager()
        } catch (e: GeneralSecurityException) {
            startOver()
        } catch (e: IOException) {
            startOver()
        }
    return manager.keysetHandle.getPrimitive(RegistryConfiguration.get(), Aead::class.java)
}

/** A Keystore that fails outright is a disk that does, to whoever reads or writes. */
internal inline fun <R> keystoreFailuresAsIO(block: () -> R): R =
    try {
        block()
    } catch (e: GeneralSecurityException) {
        throw IOException(e)
    } catch (e: ProviderException) {
        throw IOException(e)
    }
