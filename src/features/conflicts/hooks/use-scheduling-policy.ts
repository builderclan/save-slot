"use client";

import { useEffect, useState } from "react";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";
import { DEFAULT_CAMPUS_TIMEZONE } from "@/lib/timezone";
import { conflictsApi } from "../api";

export interface ClientSchedulingPolicy {
  leadTimeEnabled: boolean;
  leadTimeDays: number;
  timezone: string;
}

const DEFAULT_CLIENT_POLICY: ClientSchedulingPolicy = {
  leadTimeEnabled: true,
  leadTimeDays: DEFAULT_LEAD_TIME_DAYS,
  timezone: DEFAULT_CAMPUS_TIMEZONE,
};

export function useSchedulingPolicy(): {
  policy: ClientSchedulingPolicy;
  loaded: boolean;
} {
  const [policy, setPolicy] = useState<ClientSchedulingPolicy>(
    DEFAULT_CLIENT_POLICY,
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    conflictsApi
      .getSchedulingPolicy()
      .then((res) => {
        if (!active || !res?.policy) return;
        setPolicy({
          leadTimeEnabled: res.policy.leadTimeEnabled ?? true,
          leadTimeDays: res.policy.leadTimeDays ?? DEFAULT_LEAD_TIME_DAYS,
          timezone: res.policy.timezone || DEFAULT_CAMPUS_TIMEZONE,
        });
      })
      .catch(() => {
        // Keep safe defaults silently if policy endpoint fails
      })
      .finally(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  return { policy, loaded };
}
