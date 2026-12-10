import { createFileRoute } from '@tanstack/react-router'

// Public page linked from the Google sign-in screen (Google requires it to publish the app).

export const Route = createFileRoute('/terms')({
  component: Terms,
})

function Terms() {
  return (
    <main className="page-wrap px-4 pb-16 pt-24">
      <section className="mx-auto max-w-2xl space-y-4 text-[var(--sea-ink-soft)]">
        <h1 className="text-3xl font-bold text-[var(--sea-ink)]">Terms of use</h1>
        <p>
          Job Bot is a personal, non-commercial tool. It is provided as is, without any warranty.
        </p>
        <p>
          Use it only with accounts you own, and follow the terms of the job sites and Google services it connects to.
        </p>
        <p>
          Access can be removed at any time by disconnecting Google in Settings or at myaccount.google.com/permissions.
        </p>
        <p className="text-sm">Last updated: 10 December 2026. Questions: kessenmacher7832@gmail.com</p>
      </section>
    </main>
  )
}
