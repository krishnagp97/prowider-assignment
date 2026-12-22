import Link from "next/link";

export default function HomePage() {
  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <section className="space-y-3 max-w-2xl">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
          Lead Distribution Platform
        </p>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-zinc-950">
          Automated lead routing with strict quota &amp; concurrency guarantees.
        </h1>
        <p className="text-base text-zinc-600 leading-relaxed">
          Prowider collects customer service enquiries and distributes each lead to three eligible
          providers using mandatory routing rules, persistent round-robin rotation, and
          database-level locking.
        </p>
        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            href="/request-service"
            className="px-4 py-2 text-sm font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800 transition-colors"
          >
            Submit Customer Enquiry
          </Link>
          <Link
            href="/dashboard"
            className="px-4 py-2 text-sm font-medium bg-white text-zinc-900 border border-zinc-300 rounded-md hover:bg-zinc-50 transition-colors"
          >
            Open Provider Dashboard
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/request-service"
          className="group bg-white p-5 rounded-lg border border-zinc-200 hover:border-zinc-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-zinc-500">/request-service</span>
            <span className="text-zinc-400 group-hover:text-zinc-900 transition-colors">&rarr;</span>
          </div>
          <h2 className="mt-3 text-base font-semibold text-zinc-950">Customer Enquiry Form</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Public intake form with Zod validation and database-enforced duplicate mobile + service
            prevention.
          </p>
        </Link>

        <Link
          href="/dashboard"
          className="group bg-white p-5 rounded-lg border border-zinc-200 hover:border-zinc-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-zinc-500">/dashboard</span>
            <span className="text-zinc-400 group-hover:text-zinc-900 transition-colors">&rarr;</span>
          </div>
          <h2 className="mt-3 text-base font-semibold text-zinc-950">Provider Dashboard</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Live view of all 8 providers, monthly quotas, search, filtering, and automatic SSE
            updates.
          </p>
        </Link>

        <Link
          href="/test-tools"
          className="group bg-white p-5 rounded-lg border border-zinc-200 hover:border-zinc-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-zinc-500">/test-tools</span>
            <span className="text-zinc-400 group-hover:text-zinc-900 transition-colors">&rarr;</span>
          </div>
          <h2 className="mt-3 text-base font-semibold text-zinc-950">Testing &amp; Recovery Panel</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Protected console for 10/20 simultaneous leads, HMAC webhook simulation, and retries.
          </p>
        </Link>
      </section>

      <section className="bg-white rounded-lg border border-zinc-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200">
          <h2 className="text-sm font-semibold text-zinc-950">Active Distribution Rules</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Every enquiry is assigned to 3 providers (monthly quota: 10 leads per provider).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                <th className="py-2.5 px-5">Service</th>
                <th className="py-2.5 px-5">Mandatory Providers</th>
                <th className="py-2.5 px-5">Round-Robin Pool</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-700">
              <tr>
                <td className="py-3 px-5 font-medium text-zinc-950">Service 1</td>
                <td className="py-3 px-5">Provider 1</td>
                <td className="py-3 px-5">2 from Providers 2, 3, 4</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-medium text-zinc-950">Service 2</td>
                <td className="py-3 px-5">Provider 5</td>
                <td className="py-3 px-5">2 from Providers 6, 7, 8</td>
              </tr>
              <tr>
                <td className="py-3 px-5 font-medium text-zinc-950">Service 3</td>
                <td className="py-3 px-5">Providers 1 &amp; 4</td>
                <td className="py-3 px-5">1 from Providers 2, 3, 5, 6, 7, 8</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
