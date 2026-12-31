import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import { extractPgErrorInfo, withDbRetry } from "@/lib/db";
import { communities, communityMembers, users, events, eventStage2Approvals } from "@/db/schema";
import { formatCommunity, formatAdminCommunity } from "@/db/adapters";
import { isValidUuid, UpdateCommunityFullSchema } from "@/lib/validations";
import { and, eq, ne, inArray, asc, desc, sql } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid community ID" }, { status: 400 });
    }

    const [[community], ficRows, memberRows, eventRows] = await withDbRetry(async (client) => {
      const leadSubquery = client
        .selectDistinctOn([communityMembers.communityId], {
          communityId: communityMembers.communityId,
          userId: communityMembers.userId,
        })
        .from(communityMembers)
        .where(
          and(
            eq(communityMembers.role, "lead"),
            eq(communityMembers.status, "active")
          )
        )
        .orderBy(communityMembers.communityId, asc(communityMembers.createdAt))
        .as("cm_lead");

      return Promise.all([
        client
          .select({
            id: communities.id,
            name: communities.name,
            slug: communities.slug,
            code: communities.code,
            scope: communities.scope,
            category: communities.category,
            description: communities.description,
            logoUrl: communities.logoUrl,
            bannerUrl: communities.bannerUrl,
            website: communities.website,
            instagram: communities.instagram,
            status: communities.status,
            createdAt: communities.createdAt,
            leadId: users.id,
            leadName: users.fullName,
            leadEmail: users.email,
            memberCount: sql<number>`COALESCE((SELECT COUNT(*)::int FROM ${communityMembers} WHERE ${communityMembers.communityId} = ${communities.id}), 0)`.mapWith(Number),
            eventCount: sql<number>`COALESCE((SELECT COUNT(*)::int FROM ${events} WHERE ${events.communityId} = ${communities.id} AND ${events.status} IN ('pending_stage2', 'pending_executive', 'published', 'pending_report_verification')), 0)`.mapWith(Number),
          })
          .from(communities)
          .leftJoin(leadSubquery, eq(leadSubquery.communityId, communities.id))
          .leftJoin(users, eq(users.id, leadSubquery.userId))
          .where(eq(communities.id, id))
          .limit(1),
        client
          .select({
            userId: users.id,
            fullName: users.fullName,
          })
          .from(communityMembers)
          .innerJoin(users, eq(users.id, communityMembers.userId))
          .where(
            and(
              eq(communityMembers.communityId, id),
              eq(communityMembers.role, "fic"),
              eq(communityMembers.status, "active")
            )
          ),
        client
          .select({
            id: communityMembers.id,
            userId: communityMembers.userId,
            role: communityMembers.role,
            status: communityMembers.status,
            fullName: users.fullName,
            email: users.email,
            designation: users.designation,
          })
          .from(communityMembers)
          .innerJoin(users, eq(users.id, communityMembers.userId))
          .where(eq(communityMembers.communityId, id))
          .orderBy(asc(communityMembers.role), asc(users.fullName))
          .limit(31),
        client
          .select({
            id: events.id,
            title: events.title,
            slug: events.slug,
            category: events.category,
            startTime: events.startTime,
            endTime: events.endTime,
            locationName: events.locationName,
            status: events.status,
          })
          .from(events)
          .where(eq(events.communityId, id))
          .orderBy(desc(events.startTime))
          .limit(15),
      ]);
    });

    if (!community) {
      return NextResponse.json({ error: "Community not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      community: formatAdminCommunity({
        ...community,
        ficIds: ficRows.map((t) => t.userId),
        ficNames: ficRows.map((t) => t.fullName),
      }),
      members: memberRows.slice(0, 30).map((m) => ({
        id: m.id,
        user_id: m.userId,
        role: m.role,
        status: m.status,
        full_name: m.fullName,
        email: m.email,
        designation: m.designation ?? null,
      })),
      hasMoreMembers: memberRows.length > 30,
      events: eventRows.map((e) => ({
        id: e.id,
        title: e.title,
        slug: e.slug,
        category: e.category,
        start_time: e.startTime.toISOString(),
        end_time: e.endTime.toISOString(),
        location_name: e.locationName,
        status: e.status,
      })),
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/admin/communities/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to load community" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Invalid community ID" }, { status: 400 });
    }
    const body = await request.json().catch(() => null);
    const parsed = UpdateCommunityFullSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid community data" },
        { status: 400 }
      );
    }

    const [currentComm] = await withDbRetry((client) =>
      client.select().from(communities).where(eq(communities.id, id)).limit(1)
    );

    if (!currentComm) {
      return NextResponse.json({ error: "Community not found" }, { status: 404 });
    }

    const {
      name,
      slug,
      code,
      scope,
      category,
      description,
      logoUrl,
      website,
      instagram,
      leadUserId,
      ficUserIds,
      status,
    } = parsed.data;
    const normalizedSlug = slug ? slug.trim().toLowerCase() : undefined;
    const normalizedCode = code ? code.trim().toUpperCase() : undefined;

    if (normalizedSlug && normalizedSlug !== currentComm.slug) {
      const slugCollision = await withDbRetry((client) =>
        client
          .select({ id: communities.id })
          .from(communities)
          .where(and(eq(communities.slug, normalizedSlug), ne(communities.id, id)))
          .limit(1)
      );
      if (slugCollision.length > 0) {
        return NextResponse.json(
          { error: `Slug '${normalizedSlug}' is already taken by another community.` },
          { status: 400 }
        );
      }
    }

    if (leadUserId && leadUserId.trim().length > 0) {
      const [leadUserCheck] = await withDbRetry((client) =>
        client
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.id, leadUserId), eq(users.role, "lead"), eq(users.isActive, true)))
          .limit(1)
      );
      if (!leadUserCheck) {
        return NextResponse.json(
          { error: "Assigned lead user must exist, be active, and hold a Student Lead account." },
          { status: 400 }
        );
      }
    }

    if (ficUserIds && ficUserIds.length > 0) {
      const candidateFics = [...new Set(ficUserIds.filter(Boolean))];
      if (candidateFics.length > 0) {
        const validFics = await withDbRetry((client) =>
          client
            .select({ id: users.id })
            .from(users)
            .where(
              and(
                inArray(users.id, candidateFics),
                eq(users.isActive, true),
                inArray(users.role, ["fic", "staff", "hod"])
              )
            )
        );
        if (validFics.length !== candidateFics.length) {
          return NextResponse.json(
            { error: "One or more assigned FIC users must exist, be active, and hold a faculty role (FIC, Staff, or HOD)." },
            { status: 400 }
          );
        }
      }
    }

    const updatedCommunity = await withDbRetry(async (client) => {
      return await client.transaction(async (tx) => {
        await tx
          .select({ id: communities.id })
          .from(communities)
          .where(eq(communities.id, id))
          .for("update");

        const updateData: Partial<typeof communities.$inferInsert> = {};

        if (name !== undefined) updateData.name = name.trim();
        if (normalizedSlug !== undefined) updateData.slug = normalizedSlug;
        if (normalizedCode !== undefined) updateData.code = normalizedCode;
        if (scope !== undefined) updateData.scope = scope;
        if (category !== undefined) updateData.category = category;
        if (description !== undefined) updateData.description = description?.trim() || null;
        if (logoUrl !== undefined) updateData.logoUrl = logoUrl?.trim() || null;
        if (website !== undefined) updateData.website = website?.trim() || null;
        if (instagram !== undefined) updateData.instagram = instagram?.trim() || null;
        if (status !== undefined) updateData.status = status;

        let comm = currentComm;
        if (Object.keys(updateData).length > 0) {
          const [updated] = await tx
            .update(communities)
            .set(updateData)
            .where(eq(communities.id, id))
            .returning();
          comm = updated;
        }

        if (leadUserId !== undefined) {
          if (!leadUserId || leadUserId.trim().length === 0) {
            await tx
              .delete(communityMembers)
              .where(and(eq(communityMembers.communityId, id), eq(communityMembers.role, "lead")));
          } else {
            await tx
              .delete(communityMembers)
              .where(
                and(
                  eq(communityMembers.communityId, id),
                  eq(communityMembers.role, "lead"),
                  ne(communityMembers.userId, leadUserId.trim())
                )
              );

            await tx
              .insert(communityMembers)
              .values({
                communityId: id,
                userId: leadUserId.trim(),
                role: "lead",
                status: "active",
              })
              .onConflictDoUpdate({
                target: [communityMembers.communityId, communityMembers.userId],
                set: { role: "lead", status: "active" },
              });
          }
        }

        if (ficUserIds !== undefined) {
          let effectiveLeadId: string | null =
            leadUserId !== undefined ? leadUserId?.trim() || null : null;

          if (leadUserId === undefined) {
            const [existingLead] = await tx
              .select({ userId: communityMembers.userId })
              .from(communityMembers)
              .where(
                and(eq(communityMembers.communityId, id), eq(communityMembers.role, "lead"))
              )
              .limit(1);
            effectiveLeadId = existingLead?.userId ?? null;
          }

          await tx
            .delete(communityMembers)
            .where(and(eq(communityMembers.communityId, id), eq(communityMembers.role, "fic")));

          const uniqueFics = [
            ...new Set(ficUserIds.filter((uid) => uid && uid !== effectiveLeadId)),
          ];
          if (uniqueFics.length > 0) {
            await tx
              .insert(communityMembers)
              .values(
                uniqueFics.map((ficId) => ({
                  communityId: id,
                  userId: ficId,
                  role: "fic",
                  status: "active",
                }))
              )
              .onConflictDoUpdate({
                target: [communityMembers.communityId, communityMembers.userId],
                set: { role: "fic", status: "active" },
              });
          }
        }

        return comm;
      });
    });

    return NextResponse.json({ success: true, community: formatCommunity(updatedCommunity) });
  } catch (err: unknown) {
    if (extractPgErrorInfo(err).code === "23505") {
      return NextResponse.json(
        { error: "A community with this slug or reference code already exists." },
        { status: 400 }
      );
    }
    console.error("[PATCH /api/admin/communities/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to update community" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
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
      return NextResponse.json({ error: "Invalid community ID" }, { status: 400 });
    }

    const result = await withDbRetry(async (client) => {
      return await client.transaction(async (tx) => {
        const [comm] = await tx
          .select({ id: communities.id })
          .from(communities)
          .where(eq(communities.id, id))
          .for("update");

        if (!comm) {
          return { status: 404, error: "Community not found" } as const;
        }

        const [eventCountRow] = await tx
          .select({ count: sql<number>`COUNT(*)::int`.mapWith(Number) })
          .from(events)
          .where(eq(events.communityId, id));
        const eventCount = Number(eventCountRow?.count ?? 0);

        if (eventCount > 0) {
          return {
            status: 400,
            error: `Cannot delete community: ${eventCount} event(s) reference this community.`,
          } as const;
        }

        const [stage2CountRow] = await tx
          .select({ count: sql<number>`COUNT(*)::int`.mapWith(Number) })
          .from(eventStage2Approvals)
          .where(eq(eventStage2Approvals.communityId, id));
        const stage2Count = Number(stage2CountRow?.count ?? 0);

        if (stage2Count > 0) {
          return {
            status: 400,
            error: `Cannot delete community: ${stage2Count} co-host approval record(s) reference this community.`,
          } as const;
        }

        await tx.delete(communityMembers).where(eq(communityMembers.communityId, id));
        await tx.delete(communities).where(eq(communities.id, id));

        return { status: 200, success: true } as const;
      });
    });

    if (result.status !== 200) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: unknown) {
    console.error("[DELETE /api/admin/communities/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to delete community" }, { status: 500 });
  }
}
