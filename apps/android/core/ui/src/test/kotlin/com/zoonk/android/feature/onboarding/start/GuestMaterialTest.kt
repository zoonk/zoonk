package com.zoonk.android.feature.onboarding.start

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GUEST_MAX_UPLOAD_BYTES
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A guest's material past their bounds stays in the box as a chip that says why, is never sent, and is kept. */
@OptIn(ExperimentalCoroutinesApi::class)
class GuestMaterialTest {
    private val session = FakeSession(AuthenticatedSession("guest", "token-g", "local-g"))

    private fun TestScope.composer(
        api: FakeOnboardingApi,
        restored: List<KeptChip> = emptyList(),
        onSaved: (List<KeptChip>) -> Unit = {},
    ): MaterialComposer {
        // Not the background scope: the adds it launches are work the scheduler waits for.
        val scope = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
        return MaterialComposer(
            OnboardingStore(api, AppCache(session, scope), session) { SignInResult.SignedIn },
            scope,
            Visit(),
            restored = restored,
            onSaved = onSaved,
        )
    }

    private fun refusing(bound: String) =
        FakeOnboardingApi().apply {
            attachFailure = ApiException(ApiError.Unavailable, "SIGN_UP_REQUIRED", 403, buildJsonObject { put("bound", bound) })
        }

    @Test
    fun aFilePastTheirBoundsStaysAsAChipThatIsNeverSent() =
        runTest {
            var kept = emptyList<KeptChip>()
            val box = composer(refusing("pages"), onSaved = { kept = it })

            box.addFile(PickedFile("Lecture.pdf", "application/pdf", 3) { "abc".byteInputStream() }, "en", guest = true)
            advanceUntilIdle()

            assertEquals(0, box.landedUploads)
            assertEquals("pages", box.chips.single().overBound)
            assertTrue(box.sourceIds.isEmpty())
            assertFalse(box.hasSendable)
            assertNull(box.failure)
            assertEquals(1, box.overBound)
            assertEquals("pages", kept.single().overBound)

            val restored = composer(FakeOnboardingApi(), restored = kept)
            assertEquals("Lecture.pdf", restored.chips.single().title)
            assertEquals("pages", restored.chips.single().overBound)
            assertFalse(restored.isAdding)
        }

    @Test
    fun anAccountCanAddAFileAfterOversizedAndUnsupportedFilesWithoutSigningThose() =
        runTest {
            val api = FakeOnboardingApi()
            val box = composer(api)

            box.addFile(PickedFile("Book.pdf", "application/pdf", 21L * 1024 * 1024) { error("too large") }, "en")
            box.addFile(PickedFile("Movie.mp4", "video/mp4", 3) { error("unsupported") }, "en")
            advanceUntilIdle()
            assertTrue(api.uploadedPathnames.isEmpty())
            assertEquals(0, box.landedUploads)

            box.addFile(PickedFile("Notes.pdf", "application/pdf", 3) { "abc".byteInputStream() }, "en")
            advanceUntilIdle()
            assertEquals(1, api.uploadedPathnames.size)
            assertEquals(1, box.landedUploads)
        }

    @Test
    fun aFileOverTheirSizeIsCaughtBeforeItUploads() =
        runTest {
            val api = FakeOnboardingApi()
            val box = composer(api)

            box.addFile(
                PickedFile("Scan.pdf", "application/pdf", GUEST_MAX_UPLOAD_BYTES + 1) { "abc".byteInputStream() },
                "en",
                guest = true,
            )
            advanceUntilIdle()

            assertEquals("size", box.chips.single().overBound)
            assertTrue(api.uploadedPathnames.isEmpty())
        }

    @Test
    fun heldTextPastTheirBoundsLeavesTheRestToBeSent() =
        runTest {
            val box = composer(refusing("characters"))

            box.paste(PastedMaterial.Text("Chapter 1\n" + "w".repeat(3000)), hasAccount = true, canUpload = true, language = "en")
            val registered = box.registerHeld("en")

            assertTrue(registered)
            assertEquals("characters", box.chips.single().overBound)
            assertTrue(box.sourceIds.isEmpty())
        }
}
