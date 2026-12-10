import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, UserX } from "lucide-react";
import { auth } from "@/auth";
import { getRoster } from "@/lib/roster";
import { listInactiveBrokers } from "@/lib/inactive-brokers";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function InactiveBrokersPage() {
  const session = await auth();
  const isAdmin = (session?.user as { isAdmin?: boolean } | undefined)?.isAdmin === true;
  if (!isAdmin) notFound();

  const brokers = listInactiveBrokers(await getRoster());

  return (
    <main className="min-h-screen bg-[#0a0e17] px-5 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to Broker Portal
        </Link>
        <div className="mb-8 mt-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">Admin only</p>
          <h1 className="mt-2 flex items-center gap-2 text-3xl font-bold tracking-tight">
            <UserX className="h-7 w-7 text-slate-500" />
            Terminated brokers
          </h1>
          <p className="mt-3 max-w-2xl text-slate-400">
            Brokers taken off the active roster. They are off the leaderboard, the broker
            picker, and login. Their record stays here, including the termination date when
            one was recorded, and their load history is still open.
          </p>
        </div>

        {brokers.length === 0 ? (
          <p className="text-slate-500">No inactive brokers on the roster.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Broker</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Terminated</th>
                  <th className="px-4 py-3 font-medium">Hired</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {brokers.map((b) => (
                  <tr key={b.name} className="border-t border-white/[0.06]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-100">{b.name}</p>
                      {b.email && <p className="text-xs text-slate-500">{b.email}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {b.status === "terminated" ? "Terminated" : "Inactive"}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {b.terminatedOn ? fmtDate(b.terminatedOn) : "Not recorded"}
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      {b.hireDate ? fmtDate(b.hireDate) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/broker/${encodeURIComponent(b.name)}`}
                        className="text-emerald-400 hover:text-emerald-300"
                      >
                        View history
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
