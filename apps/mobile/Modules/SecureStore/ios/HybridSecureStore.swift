internal import Foundation
internal import NitroModules
internal import Security

final class HybridSecureStore: HybridSecureStoreSpec {
  private static let service = "com.kessenma.jobbot.securestore"

  #if targetEnvironment(simulator)
  // NitroUI builds simulator apps unsigned (CODE_SIGNING_ALLOWED=NO), and an unsigned app gets
  // errSecMissingEntitlement from the Keychain. Simulator builds fall back to UserDefaults;
  // device builds are signed and always use the Keychain.
  private static let fallback = UserDefaults(suiteName: "jobbot.securestore.simulator")!
  private var keychainUnavailable = false
  #endif

  private func query(_ key: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: Self.service,
      kSecAttrAccount as String: key,
    ]
  }

  func getItem(key: String) throws -> String? {
    #if targetEnvironment(simulator)
    if keychainUnavailable { return Self.fallback.string(forKey: key) }
    #endif
    var request = query(key)
    request[kSecReturnData as String] = true
    request[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: AnyObject?
    let status = SecItemCopyMatching(request as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    #if targetEnvironment(simulator)
    if status == errSecMissingEntitlement {
      keychainUnavailable = true
      return Self.fallback.string(forKey: key)
    }
    #endif
    guard status == errSecSuccess, let data = result as? Data else {
      throw RuntimeError("Keychain read failed (\(status)).")
    }
    return String(data: data, encoding: .utf8)
  }

  func setItem(key: String, value: String) throws {
    #if targetEnvironment(simulator)
    if keychainUnavailable { return Self.fallback.set(value, forKey: key) }
    #endif
    let data = Data(value.utf8)
    let update = [kSecValueData as String: data]
    var status = SecItemUpdate(query(key) as CFDictionary, update as CFDictionary)
    if status == errSecItemNotFound {
      var add = query(key)
      add[kSecValueData as String] = data
      add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      status = SecItemAdd(add as CFDictionary, nil)
    }
    #if targetEnvironment(simulator)
    if status == errSecMissingEntitlement {
      keychainUnavailable = true
      return Self.fallback.set(value, forKey: key)
    }
    #endif
    guard status == errSecSuccess else {
      throw RuntimeError("Keychain write failed (\(status)).")
    }
  }

  func removeItem(key: String) throws {
    #if targetEnvironment(simulator)
    Self.fallback.removeObject(forKey: key)
    if keychainUnavailable { return }
    #endif
    let status = SecItemDelete(query(key) as CFDictionary)
    #if targetEnvironment(simulator)
    if status == errSecMissingEntitlement { keychainUnavailable = true; return }
    #endif
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw RuntimeError("Keychain delete failed (\(status)).")
    }
  }
}
