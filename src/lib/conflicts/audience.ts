import type { EventAudience, StudentYear } from "@/types/database";

export const STUDENT_YEAR_OPTIONS: StudentYear[] = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Postgraduate",
];

export const ALL_CAMPUS_AUDIENCE: EventAudience = {
  departments: [],
  students: true,
  studentYears: [],
  faculty: true,
  staff: true,
};

export const DEFAULT_STUDENT_AUDIENCE: EventAudience = {
  departments: [],
  students: true,
  studentYears: [],
  faculty: false,
  staff: false,
};

const LEGACY_STUDENT_YEARS = new Set([
  ...STUDENT_YEAR_OPTIONS,
  "Final Year",
]);

export function legacyAudienceToSelection(
  targetAudience?: string[] | null,
  originType?: string | null,
): EventAudience {
  if (originType === "college") {
    return ALL_CAMPUS_AUDIENCE;
  }

  const entries = targetAudience?.length ? targetAudience : ["All Students"];
  const years = entries.filter(
    (entry): entry is StudentYear | "Final Year" =>
      LEGACY_STUDENT_YEARS.has(entry),
  );
  const departments = entries.filter(
    (entry) =>
      /^[A-Z0-9-]{2,20}$/.test(entry) &&
      entry !== "All Students" &&
      entry !== "Faculty" &&
      entry !== "Staff",
  );
  const hasLegacyFacultyAndStaff = entries.includes("Faculty & Staff");
  const students =
    entries.includes("All Students") ||
    years.length > 0 ||
    departments.length > 0 ||
    (!hasLegacyFacultyAndStaff &&
      !entries.includes("Faculty") &&
      !entries.includes("Staff"));

  return {
    departments: Array.from(new Set(departments)),
    students,
    studentYears: Array.from(
      new Set(
        years.map((year) => (year === "Final Year" ? "4th Year" : year)),
      ),
    ),
    faculty: hasLegacyFacultyAndStaff || entries.includes("Faculty"),
    staff: hasLegacyFacultyAndStaff || entries.includes("Staff"),
  };
}

export function resolveEventAudience(params: {
  audience?: EventAudience;
  targetAudience?: string[] | null;
  originType?: string | null;
}): EventAudience {
  return (
    params.audience ??
    legacyAudienceToSelection(params.targetAudience, params.originType)
  );
}

export function formatAudienceLabels(audience: EventAudience): string[] {
  if (
    audience.departments.length === 0 &&
    audience.students &&
    audience.studentYears.length === 0 &&
    audience.faculty &&
    audience.staff
  ) {
    return ["All Campus"];
  }

  const labels: string[] = [];
  if (audience.departments.length === 0) {
    labels.push("All Departments");
  } else {
    labels.push(...audience.departments);
  }

  if (audience.students) {
    labels.push(
      ...(audience.studentYears.length > 0
        ? audience.studentYears.map((year) => `${year} Students`)
        : ["All Student Years"]),
    );
  }
  if (audience.faculty) labels.push("Faculty");
  if (audience.staff) labels.push("Staff");

  return labels;
}

function departmentsOverlap(a: EventAudience, b: EventAudience): boolean {
  return (
    a.departments.length === 0 ||
    b.departments.length === 0 ||
    a.departments.some((department) => b.departments.includes(department))
  );
}

function studentYearsOverlap(a: EventAudience, b: EventAudience): boolean {
  return (
    a.studentYears.length === 0 ||
    b.studentYears.length === 0 ||
    a.studentYears.some((year) => b.studentYears.includes(year))
  );
}

function resolveAudience(
  audience: EventAudience | string[] | null | undefined,
): EventAudience {
  if (Array.isArray(audience) || !audience) {
    return legacyAudienceToSelection(audience);
  }
  return audience;
}

export function doAudiencesOverlap(
  a?: EventAudience | string[] | null,
  b?: EventAudience | string[] | null,
): boolean {
  const audienceA = resolveAudience(a);
  const audienceB = resolveAudience(b);

  if (
    audienceA.students &&
    audienceB.students &&
    departmentsOverlap(audienceA, audienceB) &&
    studentYearsOverlap(audienceA, audienceB)
  ) {
    return true;
  }

  return (
    departmentsOverlap(audienceA, audienceB) &&
    ((audienceA.faculty && audienceB.faculty) ||
      (audienceA.staff && audienceB.staff))
  );
}

export function getOverlappingAudience(
  a?: EventAudience | string[] | null,
  b?: EventAudience | string[] | null,
): string[] {
  const audienceA = resolveAudience(a);
  const audienceB = resolveAudience(b);
  const overlap: string[] = [];

  const sharedDepartments =
    audienceA.departments.length === 0
      ? audienceB.departments
      : audienceB.departments.length === 0
        ? audienceA.departments
        : audienceA.departments.filter((department) =>
            audienceB.departments.includes(department),
          );
  const departmentLabel =
    sharedDepartments.length > 0
      ? sharedDepartments.join(", ")
      : "All Departments";

  if (
    audienceA.students &&
    audienceB.students &&
    departmentsOverlap(audienceA, audienceB) &&
    studentYearsOverlap(audienceA, audienceB)
  ) {
    const sharedYears =
      audienceA.studentYears.length === 0
        ? audienceB.studentYears
        : audienceB.studentYears.length === 0
          ? audienceA.studentYears
          : audienceA.studentYears.filter((year) =>
              audienceB.studentYears.includes(year),
            );
    const yearLabel = sharedYears.length > 0 ? sharedYears.join(", ") : null;
    overlap.push(
      departmentLabel === "All Departments"
        ? yearLabel
          ? `${yearLabel} Students`
          : "All Students"
        : yearLabel
          ? `${departmentLabel} ${yearLabel} Students`
          : `${departmentLabel} Students`,
    );
  }

  if (departmentsOverlap(audienceA, audienceB)) {
    if (audienceA.faculty && audienceB.faculty) {
      overlap.push(`${departmentLabel} Faculty`);
    }
    if (audienceA.staff && audienceB.staff) {
      overlap.push(`${departmentLabel} Staff`);
    }
  }

  return overlap;
}

export function getPotentiallyOverlappingCohorts(
  audience?: string[] | null,
): string[] {
  const entries = audience?.length ? audience : ["All Students"];
  if (entries.includes("All Students")) {
    return [
      "All Students",
      "1st Year",
      "2nd Year",
      "3rd Year",
      "4th Year",
      "Final Year",
      "Postgraduate",
      "Faculty",
      "Staff",
      "Faculty & Staff",
    ];
  }
  return Array.from(new Set(entries));
}
