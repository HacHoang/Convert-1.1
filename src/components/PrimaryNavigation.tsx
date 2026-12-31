import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { BookOpenText, Database, Files, Languages, Library, PanelLeftClose, Settings } from 'lucide-react';
import { type AppTab, useApp } from '../context/AppContext';
import { DesktopSidebarTools } from './DesktopSidebarTools';

const items: Array<{ tab: AppTab; label: string; shortLabel: string; icon: typeof Languages; mobile: boolean }> = [
  { tab: 'translate', label: 'Dịch nhanh', shortLabel: 'Dịch', icon: Languages, mobile: true },
  { tab: 'batch', label: 'Dịch nhiều chương', shortLabel: 'Hàng loạt', icon: Files, mobile: true },
  { tab: 'library', label: 'Thư viện', shortLabel: 'Thư viện', icon: Library, mobile: true },
  { tab: 'dictionary', label: 'Từ điển', shortLabel: 'Từ điển', icon: Database, mobile: true },
  { tab: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, mobile: false },
];

export function PrimaryNavigation({ variant }: { variant: 'desktop' | 'mobile' }) {
  const { activeTab, setActiveTab } = useApp();
  const visibleItems = variant === 'mobile' ? items.filter(item => item.mobile) : items;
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
        ? <button type="button" className="primary-navigation-brand-button" aria-label="Mở rộng thanh bên" onClick={() => setDesktopCollapsed(false)}><BookOpenText size={21} aria-hidden="true" /></button>
        : <div className="primary-navigation-brand-label" aria-label="Hermes 1.2"><BookOpenText size={21} aria-hidden="true" /><span>Hermes</span></div>}
      {!desktopCollapsed && <button type="button" className="primary-navigation-collapse" aria-label="Thu gọn thanh bên" onClick={() => setDesktopCollapsed(true)}><PanelLeftClose size={17} /></button>}
    </div>}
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
        <Icon size={variant === 'mobile' ? 20 : 19} aria-hidden="true" />
        <span>{variant === 'mobile' ? shortLabel : label}</span>
      </button>)}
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
  </nav>;
}
