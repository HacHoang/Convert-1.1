/**
 * Hermes Android Web App
 * Chuyên dịch & convert tiểu thuyết Trung - Hán Việt - Vietphrase
 * Không yêu cầu đăng nhập, hoạt động hoàn toàn offline
 * Toàn bộ điều hướng nằm gọn trong nút Menu 3 gạch (Side Drawer) ở thanh trên
 */

import React, { useEffect, useRef } from 'react';
import { useResolvedTheme } from './utils/theme';
import { AppProvider, useApp } from './context/AppContext';
import { AndroidHeader } from './components/AndroidHeader';
import { TranslateView } from './components/views/TranslateView';
const BatchTranslateView = React.lazy(() => import('./components/views/BatchTranslateView').then(module => ({ default: module.BatchTranslateView })));
const LibraryView = React.lazy(() => import('./components/views/LibraryView').then(module => ({ default: module.LibraryView })));
const DictionaryView = React.lazy(() => import('./components/views/DictionaryView').then(module => ({ default: module.DictionaryView })));
const SettingsView = React.lazy(() => import('./components/views/SettingsView').then(module => ({ default: module.SettingsView })));
import { BackgroundTasks } from './context/BackgroundTasks';
import { WordInspectModal } from './components/WordInspectModal';
import { PrimaryNavigation } from './components/PrimaryNavigation';

const pageTitles = {
  batch: ['Dịch hàng loạt', 'Nhập nhiều chương, kiểm tra bản dịch và lưu truyện theo từng bước.'],
  library: ['Thư viện của bạn', 'Tiếp tục đọc và quản lý những truyện đã lưu trên thiết bị.'],
  dictionary: ['Từ điển', 'Tra cứu và điều chỉnh cách Hermes dịch tên riêng, từ ngữ.'],
  settings: ['Cài đặt', 'Chỉnh giao diện, kiểu chữ, giọng đọc và dữ liệu của bạn.'],
} as const;

function PageHeading({ page }: { page: keyof typeof pageTitles }) {
  return <div className="app-page-heading">
    <p>HERMES · {page === 'batch' ? 'CÔNG CỤ DỊCH' : page === 'library' ? 'GÓC ĐỌC TRUYỆN' : page === 'dictionary' ? 'CÁ NHÂN HÓA BẢN DỊCH' : 'TÙY CHỈNH'}</p>
    <h2>{pageTitles[page][0]}</h2>
    <span>{pageTitles[page][1]}</span>
  </div>;
}

const MainLayout: React.FC = () => {
  const { activeTab, settings } = useApp();
  const mountedTabs = useRef(new Set([activeTab]));
  mountedTabs.current.add(activeTab);
  const theme = useResolvedTheme(settings.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
    localStorage.setItem('hermes.webTheme', theme);
  }, [theme]);
  useEffect(() => {
    document.title = activeTab === 'translate' ? 'Hermes 1.2' : `${pageTitles[activeTab][0]} · Hermes 1.2`;
  }, [activeTab]);

  return (
    <div data-theme={theme} className="studio-ui min-h-screen w-full flex items-center justify-center bg-canvas text-main selection:bg-accent-soft transition-colors duration-200 font-ui antialiased">
      <div 
        id="app-frame"
        className={`@container/app relative isolate w-full flex flex-col h-screen overflow-hidden max-w-[1600px] mx-auto ${activeTab === 'translate' ? 'reading-first-active' : ''}`}
      >
        {/* Compact mobile header; desktop navigation is handled by the sidebar. */}
        <BackgroundTasks>
          <div className="flex min-h-0 flex-1">
            <PrimaryNavigation variant="desktop" />
            <div className="flex min-w-0 flex-1 flex-col">
              <AndroidHeader />

              {/* Tab View Container - Tràn toàn bộ chiều cao màn hình */}
              <main className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
                {mountedTabs.current.has('translate') && <div className={activeTab === 'translate' ? 'flex min-h-0 flex-1' : 'hidden'}><TranslateView /></div>}
                {mountedTabs.current.has('batch') && <div className={activeTab === 'batch' ? 'app-page-shell' : 'hidden'}><PageHeading page="batch" /><React.Suspense fallback={<div className="p-4">Đang mở…</div>}><BatchTranslateView /></React.Suspense></div>}
                {mountedTabs.current.has('library') && <div className={activeTab === 'library' ? 'app-page-shell' : 'hidden'}><PageHeading page="library" /><React.Suspense fallback={<div className="p-4">Đang mở…</div>}><LibraryView /></React.Suspense></div>}
                {mountedTabs.current.has('dictionary') && <div className={activeTab === 'dictionary' ? 'app-page-shell' : 'hidden'}><PageHeading page="dictionary" /><React.Suspense fallback={<div className="p-4">Đang mở…</div>}><DictionaryView /></React.Suspense></div>}
                {mountedTabs.current.has('settings') && <div className={activeTab === 'settings' ? 'app-page-shell' : 'hidden'}><PageHeading page="settings" /><React.Suspense fallback={<div className="p-4">Đang mở…</div>}><SettingsView /></React.Suspense></div>}
              </main>
              <PrimaryNavigation variant="mobile" />
            </div>
          </div>
          <WordInspectModal />
        </BackgroundTasks>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
