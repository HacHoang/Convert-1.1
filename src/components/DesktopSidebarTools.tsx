import { useEffect, useRef, useState } from 'react';
import { Bell, ChartNoAxesCombined, ChevronDown, KeyRound, Search, Settings, Trash2, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useBackgroundTasks } from '../context/BackgroundTasks';
import { ApiKeyDialog } from './ApiKeyDialog';
import { AccountAccess } from './AccountAccess';
import { ReadingStatsMetrics } from './ReadingStatsMetrics';

export function DesktopSidebarTools() {
  const {
    activeTab,
    setActiveTab,
    novelsList,
    savedChapters,
    readingStats,
    resetReadingStats,
    googleAccount,
    loginWithGoogle,
  } = useApp();
  const background = useBackgroundTasks();
  const rootRef = useRef<HTMLDivElement>(null);
  const [statsExpanded, setStatsExpanded] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [statsMenuOpen, setStatsMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [apiKeysOpen, setApiKeysOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const closePopovers = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setStatsMenuOpen(false);
        setNotificationsOpen(false);
        setSearchOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setStatsMenuOpen(false);
        setNotificationsOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', closePopovers);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closePopovers);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const matchingNovels = searchQuery.trim()
    ? novelsList.filter(novel => novel.title.toLocaleLowerCase('vi').includes(searchQuery.trim().toLocaleLowerCase('vi')))
    : [];

  const resetStats = async () => {
    setStatsMenuOpen(false);
    if (await resetReadingStats()) background.notify('Đã đặt lại thời gian và lịch sử đọc.');
  };

  return <div ref={rootRef} className="desktop-sidebar-tools">
    <button type="button" className="desktop-sidebar-text-action" aria-expanded={extrasOpen} onClick={() => { setExtrasOpen(value => !value); setNotificationsOpen(false); setSearchOpen(false); }}><ChartNoAxesCombined size={18} aria-hidden="true" /><span>Tiện ích</span><ChevronDown size={16} className={`ml-auto transition-transform ${extrasOpen ? 'rotate-180' : ''}`} aria-hidden="true" /></button>
    {extrasOpen && <div className="desktop-sidebar-extras">
    <section className="desktop-sidebar-stats" aria-labelledby="desktop-stats-title">
      <div className="desktop-sidebar-section-heading">
        <span id="desktop-stats-title">Thống kê</span>
        <div className="relative flex items-center gap-0.5">
          <button
            type="button"
            className="desktop-sidebar-small-action"
            aria-label={statsExpanded ? 'Thu gọn thống kê' : 'Xem đầy đủ thống kê'}
            aria-expanded={statsExpanded}
            aria-controls="desktop-reading-metrics"
            onClick={() => setStatsExpanded(value => !value)}
          >
            <ChevronDown size={14} className={`transition-transform ${statsExpanded ? 'rotate-180' : ''}`} />
          </button>
          <button
            type="button"
            className="desktop-sidebar-small-action"
            aria-label="Tùy chọn thống kê"
            aria-expanded={statsMenuOpen}
            onClick={() => setStatsMenuOpen(value => !value)}
          >
            <Settings size={13} />
          </button>
          {statsMenuOpen && <div className="desktop-sidebar-popover bottom-full right-0 mb-1.5 w-40 p-1">
            <button type="button" onClick={() => void resetStats()} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger hover:bg-danger-soft">
              <Trash2 size={13} />
              Xóa thống kê
            </button>
          </div>}
        </div>
      </div>
      {statsExpanded && <ReadingStatsMetrics
        id="desktop-reading-metrics"
        stats={readingStats}
        novels={novelsList}
        chapters={savedChapters}
        expanded={statsExpanded}
      />}
    </section>

    <div className="relative">
      {notificationsOpen && <div id="desktop-notifications-panel" role="region" aria-label="Thông báo" className="desktop-sidebar-popover bottom-0 left-[calc(100%+0.5rem)] w-72 space-y-2 p-2.5">
        <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
          <strong className="text-xs">Thông báo ({background.notifications.length})</strong>
          <div className="flex items-center gap-2">
            {background.notifications.length > 0 && <button type="button" onClick={background.clearNotifications} className="text-xs text-muted hover:text-main">Xóa hết</button>}
            <button type="button" aria-label="Đóng thông báo" onClick={() => setNotificationsOpen(false)} className="desktop-sidebar-small-action"><X size={13} /></button>
          </div>
        </div>
        {background.notifications.length === 0
          ? <p className="rounded-lg bg-raised p-3 text-xs text-muted">Chưa có thông báo.</p>
          : <div className="max-h-72 space-y-1.5 overflow-y-auto">{background.notifications.map(notification => <div key={notification.id} className="rounded-lg border border-line bg-raised/50 p-2 text-xs">
              <p className={notification.error ? 'text-danger' : 'text-main'}>{notification.text}</p>
            </div>)}</div>}
      </div>}

      {searchOpen && <div id="desktop-search-panel" role="search" aria-label="Tìm kiếm nhanh" className="desktop-sidebar-popover bottom-0 left-[calc(100%+0.5rem)] w-72 space-y-2 p-2.5">
        <div className="flex items-center gap-2">
          <Search size={14} className="shrink-0 text-accent" />
          <input
            autoFocus
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            placeholder="Tìm truyện..."
            className="ui-input ui-control-sm min-w-0 flex-1"
          />
          <button type="button" aria-label="Đóng tìm kiếm" onClick={() => setSearchOpen(false)} className="desktop-sidebar-small-action"><X size={13} /></button>
        </div>
        <div className="flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
          <span>{searchQuery.trim() ? `${matchingNovels.length} kết quả` : 'Nhập tên truyện'}</span>
          <button type="button" onClick={() => { setActiveTab('library'); setSearchOpen(false); }} className="font-medium text-accent hover:underline">Đến Thư viện</button>
        </div>
      </div>}

      <div className="desktop-sidebar-utilities" aria-label="Tiện ích desktop">
        <button
          type="button"
          className="desktop-sidebar-utility"
          aria-label="Thông báo"
          aria-expanded={notificationsOpen}
          aria-controls="desktop-notifications-panel"
          onClick={() => { setNotificationsOpen(value => !value); setSearchOpen(false); }}
        >
          <Bell size={17} />
          {background.notifications.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent" />}
        </button>
        <button
          type="button"
          className="desktop-sidebar-utility"
          aria-label="Tìm kiếm"
          aria-expanded={searchOpen}
          aria-controls="desktop-search-panel"
          onClick={() => { setSearchOpen(value => !value); setNotificationsOpen(false); }}
        ><Search size={17} /></button>
        <button type="button" className="desktop-sidebar-utility" aria-label="API keys" aria-expanded={apiKeysOpen} onClick={() => setApiKeysOpen(true)}><KeyRound size={17} /></button>
      </div>
    </div>
    </div>}

    <div className="desktop-sidebar-section-label">Cá nhân</div>
    <button type="button" className="desktop-sidebar-text-action" aria-current={activeTab === 'settings' ? 'page' : undefined} onClick={() => setActiveTab('settings')}><Settings size={18} aria-hidden="true" /><span>Cài đặt</span></button>

    <div className="desktop-sidebar-account">
      {googleAccount.isLoggedIn
        ? <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-raised">
              {googleAccount.avatarUrl ? <img src={googleAccount.avatarUrl} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : <User size={15} />}
            </div>
            <div className="min-w-0"><div className="truncate text-xs font-semibold">{googleAccount.email}</div><div className="text-xs text-muted">Tài khoản Google</div></div>
          </div>
        : <AccountAccess onCredential={async (credential, csrf) => {
            await loginWithGoogle(credential, csrf);
            background.notify('Đã đăng nhập với Google.');
          }} />}
    </div>

    <div className="desktop-sidebar-information">
      <a href="/about" target="_blank" rel="noopener noreferrer" aria-label="Về Hermes, mở trong thẻ mới" className="hover:text-accent focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Về Hermes</a>
      <a href="/privacy" target="_blank" rel="noopener noreferrer" aria-label="Chính sách bảo mật, mở trong thẻ mới" className="hover:text-accent focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Bảo mật</a>
      <a href="/terms" target="_blank" rel="noopener noreferrer" aria-label="Điều khoản, mở trong thẻ mới" className="hover:text-accent focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Điều khoản</a>
    </div>

    {apiKeysOpen && <ApiKeyDialog onClose={() => setApiKeysOpen(false)} />}
  </div>;
}
