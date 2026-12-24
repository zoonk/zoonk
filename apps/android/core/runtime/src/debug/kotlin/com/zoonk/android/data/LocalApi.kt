package com.zoonk.android.data

import android.util.Log
import okhttp3.Dns
import okhttp3.OkHttpClient
import java.net.InetAddress

/**
 * A debug build's API runs on the computer the emulator is on: Android reaches it at 10.0.2.2, and the local proxy routes by
 * host name, so `*.localhost` names resolve there and keep their name. Each request is logged.
 */
fun OkHttpClient.Builder.reachesLocalApi(): OkHttpClient.Builder = dns(EmulatorHost).addInterceptor(RequestLog { Log.i("ZoonkHttp", it) })

private object EmulatorHost : Dns {
    override fun lookup(hostname: String): List<InetAddress> =
        if (hostname == "localhost" || hostname.endsWith(".localhost")) {
            listOf(InetAddress.getByName("10.0.2.2"))
        } else {
            Dns.SYSTEM.lookup(hostname)
        }
}
