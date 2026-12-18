import { Suspense } from "react";
import { redirect } from "next/navigation";

async function AuthRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === "string") qs.set(k, v);
  }
  const query = qs.toString();
  redirect(query ? `/auth/login?${query}` : "/auth/login");
  return null;
}

export default function AuthIndexPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<div className="py-8 text-center text-sm">Redirecting...</div>}>
      <AuthRedirect searchParams={searchParams} />
    </Suspense>
  );
}
