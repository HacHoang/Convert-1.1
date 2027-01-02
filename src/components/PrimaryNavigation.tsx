import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, File, FileText, Home, Layers, PanelLeftClose, Settings, UserRound, X } from 'lucide-react';
import { type AppTab, useApp } from '../context/AppContext';
import { DesktopSidebarTools } from './DesktopSidebarTools';
import { AccountAccess } from './AccountAccess';

const items: Array<{ tab: AppTab; label: string; shortLabel: string; icon: typeof FileText }> = [
  { tab: 'translate', label: 'Dịch nhanh', shortLabel: 'Dịch', icon: FileText },
  { tab: 'batch', label: 'Dịch hàng loạt', shortLabel: 'Hàng loạt', icon: Layers },
  { tab: 'library', label: 'Thư viện', shortLabel: 'Thư viện', icon: BookOpen },
];

export function PrimaryNavigation({ variant }: { variant: 'desktop' | 'mobile' }) {
  const { activeTab, setActiveTab, googleAccount, loginWithGoogle } = useApp();
  const [personalOpen, setPersonalOpen] = useState(false);
  const personalTriggerRef = useRef<HTMLButtonElement>(null);
  const personalCloseRef = useRef<HTMLButtonElement>(null);
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => localStorage.getItem('hermes.desktopSidebarCollapsed') === 'true');
  const [desktopWidth, setDesktopWidth] = useState(() => {
    const stored = Number(localStorage.getItem('hermes.desktopSidebarWidth'));
    return Number.isFinite(stored) && stored >= 208 && stored <= 320 ? stored : 224;
  });
  const dragRef = useRef<{ startX: number; startWidth: number; moved: boolean } | null>(null);

  useEffect(() => {
    localStorage.setItem('hermes.desktopSidebarCollapsed', String(desktopCollapsed));
  }, [desktopCollapsed]);
  useEffect(() => {
    localStorage.setItem('hermes.desktopSidebarWidth', String(desktopWidth));
  }, [desktopWidth]);
  useEffect(() => {
    if (!personalOpen) return;
    personalCloseRef.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setPersonalOpen(false); personalTriggerRef.current?.focus(); }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [personalOpen]);
  const openPersonalPage = (tab: AppTab) => { setActiveTab(tab); setPersonalOpen(false); };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (variant !== 'desktop') return;
    event.preventDefault();
    dragRef.current = { startX: event.clientX, startWidth: desktopCollapsed ? 96 : desktopWidth, moved: false };
    const move = (moveEvent: PointerEvent) => {
      if (!dragRef.current) return;
      const delta = moveEvent.clientX - dragRef.current.startX;
      if (Math.abs(delta) > 3) dragRef.current.moved = true;
      if (!dragRef.current.moved) return;
      const nextWidth = Math.min(320, Math.max(208, dragRef.current.startWidth + delta));
      setDesktopCollapsed(false);
      setDesktopWidth(nextWidth);
    };
    const stop = () => {
      dragRef.current = null;
      document.body.classList.remove('is-resizing-sidebar');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    document.body.classList.add('is-resizing-sidebar');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop, { once: true });
  };

  const desktopStyle = variant === 'desktop'
    ? (() => {
        const width = desktopCollapsed ? 96 : desktopWidth;
        return {
          '--desktop-sidebar-width': `${width}px`,
          width,
          minWidth: width,
          maxWidth: width,
          flexBasis: width,
        } as CSSProperties;
      })()
    : undefined;

  const resizeWithKeyboard = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (desktopCollapsed) setDesktopCollapsed(false);
      else setDesktopWidth(width => Math.min(320, width + 16));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (desktopWidth <= 208) setDesktopCollapsed(true);
      else setDesktopWidth(width => Math.max(208, width - 16));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setDesktopCollapsed(true);
    } else if (event.key === 'End') {
      event.preventDefault();
      setDesktopCollapsed(false);
      setDesktopWidth(320);
    }
  };

  return <nav
    data-primary-navigation={variant}
    aria-label={variant === 'mobile' ? 'Điều hướng chính mobile' : 'Điều hướng chính desktop'}
    className={variant === 'mobile' ? 'primary-navigation-mobile' : `primary-navigation-desktop ${desktopCollapsed ? 'is-collapsed' : ''}`}
    style={desktopStyle}
  >
    {variant === 'desktop' && <div className="primary-navigation-brand">
      {desktopCollapsed
        ? <button type="button" className="primary-navigation-brand-button" aria-label="Mở rộng thanh bên" onClick={() => setDesktopCollapsed(false)}><img src="/assets/brand/hermes-wing.png" alt="" className="primary-navigation-logo" /></button>
        : <div className="primary-navigation-brand-label" aria-label="Hermes phiên bản 1.2"><img src="/assets/brand/hermes-wing.png" alt="" className="primary-navigation-logo" /><span>Hermes <small className="brand-version">1.2</small></span></div>}
      {!desktopCollapsed && <button type="button" className="primary-navigation-collapse" aria-label="Thu gọn thanh bên" onClick={() => setDesktopCollapsed(true)}><PanelLeftClose size={17} /></button>}
    </div>}
    {variant === 'desktop' && <a href="/" className="primary-navigation-home" aria-label="Trang chủ Hermes" title="Trang chủ Hermes"><Home size={19} aria-hidden="true" /><span>Trang chủ</span></a>}
    <div className="primary-navigation-items">
      {items.map(({ tab, label, shortLabel, icon: Icon }) => <button
        key={tab}
        type="button"
        aria-label={label}
        aria-current={activeTab === tab ? 'page' : undefined}
        data-nav-tab={tab}
        onClick={() => setActiveTab(tab)}
        className="primary-navigation-item"
      >
        {variant === 'mobile' && tab === 'translate' ? <File size={20} aria-hidden="true" /> : <Icon size={variant === 'mobile' ? 20 : 19} aria-hidden="true" />}
        <span>{variant === 'mobile' || desktopCollapsed ? shortLabel : label}</span>
      </button>)}
      {variant === 'mobile' && <button
        ref={personalTriggerRef}
        type="button"
        className="primary-navigation-item"
        aria-label="Cá nhân"
        aria-haspopup="dialog"
        aria-expanded={personalOpen}
        aria-current={activeTab === 'settings' || activeTab === 'dictionary' ? 'page' : undefined}
        onClick={() => setPersonalOpen(value => !value)}
      ><UserRound size={22} aria-hidden="true" /><span>Cá nhân</span></button>}
    </div>
    {variant === 'desktop' && !desktopCollapsed && <DesktopSidebarTools />}
    {variant === 'desktop' && desktopCollapsed && <button
      type="button"
      className="primary-navigation-item primary-navigation-collapsed-settings"
      aria-label="Cài đặt"
      aria-current={activeTab === 'settings' || activeTab === 'dictionary' ? 'page' : undefined}
      onClick={() => setActiveTab('settings')}
    ><Settings size={19} aria-hidden="true" /><span>Cài đặt</span></button>}
    {variant === 'desktop' && <div
      className="primary-navigation-resizer"
      role="separator"
      aria-label="Thay đổi độ rộng thanh bên"
      aria-orientation="vertical"
      aria-valuemin={96}
      aria-valuemax={320}
      aria-valuenow={desktopCollapsed ? 96 : desktopWidth}
      tabIndex={0}
      onKeyDown={resizeWithKeyboard}
      onPointerDown={startResize}
    />}
    {personalOpen && createPortal(<div className="personal-sheet-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) setPersonalOpen(false); }}>
      <section className="personal-sheet" role="dialog" aria-modal="true" aria-label="Cá nhân">
        <div className="personal-sheet-heading"><div><h2>Cá nhân</h2><p>Tài khoản và cài đặt của bạn.</p></div><button ref={personalCloseRef} type="button" aria-label="Đóng Cá nhân" onClick={() => { setPersonalOpen(false); personalTriggerRef.current?.focus(); }}><X size={20} /></button></div>
        <div className="personal-sheet-account">{googleAccount.isLoggedIn ? <p><UserRound size={18} aria-hidden="true" /><span><strong>{googleAccount.name || 'Tài khoản Google'}</strong><small>{googleAccount.email}</small></span></p> : <AccountAccess onCredential={async (credential, csrf) => { await loginWithGoogle(credential, csrf); setPersonalOpen(false); }} />}</div>
        <button type="button" className="personal-sheet-link" onClick={() => openPersonalPage('settings')}><Settings size={19} /><span><strong>Cài đặt</strong><small>Giao diện, từ điển và dữ liệu</small></span></button>
        <a href="/" className="personal-sheet-link" onClick={() => setPersonalOpen(false)}><Home size={19} /><span><strong>Trang chủ</strong><small>Dịch truyện hoặc đọc tiếp</small></span></a>
      </section>
    </div>, document.getElementById('app-frame') || document.body)}
  </nav>;
}
