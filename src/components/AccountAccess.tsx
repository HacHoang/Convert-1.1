import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, LogIn, UserPlus, X } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

type Mode = 'choose' | 'register' | 'login';

export function AccountAccess({ onCredential }: { onCredential: (credential: string, csrf: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('choose');
  const [accepted, setAccepted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    if (open) dialogRef.current?.querySelector<HTMLElement>('[data-auth-focus]')?.focus();
  }, [open, mode]);

  const close = () => {
    setOpen(false);
    setMode('choose');
    setAccepted(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const complete = async (credential: string, csrf: string) => {
    if (mode === 'register' && !accepted) throw new Error('Vui lòng đồng ý với Điều khoản và Chính sách bảo mật.');
    await onCredential(credential, csrf);
    close();
  };

  return <>
    <button
      ref={triggerRef}
      type="button"
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-sm font-semibold text-main transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onClick={() => setOpen(true)}
    >
      <LogIn size={17} aria-hidden="true" />
      Đăng ký / Đăng nhập
    </button>
    {open && createPortal(<dialog
      ref={dialogRef}
      aria-labelledby="account-access-title"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-main shadow-2xl backdrop:bg-black/60"
      onClose={close}
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); close(); } }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
      }}
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Tài khoản Hermes</p>
            <h2 id="account-access-title" className="mt-1 text-xl font-semibold">{mode === 'choose' ? 'Bắt đầu với Hermes' : mode === 'register' ? 'Đăng ký tài khoản' : 'Đăng nhập'}</h2>
          </div>
          <button type="button" aria-label="Đóng" onClick={close} className="grid min-h-11 min-w-11 place-items-center rounded-lg text-muted hover:bg-raised hover:text-main focus-visible:outline-2 focus-visible:outline-accent"><X size={19} /></button>
        </div>

        {mode === 'choose' ? <div className="space-y-3">
          <p className="text-sm leading-relaxed text-muted">Chọn cách tiếp tục. Hermes chỉ dùng tài khoản Google, không cần tạo mật khẩu mới.</p>
          <button data-auth-focus type="button" onClick={() => setMode('register')} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-raised px-4 text-left font-semibold hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"><UserPlus size={19} className="text-accent" aria-hidden="true" />Đăng ký tài khoản</button>
          <button type="button" onClick={() => setMode('login')} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-raised px-4 text-left font-semibold hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"><LogIn size={19} className="text-accent" aria-hidden="true" />Đăng nhập</button>
        </div> : <div className="space-y-4">
          <button data-auth-focus type="button" onClick={() => { setMode('choose'); setAccepted(false); }} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-main focus-visible:outline-2 focus-visible:outline-accent"><ArrowLeft size={16} aria-hidden="true" />Quay lại</button>
          <p className="text-sm leading-relaxed text-muted">{mode === 'register' ? 'Dùng tài khoản Google của bạn để bắt đầu. Truyện và từ điển vẫn được lưu trên thiết bị này.' : 'Tiếp tục bằng tài khoản Google của bạn.'}</p>
          {mode === 'register' && <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-raised/50 p-3 text-sm leading-relaxed">
            <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-cyan-600" />
            <span>Tôi đã đọc và đồng ý với <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-2">Điều khoản sử dụng</a> và <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-2">Chính sách bảo mật</a>.</span>
          </label>}
          {mode === 'register' && !accepted ? <p className="rounded-lg bg-raised p-3 text-sm text-muted" role="status">Đánh dấu đồng ý để tiếp tục với Google.</p> : <GoogleSignInButton key={mode} onCredential={complete} />}
          {mode === 'login' && <p className="text-xs text-muted">Chưa từng dùng Hermes? <button type="button" onClick={() => setMode('register')} className="font-semibold text-accent underline underline-offset-2">Đăng ký tài khoản</button></p>}
        </div>}
      </div>
    </dialog>, document.body)}
  </>;
}
