package com.margelo.nitro.app.pinnedfetch

import android.util.Base64
import com.margelo.nitro.core.Promise
import java.net.URL
import java.security.MessageDigest
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLHandshakeException
import javax.net.ssl.X509TrustManager
import kotlin.concurrent.thread

/** HTTPS that trusts the server only when its certificate's SHA-256 matches the pairing pin. */
class HybridPinnedFetch : HybridPinnedFetchSpec() {
  override fun request(request: PinnedRequest): Promise<PinnedResponse> {
    val promise = Promise<PinnedResponse>()
    thread(name = "PinnedFetch") {
      try {
        promise.resolve(send(request))
      } catch (error: SSLHandshakeException) {
        val mismatch = generateSequence<Throwable>(error) { it.cause }.any { it is PinMismatch }
        promise.reject(
          if (mismatch) Exception("The server's certificate doesn't match this pairing. Pair the phone again.") else error,
        )
      } catch (error: Throwable) {
        promise.reject(error)
      }
    }
    return promise
  }

  companion object : HybridPinnedFetchSpec.Companion {
    override fun constructor() = HybridPinnedFetch()
  }

  private fun send(request: PinnedRequest): PinnedResponse {
    val url = URL(request.url)
    require(url.protocol == "https") { "Pinned requests need an https URL." }
    val context = SSLContext.getInstance("TLS")
    context.init(null, arrayOf(PinTrustManager(request.pin)), null)
    val connection = url.openConnection() as HttpsURLConnection
    connection.sslSocketFactory = context.socketFactory
    // The pin identifies the server, so the name in the certificate doesn't need to match.
    connection.hostnameVerifier = javax.net.ssl.HostnameVerifier { _, _ -> true }
    val timeout = ((if (request.timeoutSeconds > 0) request.timeoutSeconds else 30.0) * 1000).toInt()
    connection.connectTimeout = timeout
    connection.readTimeout = timeout
    connection.requestMethod = request.method.name
    connection.setRequestProperty("Content-Type", "application/json")
    if (request.token.isNotEmpty()) connection.setRequestProperty("Authorization", "Bearer ${request.token}")
    try {
      if (request.body.isNotEmpty()) {
        connection.doOutput = true
        connection.outputStream.use { it.write(request.body.toByteArray()) }
      }
      val status = connection.responseCode
      val stream = if (status >= 400) connection.errorStream else connection.inputStream
      val body = stream?.bufferedReader()?.use { it.readText() } ?: ""
      return PinnedResponse(status.toDouble(), body)
    } finally {
      connection.disconnect()
    }
  }
}

private class PinMismatch : CertificateException("Certificate pin mismatch")

private class PinTrustManager(private val pin: String) : X509TrustManager {
  override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {
    throw CertificateException("Client certificates are not used")
  }

  override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {
    val leaf = chain?.firstOrNull() ?: throw CertificateException("No server certificate")
    val hash = MessageDigest.getInstance("SHA-256").digest(leaf.encoded)
    val encoded = Base64.encodeToString(hash, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    if (encoded != pin) throw PinMismatch()
  }

  override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}
