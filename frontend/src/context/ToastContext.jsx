/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, X, ShieldCheck } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'success', duration = 4000) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 6);
    const newToast = { id, message, type };

    setToasts((prev) => [...prev, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
    return id;
  }, [removeToast]);

  const toast = {
    success: (msg, duration) => showToast(msg, 'success', duration),
    error: (msg, duration) => showToast(msg, 'error', duration),
    info: (msg, duration) => showToast(msg, 'info', duration),
    warning: (msg, duration) => showToast(msg, 'warning', duration),
  };

  return (
    <ToastContext.Provider value={{ showToast, removeToast, toast }}>
      {children}
      {/* Top-Right Floating Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm sm:max-w-md w-full px-4 pointer-events-none"
      >
        {toasts.map((item) => {
          const isSuccess = item.type === 'success';
          const isError = item.type === 'error';
          const isWarning = item.type === 'warning';

          return (
            <div
              key={item.id}
              role="alert"
              className={`pointer-events-auto transform transition-all duration-300 ease-out flex items-start gap-3 p-3.5 rounded-xl backdrop-blur-md shadow-2xl border ${
                isError
                  ? 'bg-zinc-950/95 dark:bg-zinc-950/95 border-rose-500/50 text-zinc-100 shadow-rose-950/20'
                  : isWarning
                  ? 'bg-zinc-950/95 dark:bg-zinc-950/95 border-amber-500/50 text-zinc-100 shadow-amber-950/20'
                  : 'bg-zinc-950/95 dark:bg-zinc-950/95 border-amber-500/40 text-zinc-100 shadow-amber-950/30'
              }`}
            >
              <div className="shrink-0 mt-0.5">
                {isError ? (
                  <AlertTriangle className="h-5 w-5 text-rose-400" />
                ) : isWarning ? (
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                ) : isSuccess ? (
                  <div className="relative">
                    <CheckCircle2 className="h-5 w-5 text-amber-400" />
                    <span className="absolute -inset-1 rounded-full bg-amber-400/20 blur-sm pointer-events-none" />
                  </div>
                ) : (
                  <ShieldCheck className="h-5 w-5 text-amber-400" />
                )}
              </div>

              <div className="flex-1 min-w-0 pr-1">
                <p className="text-xs font-medium text-zinc-200 leading-relaxed break-words">
                  {item.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="shrink-0 text-zinc-400 hover:text-zinc-100 transition-colors p-1 -m-1 rounded-md"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
