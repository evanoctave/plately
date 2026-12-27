// =============================================================================
// useToast — One-line confirmations ("Logged · Chicken breast, 320 kcal")
// =============================================================================
// A single global toast slot. Showing a new toast replaces the current one.
// Pure store: the visual lives in `components/Toast.tsx`, mounted once at the
// app root. Keeps no React imports so it's trivially testable.
//
//   showToast({ title: 'Logged', detail: 'Greek yogurt · 130 kcal', action: { label: 'Undo', onPress } })

import { create } from 'zustand';

export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastPayload {
  title: string;
  detail?: string;
  action?: ToastAction;
  /** Icon name from Ionicons. Defaults to a checkmark. */
  icon?: string;
  /** Auto-dismiss delay in ms. Defaults to 2800 (4000 with an action). */
  duration?: number;
}

export interface Toast extends ToastPayload {
  id: number;
}

interface ToastState {
  current: Toast | null;
  show: (payload: ToastPayload) => void;
  dismiss: (id?: number) => void;
}

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | null = null;

export const useToast = create<ToastState>((set, get) => ({
  current: null,
  show: (payload) => {
    const id = nextId++;
    if (timer) clearTimeout(timer);
    set({ current: { id, ...payload } });
    const duration = payload.duration ?? (payload.action ? 4000 : 2800);
    timer = setTimeout(() => {
      if (get().current?.id === id) set({ current: null });
    }, duration);
  },
  dismiss: (id) => {
    const cur = get().current;
    if (!cur) return;
    if (id !== undefined && cur.id !== id) return;
    if (timer) clearTimeout(timer);
    timer = null;
    set({ current: null });
  },
}));

/** Imperative helper for non-component call sites. */
export function showToast(payload: ToastPayload): void {
  useToast.getState().show(payload);
}
