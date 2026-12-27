import { cameraPermissionAction } from '../cameraRequest';

describe('cameraPermissionAction', () => {
  it('continues to the system prompt while iOS can still ask', () => {
    expect(cameraPermissionAction(true)).toEqual({ kind: 'request', label: 'Continue' });
  });

  it('sends a previously denied user to Settings instead of re-requesting', () => {
    expect(cameraPermissionAction(false)).toEqual({ kind: 'settings', label: 'Open Settings' });
  });
});
