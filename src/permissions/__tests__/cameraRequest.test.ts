import { cameraPermissionAction } from '../cameraRequest';

describe('cameraPermissionAction', () => {
  it('allows a retry when another native request is available', () => {
    expect(cameraPermissionAction(true)).toBe('Try again');
  });

  it('sends users to Settings when the system cannot ask again', () => {
    expect(cameraPermissionAction(false)).toBe('Open Settings');
  });
});
