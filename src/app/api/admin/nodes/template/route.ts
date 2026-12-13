import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { DEMO_CATEGORIES, isDemoMode } from "@/lib/demo/mock-store";
import { apiError } from "@/lib/api/response";

export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");
  if (!["super_admin", "admin"].includes(ctx.profile.role)) {
    return apiError("Forbidden.", 403, "FORBIDDEN");
  }

  const categoryId = request.nextUrl.searchParams.get("categoryId");
  let categorySlug = "water-monitoring";

  if (categoryId) {
    if (isDemoMode()) {
      const cat = DEMO_CATEGORIES.find((c) => c.id === categoryId);
      if (cat) categorySlug = cat.slug;
    } else {
      const admin = createAdminClient();
      const { data: cat } = await admin
        .from("categories")
        .select("slug")
        .eq("id", categoryId)
        .maybeSingle();
      if (cat?.slug) categorySlug = cat.slug;
    }
  }

  const headers = [
    "category_slug",
    "node_code",
    "node_name",
    "location",
    "hardware_type",
    "channel_id",
    "read_api_key",
    "write_api_key",
    "wifi_ssid",
    "wifi_password",
    "expected_interval_seconds",
    "dashboard_url",
    "repo_url",
  ];

  const sampleRow = [
    categorySlug,
    `${categorySlug.split("-")[0].toUpperCase()}_001`,
    "Sample Sensor Node 01",
    "KIET Campus — Block A",
    "ESP32-WROOM-32",
    "1234567",
    "YOUR_THINGSPEAK_READ_KEY",
    "YOUR_THINGSPEAK_WRITE_KEY",
    "KIET-SmartCity-WiFi",
    "YOUR_WIFI_PASSWORD",
    "50",
    "https://thingspeak.com/channels/1234567",
    "https://github.com/example/node-firmware",
  ];

  const csv = [headers.join(","), sampleRow.map((v) => `"${v}"`).join(",")].join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ctop-${categorySlug}-template.csv"`,
    },
  });
}
