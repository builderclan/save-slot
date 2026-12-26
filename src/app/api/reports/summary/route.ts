import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth";
import { PRIVATE_NO_STORE_HEADERS } from "@/server/http";
import {
  formatSummaryCsv,
  getSummaryRegister,
  type SummaryRegisterFilters,
} from "@/server/reports";

export async function GET(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const originParam = searchParams.get("originType");
    const scopeParam = searchParams.get("communityScope");
    const departmentIdParam = searchParams.get("departmentId") || undefined;

    if (departmentIdParam && !z.string().uuid().safeParse(departmentIdParam).success) {
      return NextResponse.json({ error: "Invalid departmentId" }, { status: 400 });
    }

    const filters: SummaryRegisterFilters = {
      academicYear: searchParams.get("academicYear") || undefined,
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      originType:
        originParam === "community" || originParam === "department" || originParam === "college"
          ? originParam
          : undefined,
      communityScope:
        scopeParam === "internal" || scopeParam === "external" ? scopeParam : undefined,
      departmentId: departmentIdParam,
      status: searchParams.get("status") || undefined,
      search: searchParams.get("search") || undefined,
    };

    const result = await getSummaryRegister(filters, session);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    if (searchParams.get("format") === "csv") {
      const csv = formatSummaryCsv(result.data.rows);
      const safeAcademicYear =
        (filters.academicYear || "all").replace(/[^a-zA-Z0-9_-]/g, "") || "all";
      const filename = `saveslot-register-${safeAcademicYear}.csv`;
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          ...PRIVATE_NO_STORE_HEADERS,
        },
      });
    }

    return NextResponse.json(result.data, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err: unknown) {
    console.error("[GET /api/reports/summary] Error:", err);
    return NextResponse.json({ error: "Failed to load summary register" }, { status: 500 });
  }
}
