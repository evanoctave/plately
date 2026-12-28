import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { cameraPermissionAction } from './cameraRequest';

export function useCameraRequest() {
  const [permission, requestPermission, getPermission] = useCameraPermissions({ get: false });
  const attempted = useRef(false);
  const inFlight = useRef(false);
  const [failed, setFailed] = useState(false);

  const request = useCallback(async () => {
    if (inFlight.current) return;
    attempted.current = true;
    inFlight.current = true;
    setFailed(false);
    try {
      await requestPermission();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
    }
  }, [requestPermission]);

  useEffect(() => {
    const refresh = () => {
      if (!inFlight.current) void getPermission().catch(() => setFailed(true));
    };
    refresh();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => listener.remove();
  }, [getPermission]);

  const undetermined = permission?.status === 'undetermined';
  useEffect(() => {
    if (undetermined && !attempted.current) void request();
  }, [undetermined, request]);

  const actionLabel = cameraPermissionAction(permission?.canAskAgain ?? true);
  return {
    pending: !failed && (!permission || undetermined),
    granted: permission?.granted === true,
    actionLabel,
    act: () => {
      if (actionLabel === 'Open Settings') {
        void Linking.openSettings().catch(() => undefined);
      } else {
        void request();
      }
    },
  };
}
