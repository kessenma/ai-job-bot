internal import CryptoKit
internal import Foundation
internal import NitroModules

final class HybridPinnedFetch: HybridPinnedFetchSpec {
  func request(request: PinnedRequest) throws -> any Promise<PinnedResponse> {
    guard let url = URL(string: request.url), url.scheme == "https" else {
      throw RuntimeError("Pinned requests need an https URL.")
    }
    var urlRequest = URLRequest(url: url, timeoutInterval: request.timeoutSeconds > 0 ? request.timeoutSeconds : 30)
    urlRequest.httpMethod = request.method.stringValue
    urlRequest.setValue("application/json", forHTTPHeaderField: "Content-Type")
    if !request.token.isEmpty {
      urlRequest.setValue("Bearer \(request.token)", forHTTPHeaderField: "Authorization")
    }
    if !request.body.isEmpty { urlRequest.httpBody = Data(request.body.utf8) }

    let pinDelegate = PinDelegate(pin: request.pin)
    let session = URLSession(configuration: .ephemeral, delegate: pinDelegate, delegateQueue: nil)
    let promise: any Promise<PinnedResponse> = .pending()
    session.dataTask(with: urlRequest) { data, response, error in
      defer { session.finishTasksAndInvalidate() }
      if pinDelegate.mismatch {
        promise.reject(error: RuntimeError("The server's certificate doesn't match this pairing. Pair the phone again."))
        return
      }
      if let error {
        promise.reject(error: RuntimeError(error.localizedDescription))
        return
      }
      let status = (response as? HTTPURLResponse)?.statusCode ?? 0
      let body = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
      promise.resolve(result: PinnedResponse(status: Double(status), body: body))
    }.resume()
    return promise
  }
}

/// Trusts the server only when its leaf certificate hashes to the pin.
private final class PinDelegate: NSObject, URLSessionDelegate, @unchecked Sendable {
  let pin: String
  private(set) var mismatch = false

  init(pin: String) {
    self.pin = pin
  }

  func urlSession(
    _ session: URLSession,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
          let trust = challenge.protectionSpace.serverTrust,
          let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
          let leaf = chain.first
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    let der = SecCertificateCopyData(leaf) as Data
    if base64url(Data(SHA256.hash(data: der))) == pin {
      completionHandler(.useCredential, URLCredential(trust: trust))
    } else {
      mismatch = true
      completionHandler(.cancelAuthenticationChallenge, nil)
    }
  }
}

private func base64url(_ data: Data) -> String {
  data.base64EncodedString()
    .replacingOccurrences(of: "+", with: "-")
    .replacingOccurrences(of: "/", with: "_")
    .replacingOccurrences(of: "=", with: "")
}
