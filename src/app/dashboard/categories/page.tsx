import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { listAuthorizedCategories, listAuthorizedNodes } from "@/lib/iot/queries";
import { CategoryIcon } from "@/components/ui/CategoryIcon";

export default async function CategoriesPage() {
  const ctx = await requirePageAuth();
  const [categories, nodes] = await Promise.all([
    listAuthorizedCategories(ctx.userId, ctx.profile.role),
    listAuthorizedNodes(ctx.userId, ctx.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">IoT Categories</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Browse domain-specific monitoring dashboards across your authorized IoT verticals.
          </p>
        </div>
        {ctx.profile.role === "super_admin" && (
          <Link
            href="/dashboard/admin/categories"
            className="inline-flex items-center justify-center rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition"
          >
            Manage Categories
          </Link>
        )}
      </div>

      {categories.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-12 text-center">
          <p className="text-sm font-medium text-[#111827]">No IoT categories available</p>
          <p className="mt-1 text-xs text-[#64748B]">
            Ask your Super Admin to create categories or grant your account category access.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {categories.map((cat) => {
            const catNodes = nodes.filter((n) => n.category_id === cat.id);
            const online = catNodes.filter((n) => n.status === "online").length;
            return (
              <Link
                key={cat.id}
                href={`/dashboard/categories/${cat.id}`}
                className="group rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs hover:border-[#2563EB] hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between">
                  <div
                    className="h-11 w-11 rounded-xl flex items-center justify-center border border-[#E5E7EB]"
                    style={{ backgroundColor: `${cat.color}15`, color: cat.color }}
                  >
                    <CategoryIcon icon={cat.icon} className="h-5 w-5" />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      cat.status === "active"
                        ? "bg-[#16A34A]/10 text-[#16A34A]"
                        : "bg-[#F8FAFC] text-[#64748B]"
                    }`}
                  >
                    {cat.status}
                  </span>
                </div>

                <h2 className="mt-4 text-base font-semibold text-[#111827] group-hover:text-[#2563EB] transition">
                  {cat.name}
                </h2>
                <p className="mt-1 text-xs text-[#64748B] line-clamp-2">
                  {cat.description || "IoT monitoring category"}
                </p>

                {Array.isArray(cat.default_sensors) && cat.default_sensors.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {cat.default_sensors.slice(0, 4).map((sensor) => (
                      <span
                        key={sensor}
                        className="rounded border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#64748B]"
                      >
                        {sensor}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-5 pt-4 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
                  <span className="text-[#64748B]">
                    <strong className="text-[#111827]">{catNodes.length}</strong> nodes ·{" "}
                    <strong className="text-[#16A34A]">{online}</strong> online
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#2563EB]">
                    Open <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
