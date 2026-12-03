import { useEffect } from "react";
import type { DaemonHelloRejection } from "@getpaseo/client/internal/daemon-client";
import { create } from "zustand";
import { getHostRuntimeStore } from "@/runtime/host-runtime";

export interface ActiveRefusalHostScope {
  id: number;
  serverId: string;
}

export interface ManualRefusalSheetOpen {
  serverId: string;
  episode: number;
}

export interface HostRefusalSnapshotSummary {
  rejection: DaemonHelloRejection | null;
  episode: number;
}

export interface HostRefusalSheetState {
  activeScopes: ActiveRefusalHostScope[];
  manualOpen: ManualRefusalSheetOpen | null;
  submittingServerId: string | null;
  dismissedEpisodes: Record<string, number>;
}

export interface ResolveHostRefusalSheetTargetInput {
  activeServerId: string | null;
  activeSnapshot: HostRefusalSnapshotSummary;
  manualOpen: ManualRefusalSheetOpen | null;
  manualSnapshot: HostRefusalSnapshotSummary;
  submittingServerId: string | null;
  submittingSnapshot: HostRefusalSnapshotSummary;
  dismissedEpisodes: Readonly<Record<string, number>>;
  hasPendingConfirmation: boolean;
}

export interface HostRefusalSheetTarget {
  serverId: string;
  rejection: DaemonHelloRejection | null;
  episode: number;
  isManual: boolean;
}

let nextScopeId = 1;

function createInitialState(): HostRefusalSheetState {
  return {
    activeScopes: [],
    manualOpen: null,
    submittingServerId: null,
    dismissedEpisodes: {},
  };
}

export const useHostRefusalSheetStore = create<HostRefusalSheetState>(() => createInitialState());

export function getActiveRefusalHostServerId(
  activeScopes: readonly ActiveRefusalHostScope[],
): string | null {
  return activeScopes.length > 0 ? activeScopes[activeScopes.length - 1].serverId : null;
}

export function resolveHostRefusalSheetTarget(
  input: ResolveHostRefusalSheetTargetInput,
): HostRefusalSheetTarget | null {
  if (input.hasPendingConfirmation) return null;

  if (input.submittingServerId) {
    return {
      serverId: input.submittingServerId,
      rejection: input.submittingSnapshot.rejection,
      episode: input.submittingSnapshot.episode,
      isManual: input.manualOpen?.serverId === input.submittingServerId,
    };
  }

  if (
    input.manualOpen &&
    input.manualSnapshot.rejection !== null &&
    input.manualSnapshot.episode === input.manualOpen.episode
  ) {
    return {
      serverId: input.manualOpen.serverId,
      rejection: input.manualSnapshot.rejection,
      episode: input.manualSnapshot.episode,
      isManual: true,
    };
  }

  if (
    input.activeServerId &&
    input.activeSnapshot.rejection !== null &&
    input.dismissedEpisodes[input.activeServerId] !== input.activeSnapshot.episode
  ) {
    return {
      serverId: input.activeServerId,
      rejection: input.activeSnapshot.rejection,
      episode: input.activeSnapshot.episode,
      isManual: false,
    };
  }

  return null;
}

export function registerActiveRefusalHost(serverId: string): () => void {
  const normalized = serverId.trim();
  if (!normalized) return () => {};
  const id = nextScopeId++;
  useHostRefusalSheetStore.setState((state) => ({
    activeScopes: [...state.activeScopes, { id, serverId: normalized }],
  }));
  return () => {
    useHostRefusalSheetStore.setState((state) => ({
      activeScopes: state.activeScopes.filter((entry) => entry.id !== id),
    }));
  };
}

export function useActiveRefusalHost(serverId: string | null | undefined, enabled = true): void {
  const normalized = serverId?.trim() ?? "";
  useEffect(() => {
    if (!enabled || !normalized) return;
    return registerActiveRefusalHost(normalized);
  }, [enabled, normalized]);
}

export function openHostRefusalSheet(serverId: string, episode?: number): void {
  const normalized = serverId.trim();
  if (!normalized) return;
  const resolvedEpisode =
    episode ?? getHostRuntimeStore().getSnapshot(normalized)?.helloRejectionEpisode ?? 0;
  useHostRefusalSheetStore.setState((state) => {
    const nextDismissed = { ...state.dismissedEpisodes };
    delete nextDismissed[normalized];
    return {
      manualOpen: { serverId: normalized, episode: resolvedEpisode },
      dismissedEpisodes: nextDismissed,
    };
  });
}

export function dismissHostRefusalSheet(serverId: string, episode: number): void {
  const normalized = serverId.trim();
  if (!normalized) return;
  useHostRefusalSheetStore.setState((state) => ({
    manualOpen: state.manualOpen?.serverId === normalized ? null : state.manualOpen,
    submittingServerId: state.submittingServerId === normalized ? null : state.submittingServerId,
    dismissedEpisodes: {
      ...state.dismissedEpisodes,
      [normalized]: episode,
    },
  }));
}

export function setHostRefusalSubmitting(serverId: string | null): void {
  useHostRefusalSheetStore.setState({ submittingServerId: serverId });
}

export function clearManualHostRefusalOpen(serverId: string): void {
  useHostRefusalSheetStore.setState((state) =>
    state.manualOpen?.serverId === serverId ? { manualOpen: null } : state,
  );
}

export function resetHostRefusalSheetState(): void {
  nextScopeId = 1;
  useHostRefusalSheetStore.setState(createInitialState());
}
