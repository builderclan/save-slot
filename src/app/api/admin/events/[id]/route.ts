import { NextResponse } from "next/server";
import { safeRevalidatePath } from "@/lib/revalidate";
import { getCurrentUser } from "@/server/auth";
import { withDbRetry } from "@/lib/db";
import { events } from "@/db/schema";
import { isValidUuid } from "@/lib/validations";
import { recordAdminAudit } from "@/server/audit";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { eq } from "drizzle-orm";

const ADMIN_DELETABLE_STATUSES = new Set(["draft", "rejected", "cancelled"]);

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
    if (!session.isAdmin) {
      return NextResponse.json(
        { error: "Unauthorized admin access" },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid event ID" },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const result = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const [existing] = await tx
          .select({
            id: events.id,
            title: events.title,
            status: events.status,
            referenceNumber: events.referenceNumber,
            originType: events.originType,
          })
          .from(events)
          .where(eq(events.id, id))
          .for("update")
          .limit(1);

        if (!existing) {
          return { ok: false as const, status: 404 as const, error: "Event not found" };
        }

        if (!ADMIN_DELETABLE_STATUSES.has(existing.status)) {
          return {
            ok: false as const,
            status: 409 as const,
            error: `Cannot hard-delete event in '${existing.status}' status. Only draft, rejected, or cancelled events can be deleted.`,
          };
        }

        await tx.delete(events).where(eq(events.id, id));
        await recordAdminAudit(tx, {
          actorSession: session,
          action: "event.deleted",
          targetType: "event",
          targetId: id,
          metadata: {
            title: existing.title,
            status: existing.status,
            referenceNumber: existing.referenceNumber,
            originType: existing.originType,
          },
        });

        return { ok: true as const };
      })
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    safeRevalidatePath("/");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/lead");

    return NextResponse.json(
      { success: true, deletedId: id },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[DELETE /api/admin/events/[id]] Error:", err);
    return NextResponse.json(
      { error: "Failed to delete event" },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
