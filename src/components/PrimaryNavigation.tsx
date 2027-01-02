import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { BookA, BookOpen, File, FileText, Home, Layers, PanelLeftClose, Settings, SlidersHorizontal, UserRound, X, RotateCcw, BookOpenText, Type } from 'lucide-react';
import { type AppTab, useApp } from '../context/AppContext';
import { DesktopSidebarTools } from './DesktopSidebarTools';
import { AccountAccess } from './AccountAccess';

const items: Array<{ tab: AppTab; label: string; shortLabel: string; icon: typeof FileText; mobile: boolean }> = [
  { tab: 'translate', label: 'Dịch nhanh', shortLabel: 'Dịch nhanh', icon: FileText, mobile: true },
  { tab: 'batch', label: 'Dịch hàng loạt', shortLabel: 'Hàng loạt', icon: Layers, mobile: true },
  { tab: 'library', label: 'Thư viện', shortLabel: 'Thư viện', icon: BookOpen, mobile: true },
  { tab: 'dictionary', label: 'Từ điển', shortLabel: 'Từ điển', icon: BookA, mobile: true },
  { tab: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, mobile: false },
];

const optionalTabs: AppTab[] = ['library', 'dictionary', 'settings'];
const MODULES_KEY = 'hermes.visibleModules';
const LOOKUP_KEY = 'hermes.quickLookupEnabled';
function readVisibleModules(): AppTab[] {
  try {
    const stored = JSON.parse(localStorage.getItem(MODULES_KEY) || '[]');
    return Array.isArray(stored) ? optionalTabs.filter(tab => stored.includes(tab)) : [];
  } catch { return []; }
}

export function PrimaryNavigation({ variant }: { variant: 'desktop' | 'mobile' }) {
  const { activeTab, setActiveTab, googleAccount, loginWithGoogle } = useApp();
  const [visibleModules, setVisibleModules] = useState<AppTab[]>(readVisibleModules);
  const [lookupEnabled, setLookupEnabled] = useState(() => localStorage.getItem(LOOKUP_KEY) !== 'false');
  const [modulesOpen, setModulesOpen] = useState(false);
  const moduleTriggerRef = useRef<HTMLButtonElement>(null);
  const moduleCloseRef = useRef<HTMLButtonElement>(null);
  const visibleItems = items.filter(item => variant === 'desktop'
    ? item.tab !== 'settings' || visibleModules.includes(item.tab)
    : item.tab === 'translate' || item.tab === 'library');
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
    localStorage.setItem(MODULES_KEY, JSON.stringify(visibleModules));
    window.dispatchEvent(new Event('hermes:module-preferences-updated'));
  }, [visibleModules]);
  useEffect(() => {
    localStorage.setItem(LOOKUP_KEY, String(lookupEnabled));
    window.dispatchEvent(new Event('hermes:quick-lookup-setting'));
    window.dispatchEvent(new Event('hermes:module-preferences-updated'));
  }, [lookupEnabled]);
  useEffect(() => {
    const syncPreferences = () => {
      const storedModules = readVisibleModules();
      setVisibleModules(current => current.length === storedModules.length && current.every((tab, index) => tab === storedModules[index]) ? current : storedModules);
      setLookupEnabled(localStorage.getItem(LOOKUP_KEY) !== 'false');
    };
    window.addEventListener('hermes:module-preferences-updated', syncPreferences);
    return () => window.removeEventListener('hermes:module-preferences-updated', syncPreferences);
  }, []);
  useEffect(() => {
    if (!modulesOpen) return;
    moduleCloseRef.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setModulesOpen(false); moduleTriggerRef.current?.focus(); }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [modulesOpen]);
  const toggleModule = (tab: AppTab) => setVisibleModules(current => current.includes(tab) ? current.filter(item => item !== tab) : [...current, tab]);
  const openModule = (tab: AppTab) => { setActiveTab(tab); setModulesOpen(false); };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (variant !== 'desktop') return;
    event.preventDefault();
    dragRef.current = { startX: event.clientX, startWidth: desktopCollapsed ? 72 : desktopWidth, moved: false };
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
        const width = desktopCollapsed ? 72 : desktopWidth;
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
    {variant === 'desktop' && <a href="/about" className="primary-navigation-home" aria-label="Trang chủ Hermes" title="Trang chủ Hermes"><Home size={19} aria-hidden="true" /><span>Trang chủ</span></a>}
    <div className="primary-navigation-items">
      {visibleItems.map(({ tab, label, shortLabel, icon: Icon }) => <button
        key={tab}
        type="button"
        aria-label={label}
        aria-current={activeTab === tab ? 'page' : undefined}
        data-nav-tab={tab}
        onClick={() => setActiveTab(tab)}
        className="primary-navigation-item"
      >
        {variant === 'mobile' && tab === 'translate' ? <File size={20} aria-hidden="true" /> : <Icon size={variant === 'mobile' ? 20 : 19} aria-hidden="true" />}
        <span>{variant === 'mobile' ? (tab === 'translate' ? 'Dịch' : shortLabel) : desktopCollapsed ? shortLabel : label}</span>
      </button>)}
      <button
        ref={moduleTriggerRef}
        type="button"
        className="primary-navigation-item primary-navigation-modules"
        aria-label={variant === 'mobile' ? 'Cá nhân' : 'Mô-đun'}
        aria-haspopup="dialog"
        aria-expanded={modulesOpen}
        aria-current={(variant === 'desktop' && activeTab === 'settings') || visibleItems.some(item => item.tab === activeTab) ? undefined : 'page'}
        onClick={() => setModulesOpen(value => !value)}
      >{variant === 'mobile' ? <UserRound size={22} aria-hidden="true" /> : <SlidersHorizontal size={20} aria-hidden="true" />}<span>{variant === 'mobile' ? 'Cá nhân' : 'Thêm công cụ'}</span></button>
    </div>
    {variant === 'desktop' && !desktopCollapsed && <DesktopSidebarTools />}
    {variant === 'desktop' && <div
      className="primary-navigation-resizer"
      role="separator"
      aria-label="Thay đổi độ rộng thanh bên"
      aria-orientation="vertical"
      aria-valuemin={72}
      aria-valuemax={320}
      aria-valuenow={desktopCollapsed ? 72 : desktopWidth}
      tabIndex={0}
      onKeyDown={resizeWithKeyboard}
      onPointerDown={startResize}
    />}
    {modulesOpen && createPortal(<div className="module-sheet-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) setModulesOpen(false); }}>
      <section className="module-sheet" role="dialog" aria-modal="true" aria-label={variant === 'mobile' ? 'Cá nhân và công cụ' : 'Mô-đun hiển thị'}>
        <div className="module-sheet-heading"><div><h2>{variant === 'mobile' ? 'Cá nhân' : 'Mô-đun hiển thị'}</h2><p>{variant === 'mobile' ? 'Tài khoản, cài đặt và các công cụ của bạn.' : 'Bật khi cần, ẩn để tập trung đọc.'}</p></div><button ref={moduleCloseRef} type="button" aria-label="Đóng mô-đun" onClick={() => { setModulesOpen(false); moduleTriggerRef.current?.focus(); }}><X size={20} /></button></div>
        {variant === 'mobile' && <div className="module-sheet-account">{googleAccount.isLoggedIn ? <p><UserRound size={18} aria-hidden="true" /><span><strong>{googleAccount.name || 'Tài khoản Google'}</strong><small>{googleAccount.email}</small></span></p> : <AccountAccess onCredential={async (credential, csrf) => { await loginWithGoogle(credential, csrf); setModulesOpen(false); }} />}</div>}
        {variant === 'mobile' && <div className="module-sheet-personal"><button type="button" className="module-sheet-source" onClick={() => openModule('settings')}><Settings size={19} /><span><strong>Cài đặt</strong><small>Giao diện, kiểu chữ và dữ liệu</small></span></button><a href="/about" className="module-sheet-source" onClick={() => setModulesOpen(false)}><Home size={19} /><span><strong>Trang chủ</strong><small>Tìm hiểu về Hermes</small></span></a></div>}
        <button type="button" className="module-sheet-source" onClick={() => { setActiveTab('translate'); window.dispatchEvent(new Event('hermes:open-source')); setModulesOpen(false); }}><BookOpenText size={19} /><span><strong>Bản gốc</strong><small>Mở vùng tiếng Trung để đối chiếu hoặc chỉnh sửa</small></span></button>
        <button type="button" className="module-sheet-source" onClick={() => { setModulesOpen(false); window.dispatchEvent(new Event('hermes:open-reading-settings')); }}><Type size={19} /><span><strong>Cài đặt đọc</strong><small>Cỡ chữ, giãn dòng và màu chữ</small></span></button>
        <div className="module-sheet-row"><div className="module-sheet-launch"><BookOpenText size={19} /><span><strong>Tra từ nhanh</strong><small>Chọn từ trong bản dịch để xem nghĩa</small></span></div><button type="button" className="module-sheet-pin" aria-label={`${lookupEnabled ? 'Tắt' : 'Bật'} Tra từ nhanh`} aria-pressed={lookupEnabled} onClick={() => setLookupEnabled(value => !value)}>{lookupEnabled ? 'Đang bật' : 'Bật'}</button></div>
        {items.filter(item => optionalTabs.includes(item.tab)).map(({ tab, label, icon: Icon }) => <div className="module-sheet-row" key={tab}>
          <button type="button" className="module-sheet-launch" onClick={() => openModule(tab)}><Icon size={19} /><span><strong>{label}</strong><small>{tab === 'dictionary' ? 'Tra và quản lý mục từ' : tab === 'library' ? 'Truyện và chương đã lưu' : 'Tùy chọn ứng dụng'}</small></span></button>
          <button type="button" className="module-sheet-pin" aria-label={`${visibleModules.includes(tab) ? 'Ẩn' : 'Hiện'} ${label} trên thanh điều hướng`} aria-pressed={visibleModules.includes(tab)} onClick={() => toggleModule(tab)}>{visibleModules.includes(tab) ? 'Đang hiện' : 'Hiện'}</button>
        </div>)}
        <button type="button" className="module-sheet-reset" onClick={() => { setVisibleModules([]); setLookupEnabled(true); }}><RotateCcw size={16} /> Khôi phục bố cục mặc định</button>
      </section>
    </div>, document.getElementById('app-frame') || document.body)}
  </nav>;
}
