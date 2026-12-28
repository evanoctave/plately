export function cameraPermissionAction(canAskAgain: boolean): 'Try again' | 'Open Settings' {
  return canAskAgain ? 'Try again' : 'Open Settings';
}
