package com.zoonk.android.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeysetHandle
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.aead.PredefinedAeadParameters
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SealedFolderTest {
    @get:Rule val disk = TemporaryFolder()

    private fun key(): Aead {
        AeadConfig.register()
        return KeysetHandle
            .generateNew(PredefinedAeadParameters.AES256_GCM, RegistryConfiguration.get())
            .getPrimitive(RegistryConfiguration.get(), Aead::class.java)
    }

    private suspend fun SealedFolder.texts() = readAll().mapValues { it.value.decodeToString() }

    @Test
    fun aFileNobodyCanOpenGoesAndTheOthersStay() =
        runTest {
            val key = key()
            val folder = SealedFolder(disk.root, "test") { key }
            folder.write("a:1", "Ana".encodeToByteArray())
            folder.write("a:2", "Bo".encodeToByteArray())
            assertFalse("Ana" in disk.root.resolve("a:1").readText())

            // One file copied over another isn't it, and neither is one sealed with a key this phone lost.
            disk.root.resolve("a:1").copyTo(disk.root.resolve("a:2"), overwrite = true)
            SealedFolder(disk.root, "test", ::key).write("a:3", "Cy".encodeToByteArray())

            assertEquals(mapOf("a:1" to "Ana"), SealedFolder(disk.root, "test") { key }.texts())
            assertEquals(listOf("a:1"), disk.root.list()?.toList())
        }
}
