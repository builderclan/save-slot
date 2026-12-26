import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";

export async function GET() {
  const session = await getCurrentUser();
  if (!session) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: session.userId,
      email: session.email,
      fullName: session.profile.full_name,
      role: session.profile.role,
      designation: session.profile.designation ?? null,
      departmentId: session.profile.department_id ?? null,
      avatarUrl: session.profile.avatar_url ?? null,
      isAdmin: session.isAdmin,
      isPrincipal: session.isPrincipal,
      isVicePrincipal: session.isVicePrincipal,
      isHod: session.isHod,
      isActingHod: session.isActingHod,
      isFic: session.isFic,
      isStaff: session.isStaff,
      isLead: session.isLead,
      leadCommunities: session.leadCommunities,
      ficCommunities: session.ficCommunities,
      hodDepartments: session.hodDepartments,
      teamDepartments: session.teamDepartments ?? [],
    },
  }, { headers: PRIVATE_NO_STORE_HEADERS });
}
