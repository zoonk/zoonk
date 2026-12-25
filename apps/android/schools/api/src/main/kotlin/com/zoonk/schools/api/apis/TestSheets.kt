package com.zoonk.schools.api.apis

import com.zoonk.schools.api.models.SendTestSheet200Response
import com.zoonk.schools.api.models.SendTestSheetInput
import okhttp3.MultipartBody
import retrofit2.Response
import retrofit2.http.Header
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import java.util.UUID

/** The generator reads a list of files in a form as one, and a sheet has as many as there are boxes somebody wrote in. */
interface TestSheets {
    @Multipart
    @POST("schools/sendTestSheet")
    suspend fun sendTestSheet(
        @Header("Idempotency-Key") idempotencyKey: UUID,
        @Part files: List<@JvmSuppressWildcards MultipartBody.Part>,
        @Part("input") input: SendTestSheetInput,
    ): Response<SendTestSheet200Response>
}
