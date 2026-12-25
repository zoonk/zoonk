package com.zoonk.schools.files

import android.content.Context
import androidx.core.net.toUri
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import java.io.ByteArrayInputStream
import java.io.InputStream

/** What can't be sent says why, instead of closing the app on a student's work. */
@RunWith(AndroidJUnit4::class)
class PickedToSendTest {
    private val resolver = ApplicationProvider.getApplicationContext<Context>().contentResolver

    @Test
    fun aFileTooBigToSendIsSaidSoEvenWhenItsAppDoesNotSayItsSize() =
        runTest {
            val book = "content://files/book".toUri()
            shadowOf(resolver).registerInputStreamSupplier(book) {
                object : InputStream() {
                    override fun read() = 1
                }
            }

            assertEquals(ReadToSend.TooBig, PickedToSend(resolver, book).read())
        }

    @Test
    fun aFileItsAppTookBackIsUnreadable() =
        runTest {
            val gone = "content://files/gone".toUri()
            shadowOf(resolver).registerInputStreamSupplier(gone) { throw SecurityException() }

            assertEquals(ReadToSend.Unreadable, PickedToSend(resolver, gone).read())
        }

    @Test
    fun aPhotoTakenHereGoesEvenWhenItsPageClosesOnTheWay() =
        runTest {
            val page = "content://camera/page".toUri()
            shadowOf(resolver).registerInputStreamSupplier(page) { ByteArrayInputStream(byteArrayOf(1)) }
            val isOnItsWay = CompletableDeferred<Unit>()
            val sending =
                launch {
                    PickedToSend(resolver, page, isTaken = true).use {
                        isOnItsWay.complete(Unit)
                        awaitCancellation()
                    }
                }
            isOnItsWay.await()
            sending.cancelAndJoin()

            // It misses only what a provider's own client deletes, and nothing here opens one.
            @Suppress("DEPRECATION")
            assertEquals(listOf(page), shadowOf(resolver).deleteStatements.map { it.uri })
        }
}
