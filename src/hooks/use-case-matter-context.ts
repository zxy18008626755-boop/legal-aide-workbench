import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import {
  isCaseWorkspacePath,
  readMatterId,
  readMatterIdForLocation,
  replaceMatterIdInCurrentUrl,
  resolveMatterContext,
} from "@/lib/case-context";
import { recordRecentMatterVisit } from "@/lib/recent-matters";

export function useCaseMatterContext<T extends { id: string }>({
  allMatters,
  eligibleMatters,
  loading,
}: {
  allMatters: T[];
  eligibleMatters: T[];
  loading: boolean;
}) {
  const location = useRouterState({ select: (state) => state.location });
  const isActiveCaseWorkspace = isCaseWorkspacePath(location.pathname);
  const searchStr = location.searchStr;
  const readLocationMatterId = useCallback(
    () =>
      typeof window === "undefined"
        ? readMatterId(searchStr)
        : readMatterIdForLocation(searchStr, window.location.href),
    [searchStr],
  );
  const [requestedMatterId, setRequestedMatterId] = useState(readLocationMatterId);
  const resolution = useMemo(
    () =>
      resolveMatterContext(
        requestedMatterId,
        allMatters.map((item) => item.id),
        eligibleMatters.map((item) => item.id),
      ),
    [allMatters, eligibleMatters, requestedMatterId],
  );

  useEffect(() => {
    if (!isActiveCaseWorkspace || loading || !resolution.shouldReplaceUrl) return;
    replaceMatterIdInCurrentUrl(resolution.matterId);
    setRequestedMatterId(resolution.matterId ?? "");
  }, [isActiveCaseWorkspace, loading, resolution.matterId, resolution.shouldReplaceUrl]);

  useEffect(() => {
    if (loading || !isActiveCaseWorkspace || resolution.status !== "selected") return;
    recordRecentMatterVisit(resolution.matterId);
  }, [isActiveCaseWorkspace, loading, resolution.matterId, resolution.status]);

  useEffect(() => {
    if (!isActiveCaseWorkspace) return;
    setRequestedMatterId(readLocationMatterId());
  }, [isActiveCaseWorkspace, readLocationMatterId]);

  const selectMatter = (matterId: string) => {
    if (!isActiveCaseWorkspace || !eligibleMatters.some((item) => item.id === matterId)) return;
    setRequestedMatterId(matterId);
    replaceMatterIdInCurrentUrl(matterId);
  };

  return {
    resolution,
    selectedMatter:
      resolution.status === "selected"
        ? (eligibleMatters.find((item) => item.id === resolution.matterId) ?? null)
        : null,
    selectMatter,
  };
}
