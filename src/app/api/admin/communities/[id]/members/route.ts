import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { withDbRetry } from "@/lib/db";
import { communities, communityMembers, users } from "@/db/schema";
import { AssignCommunityMemberSchema, isValidUuid } from "@/lib/validations";
import { and, eq } from "drizzle-orm";

export async function POST(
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

    const { id: communityId } = await params;
    if (!isValidUuid(communityId)) {
      return NextResponse.json({ error: "Invalid community ID" }, { status: 400 });
    }
    const body = await request.json().catch(() => null);
    const parsed = AssignCommunityMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member payload" },
        { status: 400 }
      );
    }

    const { userId, role } = parsed.data;
    const result = await withDbRetry((client) =>
      client.transaction(async (tx) => {
        const [community] = await tx
          .select({ id: communities.id })
          .from(communities)
          .where(eq(communities.id, communityId))
          .limit(1);
        if (!community) {
          return { ok: false as const, status: 404 as const, error: "Community not found" };
        }

        const [targetUser] = await tx
          .select({ id: users.id, role: users.role, isActive: users.isActive })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        if (!targetUser) {
          return { ok: false as const, status: 404 as const, error: "User not found" };
        }
        if (targetUser.isActive === false) {
          return {
            ok: false as const,
            status: 400 as const,
            error: "Cannot assign an inactive user to a community.",
          };
        }
        if (
          targetUser.role === "admin" ||
          targetUser.role === "principal" ||
          targetUser.role === "vice_principal"
        ) {
          return {
            ok: false as const,
            status: 400 as const,
            error: "Admin and executive accounts cannot be assigned as community members.",
          };
        }

        const [member] = await tx
          .insert(communityMembers)
          .values({
            communityId,
            userId,
            role,
            status: "active",
          })
          .onConflictDoUpdate({
            target: [communityMembers.communityId, communityMembers.userId],
            set: { role, status: "active" },
          })
          .returning();

        return { ok: true as const, member };
      })
    );

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ success: true, member: result.member }, { status: 201 });
  } catch (err: unknown) {
    console.error("[POST /api/admin/communities/[id]/members] Error:", err);
    return NextResponse.json({ error: "Failed to assign community member" }, { status: 500 });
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
    if (!session.isAdmin && !session.isPrincipal) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const { id: communityId } = await params;
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");

    if (!isValidUuid(communityId)) {
      return NextResponse.json({ error: "Invalid community ID" }, { status: 400 });
    }

    if (!userId || !isValidUuid(userId)) {
      return NextResponse.json({ error: "Valid userId query parameter is required" }, { status: 400 });
    }

    await withDbRetry((client) =>
      client
        .delete(communityMembers)
        .where(
          and(
            eq(communityMembers.communityId, communityId),
            eq(communityMembers.userId, userId)
          )
        )
    );

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("[DELETE /api/admin/communities/[id]/members] Error:", err);
    return NextResponse.json({ error: "Failed to remove community member" }, { status: 500 });
  }
}
