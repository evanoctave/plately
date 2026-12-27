import { showToast, useToast } from '../useToast';

describe('useToast', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useToast.getState().dismiss();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows a toast and auto-dismisses after the default delay', () => {
    showToast({ title: 'Logged' });
    expect(useToast.getState().current?.title).toBe('Logged');
    jest.advanceTimersByTime(2799);
    expect(useToast.getState().current).not.toBeNull();
    jest.advanceTimersByTime(1);
    expect(useToast.getState().current).toBeNull();
  });

  it('holds longer when an action is attached', () => {
    showToast({ title: 'Logged', action: { label: 'Undo', onPress: () => undefined } });
    jest.advanceTimersByTime(3000);
    expect(useToast.getState().current).not.toBeNull();
    jest.advanceTimersByTime(1000);
    expect(useToast.getState().current).toBeNull();
  });

  it('replaces the current toast and restarts the timer', () => {
    showToast({ title: 'First' });
    jest.advanceTimersByTime(2000);
    showToast({ title: 'Second' });
    jest.advanceTimersByTime(2000);
    expect(useToast.getState().current?.title).toBe('Second');
    jest.advanceTimersByTime(800);
    expect(useToast.getState().current).toBeNull();
  });

  it('dismiss with a stale id does nothing', () => {
    showToast({ title: 'First' });
    const first = useToast.getState().current!.id;
    showToast({ title: 'Second' });
    useToast.getState().dismiss(first);
    expect(useToast.getState().current?.title).toBe('Second');
  });
});
