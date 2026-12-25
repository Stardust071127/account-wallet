import { useSyncExternalStore } from 'react';

export interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

let current: ToastState | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function toast(message: string, undo?: () => void) {
  clearTimeout(timer);
  current = { id: Date.now(), message, undo };
  emit();
  timer = setTimeout(dismissToast, undo ? 6000 : 2600);
}

export function dismissToast() {
  clearTimeout(timer);
  current = null;
  emit();
}

export function useToast(): ToastState | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
}
