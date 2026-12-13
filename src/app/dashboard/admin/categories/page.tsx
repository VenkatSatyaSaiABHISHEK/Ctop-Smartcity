import Link from "next/link";
import { revalidatePath } from "next/cache";
import { recordAuditLog, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { CreateCategoryForm } from "@/components/admin/CreateCategoryForm";
import { DEMO_CATEGORIES, isDemoMode } from "@/lib/demo/mock-store";
import type { Category } from "@/types/database";

export default async function AdminCategoriesPage() {
  await requirePageAuth(["super_admin"]);
  const categories = isDemoMode()
    ? DEMO_CATEGORIES
    : (
        await createAdminClient()
          .from("categories")
          .select("*")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .returns<Category[]>()
      ).data;

  async function createCategoryAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const name = String(formData.get("name") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const icon = String(formData.get("icon") || "cpu").trim();
    const color = String(formData.get("color") || "#2563EB").trim();

    if (!name) return;

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const db = createAdminClient();
    const { data: created, error } = await db
      .from("categories")
      .insert({
        name,
        slug,
        description,
        icon,
        color,
        status: "active",
        created_by: actor.userId,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: "CATEGORY_CREATED",
      targetType: "category",
      targetId: created.id,
      details: { name, slug },
    });

    revalidatePath("/dashboard/admin/categories");
    revalidatePath("/dashboard/categories");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Manage Categories</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Create Smart City categories (Indoor/Outdoor Air, Water, Rainwater, Solar, Smart Bin,
          Electric, Cloud) with custom color patterns and sensors.
        </p>
      </div>

      <CreateCategoryForm action={createCategoryAction} />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {(categories ?? []).map((cat) => (
          <div
            key={cat.id}
            style={{
              background: `linear-gradient(135deg, #FFFFFF 45%, ${cat.color}12 100%)`,
            }}
            className="rounded-xl border border-[#E5E7EB] p-5 shadow-xs flex flex-col justify-between space-y-4"
          >
            <div className="flex items-start gap-3">
              <div
                className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${cat.color}18`, color: cat.color }}
              >
                <CategoryIcon icon={cat.icon} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm text-[#111827]">{cat.name}</p>
                <p className="font-mono text-[11px] text-[#64748B]">{cat.slug}</p>
                <p className="mt-1 text-xs text-[#64748B]">{cat.description || "—"}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
              <span className="text-[#64748B]">
                {cat.microcontroller ? cat.microcontroller : "Hardware not set"}
              </span>
              <Link
                href={`/dashboard/admin/categories/${cat.id}`}
                className="font-semibold text-[#2563EB] hover:underline"
              >
                Settings &amp; Code →
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
