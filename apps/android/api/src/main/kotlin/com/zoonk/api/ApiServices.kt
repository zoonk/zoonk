package com.zoonk.api

import com.zoonk.api.apis.AccountApi
import com.zoonk.api.apis.BrandsApi
import com.zoonk.api.apis.CertificatesApi
import com.zoonk.api.apis.ChaptersApi
import com.zoonk.api.apis.CodeApi
import com.zoonk.api.apis.ContentGenerationApi
import com.zoonk.api.apis.CoursesApi
import com.zoonk.api.apis.ExamsApi
import com.zoonk.api.apis.FeedbackApi
import com.zoonk.api.apis.FilesApi
import com.zoonk.api.apis.GoalPathApi
import com.zoonk.api.apis.GoalsApi
import com.zoonk.api.apis.HealthApi
import com.zoonk.api.apis.LanguageApi
import com.zoonk.api.apis.LearnerApi
import com.zoonk.api.apis.LessonsApi
import com.zoonk.api.apis.LibraryApi
import com.zoonk.api.apis.LibraryLessonsApi
import com.zoonk.api.apis.MemoryApi
import com.zoonk.api.apis.MilestonesApi
import com.zoonk.api.apis.MindMapsApi
import com.zoonk.api.apis.MistakesApi
import com.zoonk.api.apis.OnboardingApi
import com.zoonk.api.apis.PlansApi
import com.zoonk.api.apis.ProfileApi
import com.zoonk.api.apis.ProgressApi
import com.zoonk.api.apis.SessionsApi
import com.zoonk.api.apis.SourcesApi
import com.zoonk.api.apis.StudySessionsApi
import com.zoonk.api.apis.SubscriptionsApi
import com.zoonk.api.apis.UsersApi
import com.zoonk.api.apis.WorkflowsApi
import com.zoonk.api.models.ContentWriting
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.GoalNextPreparing
import com.zoonk.api.models.GoalStopStart
import com.zoonk.api.models.GoalStopWriting
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.serializer
import okhttp3.HttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.RequestBody
import okhttp3.ResponseBody
import okhttp3.ResponseBody.Companion.toResponseBody
import retrofit2.Converter
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import retrofit2.create
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.HTTP
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import java.lang.reflect.Type

/**
 * What every client generated from our contracts sends and reads with. [baseUrl] is the API's versioned root, ending in `/v1/`,
 * and [answers] reads what one client's operations answer beside their contract.
 */
fun apiRetrofit(
    baseUrl: HttpUrl,
    client: OkHttpClient,
    vararg answers: Converter.Factory,
): Retrofit =
    Retrofit
        .Builder()
        .baseUrl(baseUrl)
        .client(client)
        .addConverterFactory(Operations)
        .addConverterFactory(NullBody)
        .addConverterFactory(SerialNames)
        .addConverterFactory(FormFields)
        .apply { answers.forEach(::addConverterFactory) }
        .addConverterFactory(JsonBodies)
        .build()

/** The learners' operations, by their tag. */
class ApiServices(
    baseUrl: HttpUrl,
    client: OkHttpClient,
) {
    private val retrofit = apiRetrofit(baseUrl, client, GoalPathBodies, ContentWritingBodies)

    val account: AccountApi by lazy { retrofit.create() }
    val brands: BrandsApi by lazy { retrofit.create() }
    val certificates: CertificatesApi by lazy { retrofit.create() }
    val chapters: ChaptersApi by lazy { retrofit.create() }
    val code: CodeApi by lazy { retrofit.create() }
    val contentGeneration: ContentGenerationApi by lazy { retrofit.create() }
    val courses: CoursesApi by lazy { retrofit.create() }
    val exams: ExamsApi by lazy { retrofit.create() }
    val feedback: FeedbackApi by lazy { retrofit.create() }
    val files: FilesApi by lazy { retrofit.create() }
    val goalPath: GoalPathApi by lazy { retrofit.create() }
    val goals: GoalsApi by lazy { retrofit.create() }
    val health: HealthApi by lazy { retrofit.create() }
    val language: LanguageApi by lazy { retrofit.create() }
    val learner: LearnerApi by lazy { retrofit.create() }
    val lessons: LessonsApi by lazy { retrofit.create() }
    val library: LibraryApi by lazy { retrofit.create() }
    val libraryLessons: LibraryLessonsApi by lazy { retrofit.create() }
    val memory: MemoryApi by lazy { retrofit.create() }
    val milestones: MilestonesApi by lazy { retrofit.create() }
    val mindMaps: MindMapsApi by lazy { retrofit.create() }
    val mistakes: MistakesApi by lazy { retrofit.create() }
    val onboarding: OnboardingApi by lazy { retrofit.create() }
    val plans: PlansApi by lazy { retrofit.create() }
    val progress: ProgressApi by lazy { retrofit.create() }
    val profile: ProfileApi by lazy { retrofit.create() }
    val sessions: SessionsApi by lazy { retrofit.create() }
    val sources: SourcesApi by lazy { retrofit.create() }
    val studySessions: StudySessionsApi by lazy { retrofit.create() }
    val subscriptions: SubscriptionsApi by lazy { retrofit.create() }
    val users: UsersApi by lazy { retrofit.create() }
    val workflows: WorkflowsApi by lazy { retrofit.create() }
}

/** The answer to [operation] doesn't match this app's contract, such as a field it requires that wasn't sent. */
class UnreadableAnswer(
    val operation: String?,
    cause: Throwable,
) : SerializationException(cause.message, cause)

/**
 * The method and path the contract declares, ids left as placeholders (`GET /v1/goals/{goalId}`), so it names the operation
 * without the learner's ids.
 */
fun Array<out Annotation>.operation(): String? =
    firstNotNullOfOrNull {
        when (it) {
            is GET -> "GET" to it.value
            is POST -> "POST" to it.value
            is PUT -> "PUT" to it.value
            is PATCH -> "PATCH" to it.value
            is DELETE -> "DELETE" to it.value
            is HTTP -> it.method to it.path
            else -> null
        }
    }?.let { (method, path) -> "$method /v1/${path.removePrefix("/")}" }

/** An answer this app can't read arrives as an [UnreadableAnswer] naming its operation. */
private object Operations : Converter.Factory() {
    override fun responseBodyConverter(
        type: Type,
        annotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<ResponseBody, *> {
        val next = retrofit.nextResponseBodyConverter<Any>(this, type, annotations)
        val operation = annotations.operation()
        return Converter<ResponseBody, Any?> { body ->
            try {
                next.convert(body)
            } catch (e: SerializationException) {
                throw UnreadableAnswer(operation, e)
            } catch (e: IllegalArgumentException) {
                // A field's own serializer, such as a UUID's, rejects a malformed value with this.
                throw UnreadableAnswer(operation, e)
            }
        }
    }
}

/** Request bodies are written with [ApiRequestJson] and responses read with [ApiJson]. */
private object JsonBodies : Converter.Factory() {
    private val json = "application/json".toMediaType()
    private val requests = ApiRequestJson.asConverterFactory(json)
    private val responses = ApiJson.asConverterFactory(json)

    override fun requestBodyConverter(
        type: Type,
        parameterAnnotations: Array<out Annotation>,
        methodAnnotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<*, RequestBody>? = requests.requestBodyConverter(type, parameterAnnotations, methodAnnotations, retrofit)

    override fun responseBodyConverter(
        type: Type,
        annotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<ResponseBody, *>? = responses.responseBodyConverter(type, annotations, retrofit)
}

/**
 * Some operations answer `null` while there's nothing yet (a conversation before its first
 * question), which the generated client's non-null models can't decode.
 */
private object NullBody : Converter.Factory() {
    override fun responseBodyConverter(
        type: Type,
        annotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<ResponseBody, *> {
        val next = retrofit.nextResponseBodyConverter<Any>(this, type, annotations)
        return Converter<ResponseBody, Any?> { body ->
            val peek = body.source().peek()
            if (peek.request(NULL.length.toLong()) && peek.readUtf8(NULL.length.toLong()) == NULL && peek.exhausted()) {
                body.close()
                null
            } else {
                next.convert(body)
            }
        }
    }

    private const val NULL = "null"
}

/** The request was answered `202` with the run writing what it needs: follow that run, then send the same request again. */
class ContentWritingAnswer(
    val generationId: String,
) : RuntimeException("The request waits on run $generationId")

/** Starting a stop was answered `202`: nothing started, and the same start goes again once [writing] is written. */
class StopWritingAnswer(
    val writing: GoalStopWriting,
) : RuntimeException("The stop waits on its ${writing.kind.value}")

/**
 * Starting a stop and preparing what's next declare only their `200`: a stop whose content is being written arrives as a
 * [StopWritingAnswer], and an ask that started a run as what's next reads from then on.
 */
private object GoalPathBodies : Converter.Factory() {
    override fun responseBodyConverter(
        type: Type,
        annotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<ResponseBody, *>? {
        if (type != GoalStopStart::class.java && type != GoalNext::class.java) return null
        val next = retrofit.nextResponseBodyConverter<Any>(this, type, annotations)
        return Converter<ResponseBody, Any?> { body ->
            val source = body.source()
            if (source.request(MAX_WRITING_BYTES + 1)) return@Converter next.convert(body)
            val text = source.readUtf8()
            if (type == GoalNext::class.java && text.namesRun()) {
                return@Converter GoalNext.GoalNextPreparingValue(
                    GoalNextPreparing(
                        datedMock = null,
                        mistakes = null,
                        stage = null,
                        status = GoalNextPreparing.Status.PREPARING,
                        writing = true,
                    ),
                )
            }
            if (type == GoalStopStart::class.java && text.namesRun()) throw StopWritingAnswer(ApiJson.decodeFromString(text))
            next.convert(text.toResponseBody(body.contentType()))
        }
    }

    /** Only the `202` has it, null when there's no run to follow. */
    private fun String.namesRun(): Boolean = (ApiJson.parseToJsonElement(this) as? JsonObject)?.containsKey("generationId") == true
}

/** The request was answered `{"status":"preparing"}`: what it starts isn't ready yet, and nothing started. */
class PreparingAnswer : RuntimeException("What the request starts is still being prepared")

/**
 * An operation that can also answer [ContentWriting] or `{"status":"preparing"}` declares only its
 * finished answer, which those bodies can't be read as, so they arrive as [ContentWritingAnswer] or
 * [PreparingAnswer] instead.
 */
private object ContentWritingBodies : Converter.Factory() {
    override fun responseBodyConverter(
        type: Type,
        annotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<ResponseBody, *> {
        val next = retrofit.nextResponseBodyConverter<Any>(this, type, annotations)
        return Converter<ResponseBody, Any?> { body ->
            val source = body.source()
            if (source.request(MAX_WRITING_BYTES + 1)) return@Converter next.convert(body)
            val text = source.readUtf8()
            try {
                next.convert(text.toResponseBody(body.contentType()))
            } catch (e: SerializationException) {
                throw waitingAnswer(text) ?: e
            }
        }
    }

    private fun waitingAnswer(text: String): RuntimeException? =
        try {
            ContentWritingAnswer(ApiJson.decodeFromString<ContentWriting>(text).generationId)
        } catch (_: SerializationException) {
            PreparingAnswer().takeIf { text.isPreparing() }
        }

    private fun String.isPreparing(): Boolean =
        try {
            ApiJson.parseToJsonElement(this).jsonObject == PREPARING
        } catch (_: SerializationException) {
            false
        }

    private val PREPARING = JsonObject(mapOf("status" to JsonPrimitive("preparing")))
}

private const val MAX_WRITING_BYTES = 512L

/** The generated enums don't override `toString`, which Retrofit sends for a query or path; their `@SerialName` is the contract's name. */
private object SerialNames : Converter.Factory() {
    override fun stringConverter(
        type: Type,
        annotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<*, String>? {
        if ((type as? Class<*>)?.isEnum != true) return null
        val serializer = ApiJson.serializersModule.serializer(type)
        return Converter<Any, String> { value -> ApiJson.encodeToJsonElement(serializer, value).jsonPrimitive.content }
    }
}
