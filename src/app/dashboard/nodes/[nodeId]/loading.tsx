import { Loader2 } from "lucide-react";

export default function NodeDetailLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-3 w-24 rounded bg-slate-100" />
          <div className="h-7 w-56 rounded bg-slate-200" />
          <div className="h-3 w-40 rounded bg-slate-100" />
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#2563EB] shadow-xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading node data...
        </div>
      </div>

      <div className="flex gap-2 border-b border-[#E5E7EB] pb-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-8 w-28 rounded-lg bg-slate-200" />
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl border border-[#E5E7EB] bg-white p-5 space-y-2">
            <div className="h-3 w-20 rounded bg-slate-200" />
            <div className="h-7 w-24 rounded bg-slate-200" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 space-y-3">
        <div className="h-4 w-44 rounded bg-slate-200" />
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-10 rounded-lg bg-slate-100" />
        ))}
      </div>
    </div>
  );
}
