import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { IconButton } from './controls.tsx';
import { cx } from './cx.ts';

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
}
/** Native dialog: the browser provides focus trapping, Escape and inert background. */
function Modal({ open, onClose, title, closeLabel, children, className }: OverlayProps & { className: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      // React passes the event up, so a dialog inside this one must not close both.
      onClose={(e) => e.target === ref.current && onClose()}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className={className}
    >
      {open && (
        <div className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id={id} className="text-2xl">
              {title}
            </h2>
            <IconButton label={closeLabel} onClick={() => ref.current!.close()}>
              <X />
            </IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
export const Dialog = (p: OverlayProps) => (
  <Modal
    {...p}
    className="m-auto max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] overflow-auto rounded-tile bg-surface p-0 shadow-float open:animate-pop"
  />
);
/** Bottom sheet on phones, side panel on wide screens. */
export const Drawer = (p: OverlayProps) => (
  <Modal
    {...p}
    className="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-auto rounded-t-tile bg-surface p-0 shadow-float open:animate-rise md:ms-auto md:mt-0 md:h-dvh md:max-h-none md:w-96 md:rounded-none"
  />
);

/** Disclosure menu. Items are ordinary buttons and links, so Tab works as expected. */
export function Menu({
  label,
  trigger,
  children,
  className,
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !root.current!.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current!.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cx('inline-flex min-h-11 items-center gap-2 rounded-xl px-2 hover:bg-sunken', className)}
      >
        {trigger}
      </button>
      {open && (
        <div
          onClick={(e) => (e.target as HTMLElement).closest('a,button') && setOpen(false)}
          className="absolute end-0 top-full z-30 mt-2 grid min-w-56 animate-pop gap-0.5 rounded-tile border-2 border-line bg-surface p-2 shadow-float"
        >
          {children}
        </div>
      )}
    </div>
  );
}
export const menuItemClass =
  'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start font-medium hover:bg-sunken [&_svg]:size-5';

type ToastTone = 'good' | 'bad';
const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);
export function Toaster({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; text: string; tone: ToastTone }[]>([]);
  const next = useRef(0);
  const push = useCallback((text: string, tone: ToastTone = 'good') => {
    const id = next.current++;
    setItems((x) => [...x.filter((i) => i.text !== text).slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 5000);
  }, []);
  const value = useMemo(() => push, [push]);
  return (
    <ToastContext value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 grid justify-items-center gap-2"
      >
        {items.map((i) => (
          <div
            key={i.id}
            className="flex max-w-md animate-rise items-center gap-3 rounded-2xl bg-ink px-4 py-3 font-medium text-bg shadow-float"
          >
            {i.tone === 'bad' ? (
              <CircleAlert className="size-5 shrink-0" aria-hidden />
            ) : (
              <CircleCheck className="size-5 shrink-0" aria-hidden />
            )}
            {i.text}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
