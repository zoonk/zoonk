package com.zoonk.schools.api

import com.zoonk.api.apiRetrofit
import com.zoonk.schools.api.apis.DefaultApi
import com.zoonk.schools.api.apis.MessagesApi
import com.zoonk.schools.api.apis.PeopleApi
import com.zoonk.schools.api.apis.TasksApi
import com.zoonk.schools.api.apis.TeachingApi
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import retrofit2.create

/** The schools' operations, by their area. [baseUrl] is the API's versioned root, ending in `/v1/`. */
class SchoolsServices(
    baseUrl: HttpUrl,
    client: OkHttpClient,
) {
    private val retrofit = apiRetrofit(baseUrl, client)

    /** An adult's Zoonk account: the code we email and the session it opens. */
    val account: DefaultApi by lazy { retrofit.create() }
    val messages: MessagesApi by lazy { retrofit.create() }
    val people: PeopleApi by lazy { retrofit.create() }
    val tasks: TasksApi by lazy { retrofit.create() }
    val teaching: TeachingApi by lazy { retrofit.create() }
}
