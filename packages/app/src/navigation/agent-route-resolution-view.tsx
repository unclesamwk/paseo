import type { DaemonHelloRejection } from "@getpaseo/client/internal/daemon-client";
import { useCallback } from "react";
import { Text, View } from "react-native";
import { ArrowLeftToLine, RotateCw, Settings } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { getIsElectron, isWeb } from "@/constants/platform";
import {
  getHostRefusalActionLabel,
  resolveHostRefusal,
  type HostRefusalAction,
} from "@/hosts/host-refusal";
import { HostRefusalBody } from "@/hosts/host-refusal-alert";
import type { AgentRouteResolution } from "@/navigation/agent-route-resolution";
import { formatConnectionStatus } from "@/utils/daemons";
import type { Theme } from "@/styles/theme";

type VisibleAgentRouteResolution = Extract<
  AgentRouteResolution,
  { kind: "waitingForHost" | "fetchingAgent" | "lookupError" }
>;

const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);
const foregroundMutedColorMapping = (theme: Theme) => ({
  color: theme.colors.foregroundMuted,
});

export function AgentRouteResolutionView({
  resolution,
  hostName,
  lastHostError,
  helloRejection,
  onRetry,
  onRefusalAction,
  onManageHost,
  onBack,
}: {
  resolution: VisibleAgentRouteResolution;
  hostName: string;
  lastHostError: string | null;
  helloRejection?: DaemonHelloRejection | null;
  onRetry: () => void;
  onRefusalAction?: (action: HostRefusalAction) => void;
  onManageHost: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();

  if (resolution.kind === "fetchingAgent") {
    return (
      <View style={styles.emptyState} testID="agent-route-fetching">
        <ThemedLoadingSpinner size="small" uniProps={foregroundMutedColorMapping} />
        <View style={styles.textStack}>
          <Text style={styles.title}>
            {t("agentPanel.unavailable.preparingSession", { serverLabel: hostName })}
          </Text>
          <Text style={styles.description}>{t("agentPanel.unavailable.showSoon")}</Text>
        </View>
      </View>
    );
  }

  if (resolution.kind === "lookupError") {
    return (
      <View style={styles.emptyState} testID="agent-route-lookup-error">
        <View style={styles.textStack}>
          <Text style={styles.title}>{t("agentPanel.states.failedToLoad")}</Text>
          <Text style={styles.error}>{resolution.error}</Text>
        </View>
        <View style={styles.actions}>
          <Button variant="default" leftIcon={RotateCw} onPress={onRetry}>
            {t("common.actions.retry")}
          </Button>
          <Button variant="outline" leftIcon={ArrowLeftToLine} onPress={onBack}>
            {t("common.actions.back")}
          </Button>
        </View>
      </View>
    );
  }

  const isConnecting =
    resolution.connectionStatus === "connecting" || resolution.connectionStatus === "idle";

  if (!isConnecting && helloRejection) {
    return (
      <AgentRouteRefusalState
        hostName={hostName}
        rejection={helloRejection}
        onRetry={onRetry}
        onRefusalAction={onRefusalAction}
        onManageHost={onManageHost}
      />
    );
  }

  let title = t("workspace.route.cannotReachHost", { hostName });
  if (isConnecting) {
    title = t("agentPanel.unavailable.connecting", { serverLabel: hostName });
  } else if (resolution.connectionStatus === "offline") {
    title = t("workspace.route.hostOffline", { hostName });
  }

  return (
    <View style={styles.emptyState} testID="agent-route-waiting-for-host">
      {isConnecting ? (
        <ThemedLoadingSpinner size="small" uniProps={foregroundMutedColorMapping} />
      ) : null}
      <View style={styles.textStack}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>
          {isConnecting
            ? t("agentPanel.unavailable.showWhenOnline")
            : t("workspace.route.hostStatus", {
                status: formatConnectionStatus(resolution.connectionStatus),
              })}
        </Text>
        {lastHostError ? <Text style={styles.error}>{lastHostError}</Text> : null}
      </View>
      {!isConnecting ? (
        <View style={styles.actions}>
          <Button variant="default" leftIcon={RotateCw} onPress={onRetry}>
            {t("common.actions.retry")}
          </Button>
          <Button variant="outline" leftIcon={Settings} onPress={onManageHost}>
            {t("workspace.route.manageHost")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

function AgentRouteRefusalState({
  hostName,
  rejection,
  onRetry,
  onRefusalAction,
  onManageHost,
}: {
  hostName: string;
  rejection: DaemonHelloRejection;
  onRetry: () => void;
  onRefusalAction?: (action: HostRefusalAction) => void;
  onManageHost: () => void;
}) {
  const { t } = useTranslation();
  const presentation = resolveHostRefusal({
    rejection,
    hostName,
    t,
    canUpdateApp: getIsElectron(),
    canScanQr: !isWeb,
  });

  const handlePrimary = useCallback(() => {
    if (onRefusalAction) {
      onRefusalAction(presentation.primaryAction);
    } else if (presentation.primaryAction.kind === "retry") {
      onRetry();
    }
  }, [onRefusalAction, onRetry, presentation.primaryAction]);

  const handleSecondary = useCallback(() => {
    const secondary = presentation.secondaryAction;
    if (!secondary) return;
    if (onRefusalAction) {
      onRefusalAction(secondary);
    } else if (secondary.kind === "retry") {
      onRetry();
    }
  }, [onRefusalAction, onRetry, presentation.secondaryAction]);

  return (
    <View style={styles.emptyState} testID="agent-route-waiting-for-host">
      <View style={styles.textStack}>
        <Text style={styles.title}>{presentation.title}</Text>
        <HostRefusalBody presentation={presentation} centered testIDPrefix="agent-route-refusal" />
      </View>
      <View style={styles.actions}>
        <Button
          variant="default"
          onPress={handlePrimary}
          testID="agent-route-refusal-primary-action"
        >
          {getHostRefusalActionLabel(presentation.primaryAction, t)}
        </Button>
        {presentation.secondaryAction ? (
          <Button
            variant="outline"
            onPress={handleSecondary}
            testID="agent-route-refusal-secondary-action"
          >
            {getHostRefusalActionLabel(presentation.secondaryAction, t)}
          </Button>
        ) : null}
        <Button variant="outline" leftIcon={Settings} onPress={onManageHost}>
          {t("workspace.route.manageHost")}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[3],
    paddingHorizontal: theme.spacing[6],
  },
  textStack: {
    alignItems: "center",
    gap: theme.spacing[2],
    maxWidth: 520,
  },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.normal,
    textAlign: "center",
  },
  description: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
    textAlign: "center",
  },
  error: {
    color: theme.colors.destructive,
    fontSize: theme.fontSize.base,
    lineHeight: Math.round(theme.fontSize.base * 1.4),
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: theme.spacing[2],
  },
}));
