internal import Foundation
internal import NitroModules
internal import Security

final class HybridSecureStore: HybridSecureStoreSpec {
  private static let service = "com.kessenma.jobbot.securestore"

  private func query(_ key: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: Self.service,
      kSecAttrAccount as String: key,
    ]
  }

  func getItem(key: String) throws -> String? {
    var request = query(key)
    request[kSecReturnData as String] = true
    request[kSecMatchLimit as String] = kSecMatchLimitOne
    var result: AnyObject?
    let status = SecItemCopyMatching(request as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = result as? Data else {
      throw RuntimeError("Keychain read failed (\(status)).")
    }
    return String(data: data, encoding: .utf8)
  }

  func setItem(key: String, value: String) throws {
    let data = Data(value.utf8)
    let update = [kSecValueData as String: data]
    var status = SecItemUpdate(query(key) as CFDictionary, update as CFDictionary)
    if status == errSecItemNotFound {
      var add = query(key)
      add[kSecValueData as String] = data
      add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      status = SecItemAdd(add as CFDictionary, nil)
    }
    guard status == errSecSuccess else {
      throw RuntimeError("Keychain write failed (\(status)).")
    }
  }

  func removeItem(key: String) throws {
    let status = SecItemDelete(query(key) as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw RuntimeError("Keychain delete failed (\(status)).")
    }
  }
}
