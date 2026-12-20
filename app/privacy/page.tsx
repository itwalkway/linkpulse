import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/src/components/site-shell";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How LinkPulse handles public YouTube metadata, Supabase authentication, rate-limiting hashes, and optional email alerts.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPage() {
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null;

  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Last updated: December 20, 2026
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              1. Zero-OAuth Public YouTube Data Only
            </h2>
            <p>
              LinkPulse does not request YouTube OAuth access or private Google
              account permissions. When you scan a channel, we fetch only
              publicly available channel metadata, video titles, public view
              counts, and public video descriptions using YouTube Data API v3.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              2. Account &amp; Scan Data Storage
            </h2>
            <p>
              If you create an account to save a channel and enable monitoring,
              your email address, authentication session, saved channel IDs,
              extracted links, and alert preferences are stored in Supabase with
              Row Level Security (RLS) enforced per account.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              3. Free Scan Rate Limiting
            </h2>
            <p>
              To prevent abuse of the zero-login Free Checker, LinkPulse hashes
              the client IP address with a server-side salt (SHA-256) and stores
              a daily counter per hashed IP and date. Raw IP addresses are not
              stored in our rate-limit table.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              4. Optional Email Alerts &amp; Digests
            </h2>
            <p>
              If you claim a channel and configure notification preferences, we
              use Resend to deliver broken-link alerts and optional weekly
              All-Clear digests to your configured notification email. You can
              disable weekly digests or delete saved channels at any time in
              Dashboard Settings.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              5. Data &amp; Account Deletion
            </h2>
            <p>
              You can delete any saved channel directly from{" "}
              <strong>Dashboard → Settings</strong>. To request full account
              deletion or ask privacy questions,{" "}
              {supportEmail ? (
                <>
                  email{" "}
                  <a
                    href={`mailto:${supportEmail}`}
                    className="font-medium text-emerald-700 underline dark:text-emerald-400"
                  >
                    {supportEmail}
                  </a>
                  .
                </>
              ) : (
                "contact the site operator via the support channel listed in your account invitation."
              )}
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
