export type CameraPermissionAction =
  | { kind: 'request'; label: 'Continue' }
  | { kind: 'settings'; label: 'Open Settings' };

/** Chooses the only valid next action for camera access. */
export function cameraPermissionAction(canAskAgain: boolean): CameraPermissionAction {
  return canAskAgain
    ? { kind: 'request', label: 'Continue' }
    : { kind: 'settings', label: 'Open Settings' };
}
