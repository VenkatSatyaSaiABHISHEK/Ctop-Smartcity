import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext } from "@/lib/auth/session";
import { testThingSpeakConnection } from "@/lib/iot/thingspeak";
import { apiError, apiSuccess } from "@/lib/api/response";

const schema = z.object({
  channelId: z.string().regex(/^\d{1,12}$/, "Channel ID must be numeric."),
  readApiKey: z.string().max(128).optional().nullable(),
});

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED");
  }
  if (!["super_admin", "admin"].includes(ctx.profile.role)) {
    return apiError("Only administrators can test upstream connections.", 403, "FORBIDDEN");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON body.", 400, "VALIDATION_ERROR");
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message || "Invalid input.", 400, "VALIDATION_ERROR");
  }

  const result = await testThingSpeakConnection(parsed.data.channelId, parsed.data.readApiKey);
  if (!result.ok) {
    return apiError(result.error || "Connection test failed.", 422, "UPSTREAM_ERROR");
  }

  return apiSuccess({
    channel: {
      id: result.channel?.id,
      name: result.channel?.name,
      description: result.channel?.description,
      last_entry_id: result.channel?.last_entry_id,
    },
    discoveredFields: result.discoveredFields,
    latestEntryAt: result.latestEntryAt,
    detectedIntervalSeconds: result.detectedIntervalSeconds ?? null,
    entryCount: result.entryCount,
  });
}
