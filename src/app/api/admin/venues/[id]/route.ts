import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { withDbRetry } from "@/lib/db";
import { venues, events } from "@/db/schema";
import { formatVenue } from "@/db/adapters";
import { isValidUuid, UpdateVenueFullSchema } from "@/lib/validations";
import { ACTIVE_BOOKING_STATUSES } from "@/lib/conflicts/constants";
import { eq, and, inArray } from "drizzle-orm";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin) {
      return NextResponse.json({ error: "Unauthorized admin access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid venue ID" }, { status: 400 });
    }
    const body = await request.json().catch(() => null);
    const parsed = UpdateVenueFullSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid venue data" },
        { status: 400 }
      );
    }

    const { name, building, capacity, address, notes, is_active } = parsed.data;

    const updateData: Partial<typeof venues.$inferInsert> = {};

    if (name !== undefined) {
      updateData.name = name.trim();
    }
    if (building !== undefined) {
      updateData.building = building.trim();
    }
    if (capacity !== undefined) {
      updateData.capacity = capacity;
    }
    if (address !== undefined) {
      updateData.address = address?.trim() || null;
    }
    if (notes !== undefined) {
      updateData.notes = notes?.trim() || null;
    }
    if (is_active !== undefined) {
      updateData.isActive = is_active;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    const [updatedVenue] = await withDbRetry((client) =>
      client
        .update(venues)
        .set(updateData)
        .where(eq(venues.id, id))
        .returning()
    );

    if (!updatedVenue) {
      return NextResponse.json({ error: "Venue not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, venue: formatVenue(updatedVenue) });
  } catch (err: unknown) {
    console.error("[PATCH /api/admin/venues/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to update venue" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin) {
      return NextResponse.json({ error: "Unauthorized admin access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid venue ID" }, { status: 400 });
    }

    const deleteResult = await withDbRetry(async (client) => {
      return await client.transaction(async (tx) => {
        const [lockedVenue] = await tx
          .select({ id: venues.id })
          .from(venues)
          .where(eq(venues.id, id))
          .for("update")
          .limit(1);

        if (!lockedVenue) {
          return { ok: false as const, status: 404 as const, error: "Venue not found" };
        }

        // Safety guard: Check for active or pending events scheduled in this venue under the row lock
        const activeEvents = await tx
          .select({
            id: events.id,
          })
          .from(events)
          .where(
            and(
              eq(events.venueId, id),
              inArray(events.status, [...ACTIVE_BOOKING_STATUSES])
            )
          );

        if (activeEvents.length > 0) {
          return {
            ok: false as const,
            status: 400 as const,
            error: `Cannot delete facility: ${activeEvents.length} upcoming or pending event(s) are scheduled here. Please reassign those events or set the facility status to 'Under Maintenance' instead.`,
          };
        }

        // Detach any rejected or historical events before deletion
        await tx
          .update(events)
          .set({ venueId: null })
          .where(eq(events.venueId, id));

        await tx.delete(venues).where(eq(venues.id, id));
        return { ok: true as const };
      });
    });

    if (!deleteResult.ok) {
      return NextResponse.json(
        { error: deleteResult.error },
        { status: deleteResult.status }
      );
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: unknown) {
    console.error("[DELETE /api/admin/venues/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to delete venue" }, { status: 500 });
  }
}
