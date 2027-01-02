/**
 * Tab Cài đặt (Settings View)
 * Tùy biến hiển thị, phông chữ, quy tắc dịch, giọng đọc TTS và thông báo loại bỏ đăng nhập.
 */

import React, { useState, useEffect } from 'react';
import { useApp, type AppTheme } from '../../context/AppContext';
import { useBackgroundTasks } from '../../context/BackgroundTasks';
import { speechService } from '../../utils/speechEngine';
import { Button, Panel, Select, Toggle, buttonClassName } from '../ui/primitives';
import { 
  Volume2, 
  HardDrive, 
  Sparkles, 
  RotateCcw,
  Check,
  Download,
  Upload,
  Palette,
  Type,
  BookA,
  ChevronRight
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const { 
    settings, 
    updateSettings, 
    setActiveTab,
    namesList, 
    vietphraseMap, 
    savedChapters,
    exportAllDatabasesJson,
    importAllDatabasesJson,
    resetDictionaries 
  } = useApp();
  const background = useBackgroundTasks();

  const [testSpeechPlaying, setTestSpeechPlaying] = useState(false);
  const [quickLookupEnabled, setQuickLookupEnabled] = useState(() => localStorage.getItem('hermes.quickLookupEnabled') !== 'false');
  const changeQuickLookup = (enabled: boolean) => {
    setQuickLookupEnabled(enabled);
    localStorage.setItem('hermes.quickLookupEnabled', String(enabled));
    window.dispatchEvent(new Event('hermes:quick-lookup-setting'));
  };
  const [readerPalette, setReaderPalette] = useState<'paper' | 'ink'>(() => {
    if (localStorage.getItem('hermes.readerPaletteManual') === 'true') return localStorage.getItem('hermes.readerPalette') === 'ink' ? 'ink' : 'paper';
    return settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'ink' : 'paper';
  });
  const changeReaderPalette = (palette: 'paper' | 'ink', manual = true) => {
    setReaderPalette(palette);
    localStorage.setItem('hermes.readerPalette', palette);
    localStorage.setItem('hermes.readerPaletteManual', String(manual));
    window.dispatchEvent(new Event('hermes:reader-palette-setting'));
  };
  const changeTheme = (theme: AppTheme) => {
    updateSettings({ theme });
    changeReaderPalette(theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'ink' : 'paper', false);
  };
  useEffect(() => () => speechService.stop(), []);

  const handleTestTTS = () => {
    if (testSpeechPlaying) {
      speechService.stop();
      setTestSpeechPlaying(false);
      return;
    }
    const sampleText = 'Xin chào, đây là giọng đọc thử nghiệm của ứng dụng Hermes.';
    setTestSpeechPlaying(true);
    speechService.speak(sampleText, settings.ttsRate, {
      onEnd: () => setTestSpeechPlaying(false),
      onError: error => { setTestSpeechPlaying(false); background.notify(String(error), true); },
    });
  };

  const backupBusy = background.running;
  const handleExportFullBackup = async () => {
    try {
      const json = await exportAllDatabasesJson();
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `hermes_backup_${Date.now()}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      background.reportResult('Đã xuất file sao lưu thành công');
    } catch (error) { background.reportResult(String(error), true); }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!window.confirm('Thay thế các phần dữ liệu có trong bản sao lưu? Các phần không có trong bản cũ được giữ nguyên.')) { input.value = ''; return; }
    background.run('Khôi phục bản sao lưu', async () => {
      try {
        const result = await importAllDatabasesJson(await file.text());
        if (!result.success) throw new Error(result.message);
        background.reportResult(result.message);
      } catch (error) { background.reportResult(String(error), true); }
      finally { input.value = ''; }
    });
  };

  return (
    <div className="app-settings-content flex-1 overflow-y-auto bg-canvas text-main p-4 sm:p-6 space-y-5 max-w-4xl mx-auto w-full">
      <Panel className="p-4 sm:p-5 space-y-3">
        <h3 className="font-semibold text-main">Công cụ dịch</h3>
        <button type="button" className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-raised px-3 text-left hover:border-accent hover:bg-accent-soft" onClick={() => setActiveTab('dictionary')}>
          <BookA size={20} className="text-accent" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col"><strong>Từ điển</strong><small className="text-muted">Tra cứu và chỉnh tên riêng, VietPhrase</small></span>
          <ChevronRight size={18} className="text-muted" aria-hidden="true" />
        </button>
        <label className="flex min-h-12 items-center justify-between gap-3 text-sm">
          <span><strong className="block">Tra từ nhanh</strong><small className="text-muted">Chọn từ trong bản dịch để xem nghĩa</small></span>
          <Toggle checked={quickLookupEnabled} onChange={event => changeQuickLookup(event.target.checked)} aria-label="Bật Tra từ nhanh" />
        </label>
      </Panel>
      <Panel className="p-4 sm:p-5 space-y-5">
        <div className="flex items-center gap-2 font-semibold text-main"><Palette size={19} className="text-accent" /><h3>Giao diện và kiểu chữ</h3></div>
        <label className="block space-y-2">
          <span className="block text-sm font-medium">Màu giao diện</span>
          <Select fullWidth value={settings.theme} onChange={event => changeTheme(event.target.value as AppTheme)}>
            <option value="light">Sáng · giấy ấm</option><option value="dark">Tối</option><option value="sepia">Giấy sepia</option><option value="system">Theo thiết bị</option>
          </Select>
        </label>
        <label className="block space-y-2">
          <span className="block text-sm font-medium">Nền đọc truyện</span>
          <Select fullWidth value={readerPalette} onChange={event => changeReaderPalette(event.target.value as 'paper' | 'ink')}>
            <option value="paper">Giấy ấm</option><option value="ink">Nền tối</option>
          </Select>
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block space-y-2">
            <span className="flex items-center justify-between gap-2 text-sm font-medium"><span className="flex items-center gap-2"><Type size={17} /> Cỡ chữ đọc truyện</span><output>{settings.fontSize}px</output></span>
            <input type="range" min="13" max="26" step="1" value={settings.fontSize} onChange={event => updateSettings({ fontSize: Number(event.target.value) })} className="w-full accent-accent" />
          </label>
          <label className="block space-y-2">
            <span className="flex items-center justify-between gap-2 text-sm font-medium"><span>Giãn dòng</span><output>{settings.lineHeight}×</output></span>
            <input type="range" min="1.4" max="2" step="0.1" value={settings.lineHeight} onChange={event => updateSettings({ lineHeight: Number(event.target.value) })} className="w-full accent-accent" />
          </label>
        </div>
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">
          <span>Màu chữ khi đọc truyện</span>
          <span className="flex items-center gap-2"><input type="color" value={settings.customTextColor || '#a44f38'} onChange={event => updateSettings({ customTextColor: event.target.value })} aria-label="Chọn màu chữ" />{settings.customTextColor && <Button size="sm" onClick={() => updateSettings({ customTextColor: '' })}>Theo giao diện</Button>}</span>
        </label>
      </Panel>
      {/* Quy tắc dịch & Engine */}
      <Panel className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2 text-main font-medium text-xs tracking-wide uppercase">
          <Sparkles size={15} className="text-accent" />
          <span>Quy tắc dịch thuật</span>
        </div>

        <div className="block py-2 border-b border-line/60">
          <span className="text-xs font-medium text-main block mb-1">Lõi dịch Quick Translator</span>
          <span className="text-xs text-muted block">
            Hermes dùng duy nhất thuật toán đã port từ TranslatorEngine 1.4; không cần DLL/.NET khi chạy.
          </span>
        </div>
            <label className="block py-2 border-b border-line/60">
              <span className="text-xs font-medium text-main block mb-1.5">Thuật toán dịch</span>
              <Select
                fullWidth
                value={settings.quickTranslationAlgorithm}
                onChange={event => updateSettings({ quickTranslationAlgorithm: Number(event.target.value) as 0 | 1 | 2 })}
              >
                <option value={0}>Ưu tiên cụm VietPhrase dài</option>
                <option value={1}>Dịch từ trái sang phải</option>
                <option value={2}>Ưu tiên cụm VietPhrase dài (từ 4 chữ)</option>
              </Select>
            </label>
            <label className="block py-2 border-b border-line/60">
              <span className="text-xs font-medium text-main block mb-1.5">Hiển thị VietPhrase một nghĩa</span>
              <Select
                fullWidth
                value={settings.quickVietphraseWrapType}
                onChange={event => updateSettings({ quickVietphraseWrapType: Number(event.target.value) as 0 | 1 | 2 | 3 })}
              >
                <option value={0}>Không dùng [...]</option>
                <option value={1}>Luôn dùng [...] (cả Hán Việt)</option>
                <option value={2}>Luôn dùng [...] (trừ Hán Việt)</option>
                <option value={3}>Chỉ dùng [...] nếu có hơn một nghĩa</option>
              </Select>
            </label>

        <label htmlFor="settings-prioritize-names" className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2 border-b border-line/60">
          <div>
            <span className="text-xs font-medium text-main block">Ưu tiên Tệp Name trước Vietphrase</span>
            <span id="settings-prioritize-names-help" className="text-xs text-muted">Giữ chuẩn tên nhân vật, môn phái và địa danh</span>
          </div>
          <Toggle
            id="settings-prioritize-names"
            aria-describedby="settings-prioritize-names-help"
            checked={settings.prioritizeNames}
            onChange={(e) => updateSettings({ prioritizeNames: e.target.checked })}
          />
        </label>

        <label htmlFor="settings-capitalize-sentences" className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2">
          <div>
            <span className="text-xs font-medium text-main block">Tự động viết hoa đầu câu và đầu dòng</span>
            <span id="settings-capitalize-sentences-help" className="text-xs text-muted">Bỏ qua dấu, số và ký hiệu để viết hoa chữ cái đầu tiên</span>
          </div>
          <Toggle
            id="settings-capitalize-sentences"
            aria-describedby="settings-capitalize-sentences-help"
            checked={settings.capitalizeSentences}
            onChange={(e) => updateSettings({ capitalizeSentences: e.target.checked })}
          />
        </label>
      </Panel>

      {/* Cài đặt Text-To-Speech */}
      <Panel className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-main font-medium text-xs tracking-wide uppercase">
            <Volume2 size={15} className="text-accent" />
            <span>Giọng đọc Text-To-Speech (TTS)</span>
          </div>
          <Button
            onClick={handleTestTTS}
            size="sm"
            variant={testSpeechPlaying ? 'danger' : 'secondary'}
          >
            {testSpeechPlaying ? 'Dừng đọc' : 'Thử giọng đọc'}
          </Button>
        </div>

        <div className="pt-1">
          <div>
            <div className="flex justify-between text-xs text-muted mb-1.5">
              <span>Tốc độ:</span>
              <span className="font-mono text-accent text-xs">{settings.ttsRate}x</span>
            </div>
            <input
              type="range"
              aria-label="Tốc độ đọc"
              min="0.5"
              max="2"
              step="0.05"
              value={settings.ttsRate}
              onChange={(e) => updateSettings({ ttsRate: Number(e.target.value) })}
              className="w-full accent-cyan-500 cursor-pointer"
            />
          </div>

        </div>
      </Panel>

      {/* Sao lưu và quản lý dữ liệu */}
      <Panel className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2 text-main font-medium text-xs tracking-wide uppercase">
          <HardDrive size={15} className="text-accent" />
          <span>Sao lưu &amp; Dữ liệu</span>
        </div>

        <div className="text-xs text-muted flex items-center gap-3">
          <span>Name: <strong className="text-main">{namesList.length}</strong></span>
          <span>•</span>
          <span>Vietphrase: <strong className="text-main">{Object.keys(vietphraseMap).length}</strong></span>
          <span>•</span>
          <span>Chương: <strong className="text-main">{savedChapters.length}</strong></span>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-2">
          <button
            disabled={backupBusy}
            onClick={() => background.run('Xuất bản sao lưu', handleExportFullBackup)}
            className={buttonClassName({ size: 'sm' })}
          >
            <Download size={14} />
            <span>Sao lưu dữ liệu (.JSON)</span>
          </button>

          <label className={buttonClassName({ size: 'sm' })}>
            <Upload size={14} />
            <span>Khôi phục dữ liệu</span>
            <input
              disabled={backupBusy}
              type="file"
              accept=".json"
              onChange={handleRestoreBackup}
              className="hidden"
            />
          </label>

          <button
            disabled={backupBusy}
            onClick={async () => {
              if (window.confirm('Đặt lại toàn bộ từ điển về mặc định?')) {
                background.run('Đặt lại từ điển', async () => {
                  await resetDictionaries();
                });
              }
            }}
            className={buttonClassName({ size: 'sm', variant: 'danger', className: 'ml-auto' })}
          >
            <RotateCcw size={14} />
            <span>Đặt lại từ điển</span>
          </button>
        </div>

      </Panel>

    </div>
  );
};
