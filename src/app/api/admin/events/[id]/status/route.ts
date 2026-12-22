import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { safeRevalidatePath } from "@/lib/revalidate";
import { getCurrentUser } from "@/lib/auth";
import { withDbRetry } from "@/lib/db";
import { events } from "@/db/schema";
import { formatCampusEvent } from "@/db/adapters";
import { isValidUuid, UpdateEventStatusSchema } from "@/lib/validations";
import { decideExecutiveEvent } from "@/server/workflows";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }
    if (!session.isPrincipal) {
      return NextResponse.json(
        { error: "Unauthorized access: Principal or Vice Principal approval authority required" },
        { status: 403 }
      );
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid event ID" }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = UpdateEventStatusSchema.safeParse(rawBody);

    if (!parsed.success) {
      const errorMsg = parsed.error.issues[0]?.message || "Invalid status payload";
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }

    const { status, rejectionReason } = parsed.data;
    const decision = status === "published" ? "approve" : "reject";

    const result = await decideExecutiveEvent({
      eventId: id,
      actorSession: session,
      decision,
      remarks: rejectionReason ?? null,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const [updatedEvent] = await withDbRetry((client) =>
      client.select().from(events).where(eq(events.id, id)).limit(1)
    );

    if (!updatedEvent) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    safeRevalidatePath("/");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/lead");
    safeRevalidatePath("/principal");

    return NextResponse.json({ success: true, event: formatCampusEvent(updatedEvent) });
  } catch (err: unknown) {
    console.error("[POST /api/admin/events/[id]/status] Error:", err);
    return NextResponse.json({ error: "Failed to update event status" }, { status: 500 });
  }
}

