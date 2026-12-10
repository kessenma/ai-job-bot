import { createFileRoute } from '@tanstack/react-router'

// Public page linked from the Google sign-in screen (Google requires it to publish the app).

export const Route = createFileRoute('/privacy')({
  component: Privacy,
})

function Privacy() {
  return (
    <main className="page-wrap px-4 pb-16 pt-24">
      <section className="mx-auto max-w-2xl space-y-4 text-[var(--sea-ink-soft)]">
        <h1 className="text-3xl font-bold text-[var(--sea-ink)]">Privacy policy</h1>
        <p>
          Job Bot is a personal tool run by Kyle Essenmacher on his own server. It is not a public service and has no other users.
        </p>
        <p>
          When you connect a Google account, Job Bot can read your Gmail to find replies to job applications, send emails you ask it to send, and read and write the Google Sheets and Docs you use for your job search. It only does this when you use those features.
        </p>
        <p>
          Data from Google (emails, sheet rows, documents) is stored only on that server, used only to track job applications, and never sold, shared with third parties, or used for advertising or to train AI models.
        </p>
        <p>
          Job Bot's use of information received from Google APIs adheres to the <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.
        </p>
        <p>
          You can disconnect Google at any time in Settings, or remove access at <a className="underline" href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>. Disconnecting deletes the saved Google access from the server.
        </p>
        <p className="text-sm">Last updated: 10 December 2026. Questions: kessenmacher7832@gmail.com</p>
      </section>
    </main>
  )
}
