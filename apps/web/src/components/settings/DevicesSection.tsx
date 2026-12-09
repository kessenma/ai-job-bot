import { useCallback, useEffect, useState } from 'react'
import { Copy, DeviceMobile, Link, Trash } from '@phosphor-icons/react'
import { createPairingLink, getSignedInDevices, revokeSignedInDevice } from '#/lib/devices.api.ts'

type Device = Awaited<ReturnType<typeof getSignedInDevices>>[number]

function formatDate(value: string | null) {
  if (!value) return 'never'
  return new Date(value).toLocaleString()
}

/** Phones signed in to this server with the mobile app. */
export function DevicesSection() {
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pairing, setPairing] = useState<{ link: string; expiresInMinutes: number } | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    try {
      setDevices(await getSignedInDevices())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleRevoke = useCallback(
    async (device: Device) => {
      if (!window.confirm(`Sign out "${device.name ?? 'Phone'}"? It will need to sign in or pair again.`)) return
      await revokeSignedInDevice({ data: { id: device.id } })
      await load()
    },
    [load],
  )

  const handlePair = useCallback(async () => {
    try {
      setPairing(await createPairingLink())
      setCopied(false)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const handleCopy = useCallback(async () => {
    if (!pairing) return
    await navigator.clipboard.writeText(pairing.link)
    setCopied(true)
  }, [pairing])

  return (
    <section className="mt-6 island-shell rounded-2xl p-6">
      <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold text-[var(--sea-ink)]">
        <DeviceMobile className="h-5 w-5" />
        Signed-in phones
      </h2>
      <p className="mb-4 text-sm text-[var(--sea-ink-soft)]">
        Phones that signed in to this server. Sign one out if you lose it.
      </p>
      <div className="mb-4">
        <button
          onClick={handlePair}
          className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-medium text-[var(--sea-ink)] transition hover:bg-[var(--line)]"
        >
          <Link className="h-3.5 w-3.5" />
          Pair a phone
        </button>
        {pairing ? (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-[var(--sea-ink-soft)]">
              Send this link to your phone, then paste it in the Job Bot app. It works once, for{' '}
              {pairing.expiresInMinutes} minutes.
            </p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-[var(--line)] px-2 py-1 text-xs">{pairing.link}</code>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 text-xs"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {devices === null ? null : devices.length === 0 ? (
        <p className="text-sm text-[var(--sea-ink-soft)]">No phones signed in.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)]">
          {devices.map((device) => (
            <li key={device.id} className="flex items-center justify-between gap-4 py-2">
              <div>
                <p className="text-sm font-medium text-[var(--sea-ink)]">{device.name ?? 'Phone'}</p>
                <p className="text-xs text-[var(--sea-ink-soft)]">
                  Signed in {formatDate(device.createdAt)} · last used {formatDate(device.lastUsedAt)}
                </p>
              </div>
              <button
                onClick={() => handleRevoke(device)}
                className="flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-100"
              >
                <Trash className="h-3.5 w-3.5" />
                Sign out
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
