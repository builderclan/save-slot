import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { withDbRetry } from "@/lib/db";
import {
  users,
  communities,
  communityMembers,
  departments,
  departmentMembers,
} from "@/db/schema";
import { eq, and, or, sql } from "drizzle-orm";
import { formatUser } from "@/db/adapters";
import {
  UserProfile,
  Community,
  CommunityScope,
  EventCategory,
} from "@/types/database";

export interface HodDepartmentScope {
  id: string;
  name: string;
  code: string;
  isActing: boolean;
}

export interface DepartmentTeamScope {
  id: string;
  name: string;
  code: string;
  memberRole: string;
}

export interface AuthSession {
  userId: string;
  email: string;
  profile: UserProfile;
  leadCommunities: Community[];
  ficCommunities: Community[];
  hodDepartments: HodDepartmentScope[];
  teamDepartments?: DepartmentTeamScope[];
  isAdmin: boolean;
  isPrincipal: boolean;
  isVicePrincipal: boolean;
  isHod: boolean;
  isActingHod: boolean;
  isFic: boolean;
  isStaff: boolean;
  isLead: boolean;
}

interface RawMemberCommunityRow {
  memberRole: string;
  id: string;
  name: string;
  slug: string;
  code: string;
  scope: string;
  category: string;
  description: string | null;
  logoUrl: string | null;
}

interface RawHodDepartmentRow {
  id: string;
  name: string;
  code: string;
  hodUserId: string | null;
  actingHodUserId: string | null;
  isActingHodActive: boolean;
}

interface RawDepartmentTeamRow {
  memberRole: string;
  id: string;
  name: string;
  code: string;
}

function parseJsonArray<T>(raw: unknown, fieldName: string): T[] {
  if (raw == null) {
    return [];
  }
  if (Array.isArray(raw)) {
    return raw as T[];
  }
  if (typeof raw === "string") {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error(`Expected JSON array for auth session field "${fieldName}"`);
    }
    return parsed as T[];
  }
  throw new Error(`Unexpected type for auth session field "${fieldName}"`);
}

/**
 * Resolves a user's profile and effective v1.0.0 governance roles from both
 * `users.role` and assignment tables (`departments`, `community_members`,
 * `department_members`) in a single type-safe Drizzle query using derived
 * `json_agg` subqueries joined onto the user row.
 */
export async function resolveAuthSessionForUser(
  userId: string,
  fallbackEmail?: string | null,
): Promise<AuthSession | null> {
  const [row] = await withDbRetry((client) => {
    const memberCommsSubq = client
      .select({
        memberComms: sql<unknown>`COALESCE(
          json_agg(
            json_build_object(
              'memberRole', ${communityMembers.role},
              'id', ${communities.id},
              'name', ${communities.name},
              'slug', ${communities.slug},
              'code', ${communities.code},
              'scope', ${communities.scope},
              'category', ${communities.category},
              'description', ${communities.description},
              'logoUrl', ${communities.logoUrl}
            )
            ORDER BY ${communities.name} ASC, ${communities.id} ASC
          ),
          '[]'::json
        )`.as("member_comms"),
      })
      .from(communityMembers)
      .innerJoin(communities, eq(communities.id, communityMembers.communityId))
      .where(
        and(
          eq(communityMembers.userId, userId),
          eq(communityMembers.status, "active"),
        ),
      )
      .as("member_comms_subq");

    const deptRolesSubq = client
      .select({
        deptRoles: sql<unknown>`COALESCE(
          json_agg(
            json_build_object(
              'id', ${departments.id},
              'name', ${departments.name},
              'code', ${departments.code},
              'hodUserId', ${departments.hodUserId},
              'actingHodUserId', ${departments.actingHodUserId},
              'isActingHodActive', ${departments.isActingHodActive}
            )
            ORDER BY ${departments.name} ASC, ${departments.id} ASC
          ),
          '[]'::json
        )`.as("dept_roles"),
      })
      .from(departments)
      .where(
        and(
          eq(departments.isActive, true),
          or(
            eq(departments.hodUserId, userId),
            and(
              eq(departments.isActingHodActive, true),
              eq(departments.actingHodUserId, userId),
            ),
          ),
        ),
      )
      .as("dept_roles_subq");

    const deptTeamSubq = client
      .select({
        deptTeamRows: sql<unknown>`COALESCE(
          json_agg(
            json_build_object(
              'memberRole', ${departmentMembers.role},
              'id', ${departments.id},
              'name', ${departments.name},
              'code', ${departments.code}
            )
            ORDER BY ${departments.name} ASC, ${departments.id} ASC
          ),
          '[]'::json
        )`.as("dept_team_rows"),
      })
      .from(departmentMembers)
      .innerJoin(departments, eq(departments.id, departmentMembers.departmentId))
      .where(
        and(
          eq(departmentMembers.userId, userId),
          eq(departmentMembers.status, "active"),
          eq(departments.isActive, true),
        ),
      )
      .as("dept_team_subq");

    return client
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        designation: users.designation,
        departmentId: users.departmentId,
        avatarUrl: users.avatarUrl,
        isActive: users.isActive,
        createdAt: users.createdAt,
        memberComms: memberCommsSubq.memberComms,
        deptRoles: deptRolesSubq.deptRoles,
        deptTeamRows: deptTeamSubq.deptTeamRows,
      })
      .from(users)
      .leftJoin(memberCommsSubq, sql`true`)
      .leftJoin(deptRolesSubq, sql`true`)
      .leftJoin(deptTeamSubq, sql`true`)
      .where(and(eq(users.id, userId), eq(users.isActive, true)))
      .limit(1);
  });

  if (!row || row.isActive === false) {
    return null;
  }

  const profile = formatUser(row);
  const memberComms = parseJsonArray<RawMemberCommunityRow>(
    row.memberComms,
    "memberComms",
  );
  const deptRoles = parseJsonArray<RawHodDepartmentRow>(
    row.deptRoles,
    "deptRoles",
  );
  const deptTeamRows = parseJsonArray<RawDepartmentTeamRow>(
    row.deptTeamRows,
    "deptTeamRows",
  );

  const mapCommunity = (c: RawMemberCommunityRow): Community => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    code:
      c.code ||
      c.slug
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 10)
        .toUpperCase(),
    scope: (c.scope === "external" ? "external" : "internal") as CommunityScope,
    category: (c.category as EventCategory) || "Social",
    description: c.description || undefined,
    logo_url: c.logoUrl || undefined,
  });

  const leadCommunities: Community[] = memberComms
    .filter((c) => c.memberRole === "lead")
    .map(mapCommunity);

  const ficCommunities: Community[] = memberComms
    .filter((c) => c.memberRole === "fic")
    .map(mapCommunity);

  const hodDepartments: HodDepartmentScope[] = deptRoles.map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    isActing:
      d.hodUserId !== userId &&
      d.isActingHodActive &&
      d.actingHodUserId === userId,
  }));

  const teamDepartments: DepartmentTeamScope[] = deptTeamRows.map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    memberRole: d.memberRole,
  }));

  // Strict role boundary enforcement: Admin is IT/Ops only; P/VP are Executive only
  const isAdmin = profile.role === "admin";
  const isVicePrincipal = profile.role === "vice_principal";
  const isPrincipal =
    (profile.role === "principal" || isVicePrincipal) && !isAdmin;
  const isHod =
    !isAdmin &&
    !isPrincipal &&
    (profile.role === "hod" || hodDepartments.length > 0);
  const isActingHod =
    !isAdmin && !isPrincipal && hodDepartments.some((d) => d.isActing);
  const isFic =
    !isAdmin &&
    !isPrincipal &&
    (profile.role === "fic" || ficCommunities.length > 0);
  const isStaff =
    !isAdmin &&
    !isPrincipal &&
    profile.role === "staff";
  const isLead =
    !isAdmin &&
    !isPrincipal &&
    (profile.role === "lead" || leadCommunities.length > 0);

  return {
    userId,
    email: fallbackEmail || profile.email,
    profile,
    leadCommunities,
    ficCommunities,
    hodDepartments,
    teamDepartments,
    isAdmin,
    isPrincipal,
    isVicePrincipal,
    isHod,
    isActingHod,
    isFic,
    isStaff,
    isLead,
  };
}

export function getDefaultRedirectPath(session: AuthSession | null): string {
  if (!session) return "/";
  if (session.isPrincipal || session.isVicePrincipal) return "/principal";
  if (session.isAdmin) return "/admin";
  if (session.isHod || session.isActingHod) return "/hod";
  if (session.isFic) return "/fic";
  if (session.isStaff || session.isLead) return "/lead";
  return "/";
}

export const getCurrentUser = cache(async (): Promise<AuthSession | null> => {
  try {
    const cookieStore = await cookies();
    const hasAuthCookie = cookieStore
      .getAll()
      .some(
        (c) =>
          c.name.startsWith("sb-") &&
          (c.name.includes("-auth-token") || c.name.includes("token")),
      );

    // Fast path: Unauthenticated request skips remote Supabase Auth network call
    if (!hasAuthCookie) {
      return null;
    }

    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    return await resolveAuthSessionForUser(user.id, user.email);
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      err.digest === "DYNAMIC_SERVER_USAGE"
    ) {
      throw err;
    }
    console.error("Error in getCurrentUser:", err);
    return null;
  }
});
