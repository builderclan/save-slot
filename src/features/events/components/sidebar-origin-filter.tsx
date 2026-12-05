"use client";

import type { Department } from "@/types/database";
import { Select } from "@/components/ui/select";

export type NoticeBoardOriginFilter =
  | "all"
  | "college"
  | "department"
  | "community_internal"
  | "community_external";

const ORIGIN_OPTIONS: Array<{ value: NoticeBoardOriginFilter; label: string }> = [
  { value: "all", label: "All Origins" },
  { value: "college", label: "College" },
  { value: "department", label: "Department" },
  { value: "community_internal", label: "Community · Internal" },
  { value: "community_external", label: "Community · External" },
];

interface SidebarOriginFilterProps {
  selectedOrigin: NoticeBoardOriginFilter;
  onChangeOrigin: (origin: NoticeBoardOriginFilter) => void;
  selectedDepartmentId: string;
  onChangeDepartmentId: (departmentId: string) => void;
  departments: Department[];
  idPrefix?: string;
}

export function SidebarOriginFilter({
  selectedOrigin,
  onChangeOrigin,
  selectedDepartmentId,
  onChangeDepartmentId,
  departments,
  idPrefix = "sidebar",
}: SidebarOriginFilterProps) {
  const departmentOptions = [
    { value: "all", label: "All Depts" },
    ...departments.map((dept) => ({
      value: dept.id,
      label: `${dept.code} — ${dept.name}`,
    })),
  ];

  return (
    <div className={departments.length > 0 ? "grid grid-cols-2 gap-2" : "w-full"}>
      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-origin-filter`}
          className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block mb-1.5 px-0.5 truncate"
        >
          Host Origin
        </label>
        <Select
          id={`${idPrefix}-origin-filter`}
          size="sm"
          ariaLabel="Host Origin"
          value={selectedOrigin}
          onChange={onChangeOrigin}
          options={ORIGIN_OPTIONS}
        />
      </div>

      {departments.length > 0 && (
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-department-filter`}
            className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider block mb-1.5 px-0.5 truncate"
          >
            Department
          </label>
          <Select
            id={`${idPrefix}-department-filter`}
            size="sm"
            ariaLabel="Department"
            value={selectedDepartmentId}
            onChange={onChangeDepartmentId}
            options={departmentOptions}
          />
        </div>
      )}
    </div>
  );
}
