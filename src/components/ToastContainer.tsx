import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Link } from '../router';
import { cn } from '../utils';

const ICONS = {
  success: <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden />,
  error: <AlertCircle className="h-5 w-5 text-red-600" aria-hidden />,
  info: <Info className="h-5 w-5 text-sky-600" aria-hidden />
};

export function ToastContainer() {
  const { toasts, removeToast } = useApp();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:w-96">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.18 }}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white p-4 shadow-raised',
              toast.type === 'error' ? 'border-red-200' : 'border-warm-200'
            )}
          >
            <span className="mt-0.5 flex-none">{ICONS[toast.type]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-forest-950">
                {toast.title}
                {toast.count > 1 && (
                  <span className="ml-2 rounded-full bg-warm-100 px-1.5 py-0.5 text-xs font-semibold text-warm-700" aria-label={`${toast.count} times`}>
                    ×{toast.count}
                  </span>
                )}
              </p>
              {toast.message && <p className="mt-0.5 line-clamp-2 text-sm text-warm-700">{toast.message}</p>}
              {toast.href && (
                <Link to={toast.href} onClick={() => removeToast(toast.id)} className="mt-1 inline-block text-sm font-semibold text-forest-700 underline-offset-2 hover:underline">
                  View donation
                </Link>
              )}
            </div>
            <button onClick={() => removeToast(toast.id)} className="flex-none rounded-md p-1 text-warm-600 hover:bg-warm-100" aria-label="Dismiss notification">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
