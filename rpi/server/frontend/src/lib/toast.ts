import { createStore } from './store';

export type ToastTone = 'good' | 'warning' | 'critical' | 'neutral';

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

const TOAST_MS = 4000;

export const toasts = createStore<readonly Toast[]>([]);

let lastId = 0;

export function dismissToast(id: number): void {
  toasts.set(toasts.get().filter((toast) => toast.id !== id));
}

export function showToast(message: string, tone: ToastTone = 'good'): void {
  lastId += 1;
  const id = lastId;
  toasts.set([...toasts.get(), { id, message, tone }]);
  window.setTimeout(() => dismissToast(id), TOAST_MS);
}
