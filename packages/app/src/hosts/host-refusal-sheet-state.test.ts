import { beforeEach, describe, expect, it } from "vitest";
import type { DaemonHelloRejection } from "@getpaseo/client/internal/daemon-client";
import {
  dismissHostRefusalSheet,
  getActiveRefusalHostServerId,
  openHostRefusalSheet,
  registerActiveRefusalHost,
  resetHostRefusalSheetState,
  resolveHostRefusalSheetTarget,
  setHostRefusalSubmitting,
  useHostRefusalSheetStore,
  type HostRefusalSnapshotSummary,
} from "./host-refusal-sheet-state";

const PASSWORD_REJECTION: DaemonHelloRejection = {
  reason: "incorrect_password",
  accepts: ["password"],
};

const EMPTY_SNAPSHOT: HostRefusalSnapshotSummary = {
  rejection: null,
  episode: 0,
};

describe("host-refusal-sheet-state", () => {
  beforeEach(() => {
    resetHostRefusalSheetState();
  });

  it("auto-pops for the active host when refused and stays quiet when no host is active", () => {
    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: null,
        activeSnapshot: { rejection: PASSWORD_REJECTION, episode: 1 },
        manualOpen: null,
        manualSnapshot: EMPTY_SNAPSHOT,
        submittingServerId: null,
        submittingSnapshot: EMPTY_SNAPSHOT,
        dismissedEpisodes: {},
        hasPendingConfirmation: false,
      }),
    ).toBeNull();

    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: "srv_active",
        activeSnapshot: { rejection: PASSWORD_REJECTION, episode: 1 },
        manualOpen: null,
        manualSnapshot: EMPTY_SNAPSHOT,
        submittingServerId: null,
        submittingSnapshot: EMPTY_SNAPSHOT,
        dismissedEpisodes: {},
        hasPendingConfirmation: false,
      }),
    ).toEqual({
      serverId: "srv_active",
      rejection: PASSWORD_REJECTION,
      episode: 1,
      isManual: false,
    });
  });

  it("stays dismissed for the same refusal episode and re-pops on a new episode", () => {
    dismissHostRefusalSheet("srv_active", 1);
    const { dismissedEpisodes } = useHostRefusalSheetStore.getState();

    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: "srv_active",
        activeSnapshot: { rejection: PASSWORD_REJECTION, episode: 1 },
        manualOpen: null,
        manualSnapshot: EMPTY_SNAPSHOT,
        submittingServerId: null,
        submittingSnapshot: EMPTY_SNAPSHOT,
        dismissedEpisodes,
        hasPendingConfirmation: false,
      }),
    ).toBeNull();

    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: "srv_active",
        activeSnapshot: { rejection: PASSWORD_REJECTION, episode: 2 },
        manualOpen: null,
        manualSnapshot: EMPTY_SNAPSHOT,
        submittingServerId: null,
        submittingSnapshot: EMPTY_SNAPSHOT,
        dismissedEpisodes,
        hasPendingConfirmation: false,
      }),
    ).toEqual({
      serverId: "srv_active",
      rejection: PASSWORD_REJECTION,
      episode: 2,
      isManual: false,
    });
  });

  it("never cross-contaminates an online active host when another host has a stale manualOpen and refuses in background", () => {
    openHostRefusalSheet("srv_staging", 1);
    const state = useHostRefusalSheetStore.getState();

    // User switched to srv_local (online), and srv_staging later refused on episode 3 in background.
    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: "srv_local",
        activeSnapshot: EMPTY_SNAPSHOT,
        manualOpen: state.manualOpen,
        manualSnapshot: { rejection: PASSWORD_REJECTION, episode: 3 },
        submittingServerId: null,
        submittingSnapshot: EMPTY_SNAPSHOT,
        dismissedEpisodes: state.dismissedEpisodes,
        hasPendingConfirmation: false,
      }),
    ).toBeNull();
  });

  it("reopens a dismissed episode when opened explicitly and keeps submitting mounted across transient clears", () => {
    dismissHostRefusalSheet("srv_active", 1);
    openHostRefusalSheet("srv_active", 1);
    const state = useHostRefusalSheetStore.getState();

    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: "srv_active",
        activeSnapshot: { rejection: PASSWORD_REJECTION, episode: 1 },
        manualOpen: state.manualOpen,
        manualSnapshot: { rejection: PASSWORD_REJECTION, episode: 1 },
        submittingServerId: null,
        submittingSnapshot: EMPTY_SNAPSHOT,
        dismissedEpisodes: state.dismissedEpisodes,
        hasPendingConfirmation: false,
      }),
    ).toEqual({
      serverId: "srv_active",
      rejection: PASSWORD_REJECTION,
      episode: 1,
      isManual: true,
    });

    setHostRefusalSubmitting("srv_active");
    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: "srv_active",
        activeSnapshot: EMPTY_SNAPSHOT,
        manualOpen: null,
        manualSnapshot: EMPTY_SNAPSHOT,
        submittingServerId: "srv_active",
        submittingSnapshot: { rejection: null, episode: 1 },
        dismissedEpisodes: state.dismissedEpisodes,
        hasPendingConfirmation: false,
      }),
    ).toEqual({
      serverId: "srv_active",
      rejection: null,
      episode: 1,
      isManual: false,
    });
  });

  it("defers when a HostConfirmationSheet is active and stacks active scopes cleanly", () => {
    const unregisterFirst = registerActiveRefusalHost("srv_local");
    const unregisterSecond = registerActiveRefusalHost("srv_staging");

    expect(getActiveRefusalHostServerId(useHostRefusalSheetStore.getState().activeScopes)).toBe(
      "srv_staging",
    );

    expect(
      resolveHostRefusalSheetTarget({
        activeServerId: "srv_staging",
        activeSnapshot: { rejection: PASSWORD_REJECTION, episode: 1 },
        manualOpen: null,
        manualSnapshot: EMPTY_SNAPSHOT,
        submittingServerId: null,
        submittingSnapshot: EMPTY_SNAPSHOT,
        dismissedEpisodes: {},
        hasPendingConfirmation: true,
      }),
    ).toBeNull();

    unregisterSecond();
    expect(getActiveRefusalHostServerId(useHostRefusalSheetStore.getState().activeScopes)).toBe(
      "srv_local",
    );
    unregisterFirst();
    expect(
      getActiveRefusalHostServerId(useHostRefusalSheetStore.getState().activeScopes),
    ).toBeNull();
  });
});
