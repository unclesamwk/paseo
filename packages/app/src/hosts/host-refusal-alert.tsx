import { useCallback, useMemo } from "react";
import { useRouter, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import type { DaemonHelloRejection } from "@getpaseo/client/internal/daemon-client";
import { Alert as InlineAlert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getIsElectron, isWeb } from "@/constants/platform";
import { useAddHost } from "@/hosts/add-host";
import { openHostRefusalSheet } from "@/hosts/host-refusal-sheet-state";
import {
  getHostRefusalActionLabel,
  resolveHostRefusal,
  type HostRefusalAction,
} from "@/hosts/host-refusal";
import { HostRefusalBody, HostRefusalInlineAlert } from "@/hosts/host-refusal-body";
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import { buildSettingsSectionRoute } from "@/utils/host-routes";

export { HostRefusalBody, HostRefusalInlineAlert };

export function useHostRefusalAction(serverId: string): (action: HostRefusalAction) => void {
  const router = useRouter();
  const openPairLink = useAddHost({ method: "link" });
  const openScanQr = useAddHost({ method: "scan" });

  return useCallback(
    (action: HostRefusalAction) => {
      switch (action.kind) {
        case "enter_password":
          if (serverId) openHostRefusalSheet(serverId);
          return;
        case "pair_link":
          openPairLink();
          return;
        case "scan_qr":
          openScanQr();
          return;
        case "update_app":
          router.push(buildSettingsSectionRoute("about") as Href);
          return;
        case "retry":
          if (serverId) {
            void getHostRuntimeStore().runProbeCycleNow(serverId, { clearRefusals: true });
          }
          return;
      }
    },
    [openPairLink, openScanQr, router, serverId],
  );
}

export function HostRefusalAlert({
  serverId,
  hostName,
  rejection,
  testID,
}: {
  serverId: string;
  hostName: string;
  rejection: DaemonHelloRejection;
  testID?: string;
}) {
  const { t } = useTranslation();
  const runAction = useHostRefusalAction(serverId);
  const presentation = useMemo(
    () =>
      resolveHostRefusal({
        rejection,
        hostName,
        t,
        canUpdateApp: getIsElectron(),
        canScanQr: !isWeb,
      }),
    [hostName, rejection, t],
  );

  const handlePrimary = useCallback(() => {
    runAction(presentation.primaryAction);
  }, [presentation.primaryAction, runAction]);

  const handleSecondary = useCallback(() => {
    if (presentation.secondaryAction) {
      runAction(presentation.secondaryAction);
    }
  }, [presentation.secondaryAction, runAction]);

  const description = useMemo(
    () =>
      presentation.description || presentation.hostMessage ? (
        <HostRefusalBody presentation={presentation} numberOfLines={3} testIDPrefix={testID} />
      ) : undefined,
    [presentation, testID],
  );

  return (
    <InlineAlert
      size="sm"
      variant="error"
      title={presentation.title}
      description={description}
      testID={testID}
    >
      <Button
        size="sm"
        variant="default"
        onPress={handlePrimary}
        testID={testID ? `${testID}-primary-action` : undefined}
      >
        {getHostRefusalActionLabel(presentation.primaryAction, t)}
      </Button>
      {presentation.secondaryAction ? (
        <Button
          size="sm"
          variant="outline"
          onPress={handleSecondary}
          testID={testID ? `${testID}-secondary-action` : undefined}
        >
          {getHostRefusalActionLabel(presentation.secondaryAction, t)}
        </Button>
      ) : null}
    </InlineAlert>
  );
}
