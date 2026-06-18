import { headers } from "next/headers";
import { cache } from "react";
import { parseTenant } from "@/lib/tenant";
import { getLmsProfile } from "@/lib/api";

/**
 * Resolve the tenant from the incoming Host header and load its public profile.
 * Wrapped in React cache() so generateMetadata() and the page render share a
 * single fetch per request.
 */
const loadStorefront = cache(async () => {
  const headerList = await headers();
  const host = headerList.get("host") || "";
  const { tenant, type, rootDomain } = parseTenant(host);

  if (!tenant) {
    return { state: "root", host, rootDomain };
  }

  try {
    const lms = await getLmsProfile(tenant);
    return { state: "ok", tenant, type, host, lms };
  } catch (error) {
    return {
      state: error.status === 404 ? "not-found" : "error",
      tenant,
      host,
      message: error.message,
    };
  }
});

export async function generateMetadata() {
  const result = await loadStorefront();

  if (result.state === "ok") {
    return { title: `${result.lms.name} — Learning Platform` };
  }

  return { title: "Learning Platform" };
}

const Field = ({ label, value }) => (
  <div className="flex flex-col gap-1 rounded-lg border border-white/5 bg-black/20 px-4 py-3">
    <span className="text-xs uppercase tracking-wider text-brand-gold/70">{label}</span>
    <span className="font-mono text-sm break-all text-white/90">{value}</span>
  </div>
);

export default async function Home() {
  const result = await loadStorefront();

  // No tenant subdomain — the platform root was visited directly.
  if (result.state === "root") {
    return (
      <Shell badge="Platform root">
        <h1 className="text-3xl font-bold text-white">No LMS selected</h1>
        <p className="mt-3 max-w-prose text-white/70">
          This storefront is served per tenant. Visit an LMS by its subdomain to
          see its landing page — for example{" "}
          <code className="rounded bg-black/30 px-2 py-0.5 text-brand-gold">
            myschool.{result.rootDomain}:3002
          </code>
          .
        </p>
      </Shell>
    );
  }

  // Tenant resolved from host but no matching LMS in the backend.
  if (result.state === "not-found") {
    return (
      <Shell badge={`Tenant: ${result.tenant}`}>
        <h1 className="text-3xl font-bold text-white">LMS not found</h1>
        <p className="mt-3 max-w-prose text-white/70">
          No LMS is registered for{" "}
          <code className="rounded bg-black/30 px-2 py-0.5 text-brand-gold">
            {result.host}
          </code>
          . Check the subdomain, or that the LMS&apos;s{" "}
          <code className="text-brand-gold">LMS_Domain</code> matches{" "}
          <code className="text-brand-gold">{result.tenant}</code>.
        </p>
      </Shell>
    );
  }

  // Backend error / unreachable.
  if (result.state === "error") {
    return (
      <Shell badge={`Tenant: ${result.tenant}`}>
        <h1 className="text-3xl font-bold text-red-300">Couldn&apos;t load this LMS</h1>
        <p className="mt-3 max-w-prose text-white/70">{result.message}</p>
      </Shell>
    );
  }

  // Happy path — render the LMS data as a placeholder.
  const { lms, tenant, type } = result;

  return (
    <Shell badge={`Tenant: ${tenant} (${type})`}>
      <div className="flex items-center gap-5">
        {lms.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={lms.logo}
            alt={`${lms.name} logo`}
            className="h-16 w-16 rounded-xl object-cover ring-1 ring-white/10"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-brand-gold/15 text-2xl font-bold text-brand-gold ring-1 ring-brand-gold/20">
            {(lms.name || "?").charAt(0).toUpperCase()}
          </div>
        )}
        <div>
          <h1 className="text-3xl font-bold text-white">{lms.name}</h1>
          <p className="text-sm text-white/60">{lms.domain}</p>
        </div>
      </div>

      <p className="mt-6 max-w-prose text-white/70">
        This is a placeholder storefront. It only displays the LMS&apos;s public
        data resolved from the request host — the real catalog, registration, and
        checkout experience will be built on top of this.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="LMS Name" value={lms.name} />
        <Field label="Domain (LMS_Domain)" value={lms.domain} />
        <Field label="LMS ID" value={lms.lmsId} />
        <Field label="Currency" value={lms.currency} />
      </div>

      {lms.metaData && Object.keys(lms.metaData).length > 0 && (
        <div className="mt-6">
          <span className="text-xs uppercase tracking-wider text-brand-gold/70">
            Meta data
          </span>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-white/5 bg-black/30 p-4 text-xs text-white/80">
            {JSON.stringify(lms.metaData, null, 2)}
          </pre>
        </div>
      )}
    </Shell>
  );
}

const Shell = ({ badge, children }) => (
  <main className="flex min-h-screen flex-col items-center justify-center px-6 py-16">
    <div className="glass-panel w-full max-w-2xl rounded-2xl p-8 sm:p-10">
      <span className="inline-block rounded-full border border-brand-gold/30 bg-brand-gold/10 px-3 py-1 text-xs font-medium text-brand-gold">
        {badge}
      </span>
      <div className="mt-6">{children}</div>
    </div>
    <p className="mt-8 text-xs text-white/30">Powered by SEBAYT</p>
  </main>
);
