import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { cn } from '../utils';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

/** Optional photo for a donation: uploads immediately, shows a preview, can be removed. */
export function PhotoPicker({ value, onChange, id }: { value: string | null; onChange: (url: string | null) => void; id?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!ACCEPT.includes(file.type)) return setError('Use a JPEG, PNG or WebP photo.');
    if (file.size > MAX_BYTES) return setError('Photos must be 5 MB or smaller.');
    setBusy(true);
    try {
      const saved = await api.uploadImage(file);
      onChange(saved.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div>
      <input ref={input} id={id} type="file" accept={ACCEPT.join(',')} className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
      <AnimatePresence mode="wait" initial={false}>
        {value ? (
          <motion.div key="preview" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="relative overflow-hidden rounded-xl border border-warm-200">
            <img src={value} alt="Donation photo preview" className="h-44 w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-forest-950/60 to-transparent p-2">
              <button type="button" onClick={() => input.current?.click()} disabled={busy} className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-forest-900 hover:bg-white">
                Replace
              </button>
              <button type="button" onClick={() => onChange(null)} disabled={busy} className="flex items-center gap-1 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-white">
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key="empty"
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files?.[0]); }}
            disabled={busy}
            className={cn(
              'flex h-32 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-sm transition-colors',
              dragging ? 'border-forest-600 bg-forest-50 text-forest-800' : 'border-warm-300 text-warm-700 hover:border-forest-500 hover:bg-warm-50'
            )}
          >
            {busy ? <Loader2 className="h-6 w-6 animate-spin text-forest-700" aria-hidden /> : <ImagePlus className="h-6 w-6 text-forest-700" aria-hidden />}
            <span className="font-semibold text-forest-900">{busy ? 'Uploading…' : 'Add a photo'}</span>
            <span className="text-xs">Drag it here or click. JPEG, PNG or WebP, up to 5 MB. Location data is removed.</span>
          </motion.button>
        )}
      </AnimatePresence>
      {error && <p role="alert" className="mt-1.5 text-sm text-red-700">{error}</p>}
    </div>
  );
}
