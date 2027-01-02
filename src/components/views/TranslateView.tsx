import { readTextFile } from '../../utils/textFile';
import { createPortal } from 'react-dom';
import { SpeechTransport } from '../SpeechTransport';
import { findLibraryChapter } from '../../utils/libraryChapterMerge';
import { readConvertPreference } from '../../utils/legacyCompatibility';
import { STYLE_LABELS, resolveTranslationStyle, type TranslationStyleChoice } from '../../utils/translationStyle';
import { TranslationStyleSelect } from '../TranslationStyleSelect';
import { VoiceSetupDialog } from '../VoiceSetupDialog';
import { Button, IconButton } from '../ui/primitives';
function normalizeReaderTypography(text: string) {
  return text.normalize('NFC')
    // VietPhrase/Hán Việt uses Vietnamese punctuation in the reader. Keep the
    // original Chinese punctuation in the source pane and only normalize the
    // rendered translation text.
    .replace(/[，]/g, ',')
    .replace(/[。]/g, '.')
    .replace(/[！]/g, '!')
    .replace(/[？]/g, '?')
    .replace(/[：]/g, ':')
    .replace(/[；]/g, ';')
    .replace(/[、]/g, ',')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[［］]/g, match => match === '［' ? '[' : ']')
    .replace(/[【】]/g, match => match === '【' ? '[' : ']')
    .replace(/[｛｝]/g, match => match === '｛' ? '{' : '}')
    .replace(/[～]/g, '~')
    .replace(/……/g, '…')
    .replace(/[ \t]+([,.;:!?，。！？；：、…])/g, '$1')
    .replace(/([“‘「『（【])[ \t]+/g, '$1')
    .replace(/[ \t]+([”’」』）】])/g, '$1')
    .replace(/[ \t]*([—–])[ \t]*/g, ' $1 ')
    .replace(/[ \t]{2,}/g, ' ');
}

function normalizeReaderSegment(text: string, previousText = '') {
  let normalized = normalizeReaderTypography(text);
  if (/[“‘「『（【]$/.test(previousText.trimEnd())) normalized = normalized.replace(/^[ \t]+/, '');
  if (/[,.;:!?]$/.test(previousText.trimEnd()) && /^[“‘]/.test(normalized)) normalized = ` ${normalized}`;
  if (/^[,.;:!?，。！？；：、…]/.test(normalized)) normalized = normalized.replace(/^[ \t]+/, '');
  return normalized;
}
function separatorBeforeHanvietToken(tokens: TranslatedToken[], index: number) {
  const current = tokens[index].hanviet.trim();
  if (!current) return '';
  let previous = index - 1;
  while (previous >= 0 && !tokens[previous].hanviet.trim()) previous--;
  if (previous < 0) return '';
  if (tokens[index].isPunctuation && /^[,.:;!?\)\]}'\"”’]/.test(current)) return '';
  if (tokens[previous].isPunctuation && /^[“‘「『《（【(\[]/.test(tokens[previous].original)) return '';
  return ' ';
}

function renderHanvietReadingToken(tok: TranslatedToken, isSynced: boolean, customTextColor?: string) {
  const text = normalizeReaderTypography(tok.hanviet.trim());
  if (!text) return null;
  return <span
    data-token-id={tok.id}
    style={customTextColor ? { color: customTextColor } : undefined}
    className={isSynced ? 'sync-highlight font-semibold ring-1 ring-accent/80 rounded-xs px-0.5' : undefined}
  >{text}</span>;
}

/**
 * Tab Dịch nhanh (Translate View)
 * - Loại bỏ click tra từ ở phần Vietphrase, chỉ giữ lại ở văn bản tiếng Trung.
 * - Đồng bộ bôi đen hai chiều: Quét chọn ở Vietphrase thì phần tiếng Trung tương ứng nổi bật, và ngược lại.
 * - Tự động convert tên chương ở phần Vietphrase sang tiếng Việt chuẩn nghĩa.
 * - Rút gọn các nút chế độ xem thành dạng ICON nhỏ gọn kèm tooltip giải thích.
 */

import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { detectChapterHeading } from '../../utils/chapterHeading';
import { useApp, parseChapterHeader, PRESET_COVERS } from '../../context/AppContext';
import { 
  convertText, 
  TranslatedToken, 
  inspectChinesePhrase, 
  reorderVietphraseMeanings, 
  cleanAndFormatSentence, formatTranslatedTokens, separatorBeforeToken 
} from '../../utils/translatorEngine';
import { speechService } from '../../utils/speechEngine';
import { 
  Square, 
  Copy, 
  Download, 
  Bookmark, 
  Trash2, 
  ClipboardPaste,
  Clipboard,
  Languages,
  FileText, 
  Maximize2, 
  Minimize2, 
  FileUp,
  File as FileIcon,
  BookmarkPlus, 
  BookOpen, 
  Search,
  Type,
  Plus,
  X,
  Check,
  Folder,
  AlertCircle,
  RefreshCw,
  Link2,
  Unlink2,
  Replace,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Eye,
  EyeOff,
  Sparkles,
  Ellipsis
} from 'lucide-react';
import { getActiveGeminiApiKey } from '../../utils/apiKeys';
import { translateWithGemini } from '../../utils/geminiTranslation';
import { quickTranslateOneMeaningForBatchDetailed } from '../../utils/quickTranslatorPort';
import { useBackgroundTasks } from '../../context/BackgroundTasks';

type ToolbarTranslationMode = 'vietphrase' | 'hanviet' | 'parallel';
const SOURCE_SPLIT_MOBILE_KEY = 'convert_source_split_mobile';
const SOURCE_SPLIT_DESKTOP_KEY = 'convert_source_split_desktop';
const READING_MODE_KEY = 'hermes.readingFirstMode.v2';

function readSourceSplit(desktop: boolean) {
  const fallback = desktop ? 30 : 35;
  try {
    const saved = Number(localStorage.getItem(desktop ? SOURCE_SPLIT_DESKTOP_KEY : SOURCE_SPLIT_MOBILE_KEY));
    return Number.isFinite(saved) && saved >= 15 && saved <= 85 ? saved : fallback;
  } catch {
    return fallback;
  }
}

function readReadingMode() {
  try {
    const saved = readConvertPreference(READING_MODE_KEY);
    return saved === null || saved === undefined ? true : saved === 'true';
  } catch {
    return true;
  }
}

const TranslationModeIcon: React.FC<{ mode: ToolbarTranslationMode; size?: number }> = ({ mode, size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="1.5" y="1.5" width="21" height="21" rx="4.5" />
    {mode === 'parallel' ? (
      <>
          <path d="M12 1.5v21" />
        <path d="M6 8h3M6 12h3M15 8h3M15 12h3" />
      </>
    ) : (
      <text x="12" y="14.7" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.6" fontWeight="700" fontFamily="var(--font-ui)">
        {mode === 'hanviet' ? 'HV' : 'VP'}
      </text>
    )}
  </svg>
);

export const TranslateView: React.FC = () => {
  const background = useBackgroundTasks();
  const {
    namesList, namesMainMap, phienAmMap, dictionaryStyleRevision,
    vietphraseMap,
    addVietphrase,
    settings,
    updateSettings,
    novelsList,
    addNovel,
    savedChapters,
    setActiveTab,
    saveChapter,
    openInspectModal,
    inspectModal,
    activeRawText,
    setActiveRawText,
    activeChapterTitle,
    setActiveChapterTitle,
    activeNovelTitle,
    setActiveNovelTitle,
    activeNovelId,
    setActiveNovelId,
    deletePhrase,
    luatNhanMap,
    pronounsMap,
    ignoredPhrasesList,
    addIgnoredPhrase,
  } = useApp();

  const [inputChinese, setInputChinese] = useState<string>(activeRawText || '');
  const [novelTitle, setNovelTitle] = useState<string>(activeNovelTitle || 'Tiểu Thuyết');
  const [chapterTitle, setChapterTitle] = useState<string>(activeChapterTitle || 'Vietphrase');
  
  // Translation mode: 'vietphrase' | 'hanviet' | 'chinese' | 'parallel'
  const [viewMode, setViewMode] = useState<'vietphrase' | 'hanviet' | 'chinese' | 'parallel' | 'ai'>('vietphrase');
  const [isViewModeMenuOpen, setIsViewModeMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [aiTranslation, setAiTranslation] = useState<{ sourceText: string; style: string; text: string } | null>(null);
  const [isAiTranslating, setIsAiTranslating] = useState(false);
  
  const [isReadingMode, setIsReadingMode] = useState(readReadingMode);
  const [showReadingTools, setShowReadingTools] = useState(false);
  const [quickLookupEnabled, setQuickLookupEnabled] = useState(() => localStorage.getItem('hermes.quickLookupEnabled') !== 'false');
  const [readerPalette, setReaderPalette] = useState<'paper' | 'ink'>(() => {
    if (localStorage.getItem('hermes.readerPaletteManual') === 'true') return localStorage.getItem('hermes.readerPalette') === 'ink' ? 'ink' : 'paper';
    return settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'ink' : 'paper';
  });
  useEffect(() => {
    if (localStorage.getItem('hermes.readerPaletteManual') === 'true') return;
    setReaderPalette(settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'ink' : 'paper');
  }, [settings.theme]);
  useEffect(() => {
    const updateQuickLookup = () => setQuickLookupEnabled(localStorage.getItem('hermes.quickLookupEnabled') !== 'false');
    window.addEventListener('hermes:quick-lookup-setting', updateQuickLookup);
    return () => window.removeEventListener('hermes:quick-lookup-setting', updateQuickLookup);
  }, []);
  useEffect(() => {
    const updateReaderPalette = () => setReaderPalette(localStorage.getItem('hermes.readerPalette') === 'ink' ? 'ink' : 'paper');
    window.addEventListener('hermes:reader-palette-setting', updateReaderPalette);
    return () => window.removeEventListener('hermes:reader-palette-setting', updateReaderPalette);
  }, []);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const recentChapter = useMemo(() => savedChapters.reduce<(typeof savedChapters)[number] | null>(
    (latest, chapter) => !latest || chapter.savedAt > latest.savedAt ? chapter : latest, null
  ), [savedChapters]);

  useEffect(() => {
    try {
      localStorage.setItem(READING_MODE_KEY, String(isReadingMode));
    } catch {
      // Reading mode persistence is optional when browser storage is unavailable.
    }
  }, [isReadingMode]);
  useEffect(() => {
    const openSource = () => setIsReadingMode(false);
    window.addEventListener('hermes:open-source', openSource);
    return () => window.removeEventListener('hermes:open-source', openSource);
  }, []);

  // Modal Lưu Chương Thông Minh vào /local/Hermes/Lib/[Tên Truyện]/[Tên Chương]
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [saveNovelId, setSaveNovelId] = useState<string>('');
  const [saveChapterPrefix, setSaveChapterPrefix] = useState<string>('Chương 1');
  const [saveChapterName, setSaveChapterName] = useState<string>('');
  const [isInlineCreateNovel, setIsInlineCreateNovel] = useState(false);
  const [inlineNovelTitle, setInlineNovelTitle] = useState('');
  const [inlineNovelAuthor, setInlineNovelAuthor] = useState('');
  const [inlineNovelGenre, setInlineNovelGenre] = useState('Huyền huyễn / Dị giới');
  const [inlineNovelCover, setInlineNovelCover] = useState(PRESET_COVERS[0]);

  // Audio Speech state
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // Đồng bộ bôi đen 2 chiều: Danh sách token IDs đang được highlight tương ứng
  const [syncedTokenIds, setSyncedTokenIds] = useState<Set<string>>(new Set());

  // Danh sách từ được người dùng chọn đổi nghĩa trong chương hiện tại
  const [tokenOverrides, setTokenOverrides] = useState<Record<string, string>>({});

  // Trạng thái làm mới bản dịch thủ công khi cập nhật từ điển/names
  const [refreshTick, setRefreshTick] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Tùy chọn đặt làm nghĩa ưu tiên trong từ điển Vietphrase (khi chọn nghĩa thay thế)
  const [savePriorityToDict, setSavePriorityToDict] = useState<boolean>(false);

  // Selection Floating Action Bar State
  const [selectionInfo, setSelectionInfo] = useState<{
    text: string;
    source: 'chinese' | 'vietphrase' | null;
    x: number;
    y: number;
    visible: boolean;
    targetToken?: TranslatedToken;
    alternatives?: string[];
    chineseOriginal?: string;
    hanvietText?: string;
    vietphraseText?: string;
  }>({ text: '', source: null, x: 0, y: 0, visible: false });
  const [pendingDictionaryAction, setPendingDictionaryAction] = useState<'ignore' | 'delete' | null>(null);
  useEffect(() => { if (!selectionInfo.visible) setPendingDictionaryAction(null); }, [selectionInfo.visible]);

  // Tỷ lệ phần trăm chia giữa 2 khung Trung & Vietphrase (15% - 85%)
  const [splitPercent, setSplitPercent] = useState<number>(() => readSourceSplit(typeof window !== 'undefined' ? window.innerWidth >= 768 : true));
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isMdScreen, setIsMdScreen] = useState(typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  const splitPercentRef = useRef(splitPercent);

  const containerRef = useRef<HTMLDivElement>(null);
  const viewModeMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const readerHeaderRef = useRef<HTMLDivElement>(null);
  const [readerHeaderHeight, setReaderHeaderHeight] = useState(48);
  useEffect(() => {
    if (!isViewModeMenuOpen && !isMoreMenuOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!viewModeMenuRef.current?.contains(event.target as Node)) setIsViewModeMenuOpen(false);
      if (!moreMenuRef.current?.contains(event.target as Node)) setIsMoreMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsViewModeMenuOpen(false);
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isViewModeMenuOpen, isMoreMenuOpen]);
  useEffect(() => {
    const header = readerHeaderRef.current;
    if (!header) return;
    const observer = new ResizeObserver(() => setReaderHeaderHeight(header.getBoundingClientRect().height));
    setReaderHeaderHeight(header.getBoundingClientRect().height);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const splitPaneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chineseTextareaRef = useRef<HTMLTextAreaElement>(null);
  const vietphraseScrollRef = useRef<HTMLDivElement>(null);
  const isScrollingRef = useRef<'chinese' | 'vietphrase' | null>(null);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const restoringEditScrollRef = useRef(false);
  const editViewportRef = useRef<{
    source: string; chineseTop: number; readerTop: number;
    anchorId?: string; anchorOffset?: number;
  } | null>(null);

  const rememberEditViewport = () => {
    const reader = vietphraseScrollRef.current;
    const textarea = chineseTextareaRef.current;
    if (!reader || !textarea) return;
    const top = reader.getBoundingClientRect().top;
    const anchor = Array.from(reader.querySelectorAll<HTMLElement>('[id^="p-reader-"]'))
      .find(paragraph => paragraph.getBoundingClientRect().bottom > top);
    editViewportRef.current = {
      source: inputChinese, chineseTop: textarea.scrollTop, readerTop: reader.scrollTop,
      anchorId: anchor?.id, anchorOffset: anchor ? anchor.getBoundingClientRect().top - top : undefined,
    };
  };

  // Cuộn đồng bộ hai chiều (Synchronized Scrolling)
  const [isSyncScroll, setIsSyncScroll] = useState<boolean>(() => {
    try {
      return readConvertPreference('convert_sync_scroll') !== 'false';
    } catch {
      return true;
    }
  });

  // Tìm và thay thế nhanh trong chương
  const [isFindReplaceOpen, setIsFindReplaceOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [saveToDictOnReplace, setSaveToDictOnReplace] = useState(true);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Tự động cuộn theo giọng đọc TTS (paragraph highlighting)
  const [activeReadingParagraphIndex, setActiveReadingParagraphIndex] = useState<number | null>(null);


  // Measure the workspace itself: the phone frame can be narrow on a wide PC.
  useLayoutEffect(() => {
    const workspace = splitPaneRef.current;
    if (!workspace) return;
    const updateLayoutMode = (measuredWidth?: number) => {
      const width = measuredWidth && measuredWidth > 0 ? measuredWidth : workspace.getBoundingClientRect().width || window.innerWidth;
      setIsMdScreen(width >= 768);
    };
    updateLayoutMode();
    const observer = new ResizeObserver(([entry]) => updateLayoutMode(entry.contentRect.width));
    const handleWindowResize = () => updateLayoutMode();
    observer.observe(workspace);
    window.addEventListener('resize', handleWindowResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, []);

  useEffect(() => {
    const restored = readSourceSplit(isMdScreen);
    splitPercentRef.current = restored;
    setSplitPercent(restored);
  }, [isMdScreen]);

  const persistSplitPercent = (percent: number) => {
    try {
      localStorage.setItem(isMdScreen ? SOURCE_SPLIT_DESKTOP_KEY : SOURCE_SPLIT_MOBILE_KEY, String(percent));
    } catch {}
  };

  const applySplitPercent = (percent: number, persist = false) => {
    const clamped = Math.max(15, Math.min(85, Math.round(percent)));
    splitPercentRef.current = clamped;
    setSplitPercent(clamped);
    if (persist) persistSplitPercent(clamped);
  };

  // Xử lý kéo thả đường kẻ tiếp xúc giữa Trung và Vietphrase
  const handleDividerPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsDraggingSplit(true);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleDividerPointerMove = (e: React.PointerEvent) => {
    if (!isDraggingSplit || !splitPaneRef.current) return;
    const rect = splitPaneRef.current.getBoundingClientRect();
    const isHorizontal = isMdScreen;

    let percent = 50;
    if (isHorizontal) {
      const offsetX = e.clientX - rect.left;
      percent = (offsetX / rect.width) * 100;
    } else {
      const offsetY = e.clientY - rect.top;
      percent = (offsetY / rect.height) * 100;
    }

    const minimum = isHorizontal ? 15 : Math.min(50, Math.max(15, (140 / Math.max(rect.height, 1)) * 100));
    applySplitPercent(Math.max(minimum, percent));
  };

  const handleDividerPointerUp = (e: React.PointerEvent) => {
    if (isDraggingSplit) {
      setIsDraggingSplit(false);
      persistSplitPercent(splitPercentRef.current);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handleDividerDoubleClick = () => {
    applySplitPercent(50, true);
    showToast('Đã đặt lại tỷ lệ chia 50:50');
  };

  const handleDividerKeyDown = (event: React.KeyboardEvent) => {
    const decrease = isMdScreen ? event.key === 'ArrowLeft' : event.key === 'ArrowUp';
    const increase = isMdScreen ? event.key === 'ArrowRight' : event.key === 'ArrowDown';
    if (!decrease && !increase) return;
    event.preventDefault();
    applySplitPercent(splitPercentRef.current + (increase ? 5 : -5), true);
  };

  // Sync activeRawText from context
  useEffect(() => {
    if (activeRawText) setInputChinese(activeRawText);
  }, [activeRawText]);

  useEffect(() => {
    if (activeChapterTitle) setChapterTitle(activeChapterTitle);
  }, [activeChapterTitle]);

  useEffect(() => {
    if (activeNovelTitle) setNovelTitle(activeNovelTitle);
  }, [activeNovelTitle]);

  // Execute Translation Engine
  const styleChoice = settings.translationStyle || 'neutral';
  const setStyleChoice = (choice: TranslationStyleChoice) => updateSettings({ translationStyle: resolveTranslationStyle([], choice) });
  const styleNovel = novelsList.find(novel => novel.id === activeNovelId);
  const styleTags = styleNovel?.genres?.length ? styleNovel.genres : [styleNovel?.genre || ''];
  const translationStyle = styleChoice;
  const translation = useMemo(() => {
    return convertText(inputChinese, namesList, vietphraseMap, {
      prioritizeNames: settings.prioritizeNames,
      capitalizeSentences: settings.capitalizeSentences,
      namesMainMap, customPhienAm: phienAmMap, customLuatNhan: luatNhanMap,
      customPronouns: pronounsMap,
      style: translationStyle,
      customIgnored: ignoredPhrasesList,
    });
  }, [inputChinese, dictionaryStyleRevision, namesMainMap, phienAmMap, namesList, vietphraseMap, luatNhanMap, pronounsMap, ignoredPhrasesList, settings.prioritizeNames, settings.capitalizeSentences, refreshTick, translationStyle]);

  const currentQuickTranslation = useMemo(() => {
    if (!inputChinese.trim()) return null;
    // HTMLTextAreaElement normalizes CRLF/CR to LF in its value. Use the same
    // representation for segment offsets, otherwise every line break shifts
    // the synchronized selection by one character (e.g. 第1870章 -> 1870章請).
    const source = inputChinese.replace(/\r\n?/g, '\n');
    const detailed = quickTranslateOneMeaningForBatchDetailed(source, namesList, vietphraseMap, {
      namesMainMap, phienAmMap, luatNhanMap, pronounsMap,
      ignoredPhrases: ignoredPhrasesList,
      translationAlgorithm: settings.quickTranslationAlgorithm,
      wrapType: settings.quickVietphraseWrapType,
      prioritizedName: settings.prioritizeNames,
      capitalizeLines: settings.capitalizeSentences,
    });
    return { source, vietphrase: detailed.text, segments: detailed.segments, hanviet: translation.hanvietText };
  }, [inputChinese, namesList, vietphraseMap, namesMainMap, phienAmMap, luatNhanMap, pronounsMap, ignoredPhrasesList, settings.quickTranslationAlgorithm, settings.quickVietphraseWrapType, settings.prioritizeNames, settings.capitalizeSentences, translation.hanvietText, refreshTick]);

  // Dictionary edits can reflow the whole chapter. Restore before paint and
  // prevent programmatic source scrolling from driving synchronized scrolling.
  useLayoutEffect(() => {
    const saved = editViewportRef.current;
    const reader = vietphraseScrollRef.current;
    const textarea = chineseTextareaRef.current;
    if (!saved || !reader || !textarea) return;
    if (saved.source !== inputChinese) { editViewportRef.current = null; return; }
    restoringEditScrollRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    isScrollingRef.current = null;
    const restore = () => {
      const anchor = saved.anchorId ? document.getElementById(saved.anchorId) : null;
      reader.scrollTop = anchor && saved.anchorOffset !== undefined
        ? reader.scrollTop + anchor.getBoundingClientRect().top - reader.getBoundingClientRect().top - saved.anchorOffset
        : saved.readerTop;
      textarea.scrollTop = saved.chineseTop;
    };
    restore();
    const frame = requestAnimationFrame(() => {
      restore();
      restoringEditScrollRef.current = false;
      if (!inspectModal.isOpen) editViewportRef.current = null;
    });
    return () => { cancelAnimationFrame(frame); restoringEditScrollRef.current = false; };
  }, [translation, tokenOverrides, inspectModal.isOpen, inputChinese]);
  const activeAiTranslation = aiTranslation?.sourceText === inputChinese && aiTranslation.style === translationStyle
    ? aiTranslation.text : null;
  const aiParagraphs = useMemo(
    () => activeAiTranslation?.split(/\n\s*\n/).map(paragraph => paragraph.trim()).filter(Boolean) || [],
    [activeAiTranslation],
  );

  const detectedHeading = useMemo(() => detectChapterHeading(inputChinese), [inputChinese]);
  const quickTranslationBodyStart = detectedHeading && inputChinese.trimStart().startsWith(detectedHeading.raw)
    ? Math.max(0, inputChinese.indexOf('\n') + 1)
    : 0;

  // Keep the recognized number outside the translation engine: Latin text is
  // otherwise tokenized into separate characters ("C h ư ơ n g").
  const convertedChapterTitle = useMemo(() => {
    if (!detectedHeading) return '';
    const conv = convertText(detectedHeading.name, namesList, vietphraseMap, {
      prioritizeNames: settings.prioritizeNames,
      capitalizeSentences: settings.capitalizeSentences,
      namesMainMap, customPhienAm: phienAmMap, customLuatNhan: luatNhanMap,
      customPronouns: pronounsMap,
      style: translationStyle,
      customIgnored: ignoredPhrasesList,
    });
    const name = /[\u3400-\u9fff]/.test(detectedHeading.name)
      ? conv.fullText.trim() || detectedHeading.name : detectedHeading.name;
    return name ? `${detectedHeading.prefix}: ${name}` : detectedHeading.prefix;
  }, [detectedHeading, dictionaryStyleRevision, namesMainMap, phienAmMap, namesList, vietphraseMap, luatNhanMap, pronounsMap, ignoredPhrasesList, settings.prioritizeNames, settings.capitalizeSentences, refreshTick, translationStyle]);

  // Toàn văn Vietphrase đã áp dụng các lựa chọn đổi nghĩa của người dùng (tokenOverrides)
  const effectiveTranslationText = useMemo(() => {
    if (viewMode === 'ai' && activeAiTranslation) return activeAiTranslation;
    if (currentQuickTranslation && Object.keys(tokenOverrides).length === 0) return currentQuickTranslation.vietphrase;
    if (Object.keys(tokenOverrides).length === 0) {
      return translation.fullText;
    }
    return translation.paragraphs
      .map(p => formatTranslatedTokens(p.tokens, tokenOverrides))
      .join('\n\n');
  }, [translation, tokenOverrides, viewMode, activeAiTranslation, currentQuickTranslation]);

  // Danh sách đoạn văn bản (paragraphs) đã áp dụng tokenOverrides dùng cho TTS tuần tự
  const effectiveParagraphs = useMemo(() => {
    if (viewMode === 'ai' && activeAiTranslation) return aiParagraphs;
    if (currentQuickTranslation && Object.keys(tokenOverrides).length === 0) return currentQuickTranslation.vietphrase.split(/\r?\n\s*\r?\n/);
    return translation.paragraphs.map(p => formatTranslatedTokens(p.tokens, tokenOverrides));
  }, [translation.paragraphs, tokenOverrides, viewMode, activeAiTranslation, aiParagraphs, currentQuickTranslation]);

  const readableParagraphIndexes = useMemo(() => effectiveParagraphs.flatMap((text, index) => text.trim() ? [index] : []), [effectiveParagraphs]);
  const readingPosition = Math.max(0, readableParagraphIndexes.indexOf(activeReadingParagraphIndex ?? readableParagraphIndexes[0]));
  const [showVoiceSetup, setShowVoiceSetup] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(() => !!speechService.getVietnameseVoice());
  useEffect(() => {
    const update = () => setVoiceAvailable(!!speechService.getVietnameseVoice());
    window.speechSynthesis?.addEventListener('voiceschanged', update);
    update();
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', update);
  }, []);
  const canReadAloud = (viewMode === 'vietphrase' || viewMode === 'parallel') && readableParagraphIndexes.length > 0
    || viewMode === 'ai' && !!activeAiTranslation && readableParagraphIndexes.length > 0;

  useEffect(() => {
    speechService.stop();
    setIsSpeaking(false);
    setIsPaused(false);
    setActiveReadingParagraphIndex(null);
    return () => speechService.stop();
  }, [effectiveParagraphs]);

  useEffect(() => {
    if (viewMode === 'hanviet' || viewMode === 'chinese') {
      speechService.stop();
      setIsSpeaking(false);
      setIsPaused(false);
      setActiveReadingParagraphIndex(null);
    }
  }, [viewMode]);


  const showToast = (msg: string, isError: boolean = false) => {
    background.notify(msg, isError);
  };

  // Nút 1: Mở và dịch file văn bản (.txt và .docx)
  const handleTriggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileName = file.name;
    if (!/\.(txt|docx)$/i.test(fileName)) {
      showToast('Chỉ hỗ trợ tệp TXT hoặc DOCX. Hãy chuyển DOC sang DOCX trước khi mở.', true);
      e.target.value = '';
      return;
    }
    const isDocx = fileName.toLowerCase().endsWith('.docx');

    setIsLoadingFile(true);
    showToast(`Đang đọc tệp ${fileName}...`);

    try {
      let extractedText = '';

      if (isDocx) {
        const arrayBuffer = await file.arrayBuffer();
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ arrayBuffer });
        extractedText = result.value;
      } else {
        extractedText = await readTextFile(file);
      }

      if (!extractedText.trim()) {
        showToast('Tệp không có nội dung văn bản.', true);
        setIsLoadingFile(false);
        return;
      }

      const detectedTitle = detectChapterHeading(extractedText)?.raw || '';

      setInputChinese(extractedText);
      setIsReadingMode(true);
      setActiveRawText(extractedText);
      setTokenOverrides({});
      setChapterTitle(detectedTitle);
      setActiveChapterTitle(detectedTitle);
      handleStopSpeech();

      showToast(`✓ Đã mở "${fileName}" thành công!`);
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi đọc file. Vui lòng kiểm tra lại định dạng tệp!', true);
    } finally {
      setIsLoadingFile(false);
      if (e.target) e.target.value = '';
    }
  };

  // Nút 2: Dán từ clipboard
  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInputChinese(text);
        setIsReadingMode(true);
        setActiveRawText(text);
        setTokenOverrides({});
        const title = detectChapterHeading(text)?.raw || '';
        setChapterTitle(title);
        setActiveChapterTitle(title);
        handleStopSpeech();
        showToast('✓ Đã dán nội dung từ Clipboard!');
      } else {
        showToast('Clipboard không có văn bản.', true);
      }
    } catch {
      chineseTextareaRef.current?.focus();
      showToast('Không đọc được clipboard. Dùng Ctrl+V hoặc nhấn giữ ô nhập để dán.', true);
    }
  };

  // Nút 3: Sao chép chương vừa dịch (kèm tiêu đề tiếng Việt đã convert)
  const handleCopyChapter = async () => {
    if (!inputChinese.trim()) {
      showToast('Chưa có nội dung để sao chép!');
      return;
    }
    if (viewMode === 'ai' && !activeAiTranslation) {
      showToast('Hãy dịch AI lại cho nội dung và văn phong hiện tại trước.', true);
      return;
    }

    const currentTranslationText = viewMode === 'hanviet' ? currentQuickTranslation?.hanviet || translation.hanvietText : effectiveTranslationText;
    const displayTitle = viewMode === 'chinese' ? chapterTitle : convertedChapterTitle;
    const formattedContent = `${novelTitle ? `[Bộ truyện]: ${novelTitle}\n` : ''}${displayTitle ? `[Chương]: ${displayTitle}\n` : ''}\n------------------------------------\n\n${currentTranslationText}`;

    try {
      await navigator.clipboard.writeText(formattedContent);
      showToast('✓ Đã sao chép chương vào Clipboard!');
    } catch {
      showToast('Không sao chép được. Hãy cấp quyền clipboard hoặc tải file .txt.', true);
    }
  };

  // Nút Làm mới (Refresh) bản dịch - recalculate ngay lập tức khi vừa cập nhật từ điển/names
  const handleRefreshTranslation = () => {
    if (!inputChinese.trim() || isRefreshing) return;
    setIsRefreshing(true);
    setRefreshTick(prev => prev + 1);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 400);
  };

  const handleAiTranslate = async () => {
    const sourceText = inputChinese;
    if (!sourceText.trim() || isAiTranslating) return;
    setIsAiTranslating(true);
    try {
      const apiKey = await getActiveGeminiApiKey();
      const translated = await translateWithGemini(apiKey, sourceText, STYLE_LABELS[translationStyle]);
      if (sourceText !== inputChinese) return;
      setAiTranslation({ sourceText, style: translationStyle, text: translated });
      setViewMode('ai');
      showToast('Đã dịch bằng Gemini');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không dịch được bằng Gemini.', true);
    } finally {
      setIsAiTranslating(false);
    }
  };

  // Nút 4: Lưu thành file văn bản (.txt)
  const handleSaveAsTxtFile = () => {
    if (!inputChinese.trim()) {
      showToast('Chưa có nội dung chương để lưu file!');
      return;
    }
    if (viewMode === 'ai' && !activeAiTranslation) {
      showToast('Hãy dịch AI lại cho nội dung và văn phong hiện tại trước.', true);
      return;
    }

    const currentTranslationText = viewMode === 'hanviet' ? currentQuickTranslation?.hanviet || translation.hanvietText : effectiveTranslationText;
    const displayTitle = viewMode === 'chinese' ? chapterTitle : convertedChapterTitle;
    const formattedContent = `${novelTitle || 'Tiểu Thuyết'}\n${displayTitle || 'Chương Dịch'}\nXuất bản ngày: ${new Date().toLocaleDateString('vi-VN')}\n====================================\n\n${currentTranslationText}`;

    const cleanTitle = (displayTitle || 'chuong_dich')
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
      .trim()
      .replace(/\s+/g, '_');

    const blob = new Blob([formattedContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${cleanTitle}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast(`✓ Đã lưu file ${cleanTitle}.txt!`);
  };

  // Nút 5: Xóa nội dung nhập
  const handleClearInput = () => {
    setInputChinese('');
    setActiveRawText('');
    setChapterTitle('');
    setActiveChapterTitle('');
    setCurrentMatchIndex(0);
    setSelectionInfo(prev => ({ ...prev, visible: false }));
    setTokenOverrides({});
    handleStopSpeech();
    setSyncedTokenIds(new Set());
    showToast('Đã xóa nội dung nhập.');
  };

  // Handle TTS với cơ chế đọc tuần tự từng đoạn tránh bị ngắt 15s và tự động cuộn
  const handleToggleSpeech = () => {
    if (!canReadAloud) return;
    if (!voiceAvailable) { setShowVoiceSetup(true); return; }
    if (isSpeaking) {
      if (isPaused) {
        speechService.resume();
        setIsPaused(false);
      } else {
        speechService.pause();
        setIsPaused(true);
      }
    } else {
      speechService.speakParagraphs(effectiveParagraphs, settings.ttsRate, {
        onParagraphChange: (index) => {
          setActiveReadingParagraphIndex(index);
          const el = document.getElementById(`p-reader-${index}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        },
        onStart: () => {
          setIsSpeaking(true);
          setIsPaused(false);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setIsPaused(false);
          setActiveReadingParagraphIndex(null);
        },
        onError: (error) => {
          setIsSpeaking(false);
          setIsPaused(false);
          setActiveReadingParagraphIndex(null);
          showToast(String(error), true);
        }
      }, activeReadingParagraphIndex ?? readableParagraphIndexes[0]);
    }
  };

  const handleStopSpeech = () => {
    speechService.stop();
    setIsSpeaking(false);
    setIsPaused(false);
    setActiveReadingParagraphIndex(null);
  };

  const handleSeekSpeech = (direction: -1 | 1) => {
    if (!canReadAloud) return;
    const target = readableParagraphIndexes[readingPosition + direction];
    if (target === undefined) return;
    if (isSpeaking) speechService.seekParagraph(target);
    else {
      setActiveReadingParagraphIndex(target);
      document.getElementById(`p-reader-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Mở hộp thoại lưu chương thông minh vào Tủ Truyện
  const handleOpenSaveModal = () => {
    if (!inputChinese.trim()) {
      showToast('Lỗi', true);
      return;
    }
    if (viewMode === 'ai' && !activeAiTranslation) {
      showToast('Hãy dịch AI lại cho nội dung và văn phong hiện tại trước.', true);
      return;
    }

    // Tự động bóc tách số chương và tên chương từ header đã convert
    const effectiveTitle = convertedChapterTitle;
    const parsed = parseChapterHeader(effectiveTitle);
    setSaveChapterPrefix(parsed.prefix);
    setSaveChapterName(parsed.name);

    // Mặc định chọn bộ truyện
    if (activeNovelId && novelsList.some(n => n.id === activeNovelId)) {
      setSaveNovelId(activeNovelId);
      setIsInlineCreateNovel(false);
    } else if (novelsList.length > 0) {
      setSaveNovelId(novelsList[0].id);
      setIsInlineCreateNovel(false);
    } else {
      setSaveNovelId('');
      setIsInlineCreateNovel(true);
      setInlineNovelTitle(novelTitle !== 'Tiểu Thuyết' ? novelTitle : '');
    }

    setIsSaveModalOpen(true);
  };

  // Xác nhận lưu chương vào thư viện
  const handleConfirmSave = async () => {
    if (!inputChinese.trim()) {
      showToast('Lỗi', true);
      return;
    }

    let finalNovelId = saveNovelId;
    let finalNovelTitle = novelTitle;

    // Nếu người dùng chọn tạo bộ truyện mới ngay trong modal
    if (isInlineCreateNovel) {
      if (!inlineNovelTitle.trim()) {
        showToast('Lỗi', true);
        return;
      }

      try {
        finalNovelId = novelsList.find(book => book.title.toLowerCase() === inlineNovelTitle.trim().toLowerCase())?.id || await addNovel({
          title: inlineNovelTitle.trim(),
          author: inlineNovelAuthor.trim() || 'Khuyết danh',
          genre: inlineNovelGenre,
          coverUrl: inlineNovelCover,
          description: '',
        });
        finalNovelTitle = inlineNovelTitle.trim();
        setActiveNovelTitle(finalNovelTitle);
        setActiveNovelId(finalNovelId);
      } catch {
        showToast('Lỗi', true);
        return;
      }
    } else {
      const existingNovel = novelsList.find(n => n.id === saveNovelId);
      if (existingNovel) {
        finalNovelTitle = existingNovel.title;
        setActiveNovelTitle(existingNovel.title);
        setActiveNovelId(existingNovel.id);
      } else if (!saveNovelId && novelsList.length === 0) {
        showToast('Lỗi', true);
        return;
      }
    }

    const prefix = saveChapterPrefix.trim() || 'Chương';
    const name = saveChapterName.trim();
    // Tiêu đề chương luôn đi kèm tên chương bên cạnh: "Chương 30: Nguy Kịch"
    const fullChapterTitle = name ? `${prefix}: ${name}` : prefix;

    try {
      const incoming = {
        novelId: finalNovelId || undefined,
        title: fullChapterTitle,
        chapterPrefix: prefix,
        chapterName: name,
        novelTitle: finalNovelTitle,
        originalText: inputChinese,
        vietphraseText: effectiveTranslationText,
        hanvietText: currentQuickTranslation?.hanviet || translation.hanvietText,
      };
      const match = findLibraryChapter(savedChapters, incoming);
      if (match && !window.confirm(`Thư viện đã có “${match.title}”. Ghi đè bằng bản dịch mới?`)) return;
      await saveChapter(incoming, match ? { duplicatePolicy: 'overwrite', overwriteIds: [match.id] } : { duplicatePolicy: 'overwrite', overwriteIds: [] });

      setIsSaveModalOpen(false);
      setIsInlineCreateNovel(false);
      // Quy chuẩn thông báo khi lưu thành công: "Đã lưu" (không phát âm thanh)
      showToast('Đã lưu');
    } catch {
      // Thông báo khi lỗi: "Lỗi" màu đỏ
      showToast('Lỗi', true);
    }
  };

  // Cuộn đồng bộ hai chiều (Synchronized Scrolling) giữa ô tiếng Trung & Vietphrase
  const handleChineseScroll = () => {
    if (restoringEditScrollRef.current || !isSyncScroll || isScrollingRef.current === 'vietphrase') return;
    const textarea = chineseTextareaRef.current;
    const reader = vietphraseScrollRef.current;
    if (!textarea || !reader) return;

    isScrollingRef.current = 'chinese';
    const scrollMax = textarea.scrollHeight - textarea.clientHeight;
    if (scrollMax > 0) {
      const ratio = textarea.scrollTop / scrollMax;
      reader.scrollTop = ratio * (reader.scrollHeight - reader.clientHeight);
    }

    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isScrollingRef.current = null;
    }, 80);
  };

  const handleVietphraseScroll = () => {
    if (restoringEditScrollRef.current || !isSyncScroll || isScrollingRef.current === 'chinese') return;
    const textarea = chineseTextareaRef.current;
    const reader = vietphraseScrollRef.current;
    if (!textarea || !reader) return;

    isScrollingRef.current = 'vietphrase';
    const scrollMax = reader.scrollHeight - reader.clientHeight;
    if (scrollMax > 0) {
      const ratio = reader.scrollTop / scrollMax;
      textarea.scrollTop = ratio * (textarea.scrollHeight - textarea.clientHeight);
    }

    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isScrollingRef.current = null;
    }, 80);
  };

  // Danh sách các chương đã lưu thuộc bộ truyện hiện tại
  const currentNovelChapters = useMemo(() => {
    if (!activeNovelId) return [];
    return savedChapters
      .filter(ch => ch.novelId === activeNovelId)
      .sort((a, b) => a.title.localeCompare(b.title, 'vi', { numeric: true }) || a.savedAt - b.savedAt);
  }, [savedChapters, activeNovelId]);

  const currentChapterIndex = useMemo(() => {
    if (currentNovelChapters.length === 0) return -1;
    return currentNovelChapters.findIndex(
      ch => inputChinese.trim().length > 0 && ch.originalText === inputChinese
    );
  }, [currentNovelChapters, inputChinese]);

  const handlePrevChapter = useCallback(() => {
    if (currentNovelChapters.length > 0 && currentChapterIndex > 0) {
      const prevCh = currentNovelChapters[currentChapterIndex - 1];
      setInputChinese(prevCh.originalText);
      setChapterTitle(prevCh.title);
      setActiveChapterTitle(prevCh.title);
      setActiveRawText(prevCh.originalText);
      setTokenOverrides({});
      speechService.stop();
      setIsSpeaking(false);
      setIsPaused(false);
      setActiveReadingParagraphIndex(null);
      showToast(`Đã mở: ${prevCh.title}`);
      return;
    }

    showToast('Không có chương trước trong thư viện.', true);
  }, [currentNovelChapters, currentChapterIndex, chapterTitle, setActiveChapterTitle, setActiveRawText]);

  const handleNextChapter = useCallback(() => {
    if (currentNovelChapters.length > 0 && currentChapterIndex >= 0 && currentChapterIndex < currentNovelChapters.length - 1) {
      const nextCh = currentNovelChapters[currentChapterIndex + 1];
      setInputChinese(nextCh.originalText);
      setChapterTitle(nextCh.title);
      setActiveChapterTitle(nextCh.title);
      setActiveRawText(nextCh.originalText);
      setTokenOverrides({});
      speechService.stop();
      setIsSpeaking(false);
      setIsPaused(false);
      setActiveReadingParagraphIndex(null);
      showToast(`Đã mở: ${nextCh.title}`);
      return;
    }

    showToast('Không có chương tiếp theo trong thư viện.', true);
  }, [currentNovelChapters, currentChapterIndex, chapterTitle, setActiveChapterTitle, setActiveRawText]);

  // Tìm và thay thế
  const findMatches = useMemo(() => {
    if (!findQuery.trim()) return [];
    const matches: number[] = [];
    let pos = 0;
    while ((pos = inputChinese.indexOf(findQuery, pos)) !== -1) {
      matches.push(pos);
      pos += findQuery.length || 1;
    }
    return matches;
  }, [inputChinese, findQuery]);

  const highlightChineseMatch = (startIndex: number, length: number) => {
    const textarea = chineseTextareaRef.current;
    if (textarea) {
      textarea.focus();
      textarea.setSelectionRange(startIndex, startIndex + length);
      const lineCount = inputChinese.substring(0, startIndex).split('\n').length;
      const totalLines = inputChinese.split('\n').length;
      if (totalLines > 0) {
        textarea.scrollTop = (lineCount / totalLines) * textarea.scrollHeight - textarea.clientHeight / 2;
      }
    }
  };

  const handleNextMatch = () => {
    if (findMatches.length === 0) return;
    const nextIdx = (currentMatchIndex + 1) % findMatches.length;
    setCurrentMatchIndex(nextIdx);
    highlightChineseMatch(findMatches[nextIdx], findQuery.length);
  };

  const handlePrevMatch = () => {
    if (findMatches.length === 0) return;
    const prevIdx = (currentMatchIndex - 1 + findMatches.length) % findMatches.length;
    setCurrentMatchIndex(prevIdx);
    highlightChineseMatch(findMatches[prevIdx], findQuery.length);
  };

  const handleReplaceOne = () => {
    if (!findQuery.trim() || findMatches.length === 0) {
      showToast('Không tìm thấy từ cần thay thế', true);
      return;
    }
    const targetPos = findMatches[currentMatchIndex] ?? findMatches[0];
    const newText = inputChinese.slice(0, targetPos) + replaceQuery + inputChinese.slice(targetPos + findQuery.length);
    setInputChinese(newText);
    setActiveRawText(newText);
    setTokenOverrides({});
    handleStopSpeech();

    if (saveToDictOnReplace && replaceQuery.trim()) {
      addVietphrase(findQuery.trim(), replaceQuery.trim());
    }
    showToast(`Đã thay thế "${findQuery}"`);
  };

  const handleReplaceAll = () => {
    if (!findQuery.trim()) {
      showToast('Vui lòng nhập từ cần tìm', true);
      return;
    }
    const count = findMatches.length;
    if (count === 0) {
      showToast('Không tìm thấy kết quả phù hợp', true);
      return;
    }
    const newText = inputChinese.split(findQuery).join(replaceQuery);
    setInputChinese(newText);
    setActiveRawText(newText);
    setTokenOverrides({});
    setCurrentMatchIndex(0);
    handleStopSpeech();

    if (saveToDictOnReplace && replaceQuery.trim()) {
      addVietphrase(findQuery.trim(), replaceQuery.trim());
    }
    showToast(`Đã thay thế tất cả ${count} vị trí`);
  };

  // Hệ thống phím tắt nhanh (Hotkeys)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 's') {
          e.preventDefault();
          handleOpenSaveModal();
        } else if (key === 'c') {
          e.preventDefault();
          handleCopyChapter();
        } else if (key === 'r') {
          e.preventDefault();
          handleRefreshTranslation();
        } else if (key === 'f') {
          e.preventDefault();
          setIsFindReplaceOpen(prev => !prev);
        } else if (key === 'k') {
          e.preventDefault();
          setIsSyncScroll(prev => {
            const next = !prev;
            try { localStorage.setItem('convert_sync_scroll', String(next)); } catch {}
            showToast(next ? 'Đã bật cuộn đồng bộ' : 'Đã tắt cuộn đồng bộ');
            return next;
          });
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrevChapter();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNextChapter();
        } else if (key === 'p') {
          e.preventDefault();
          handleToggleSpeech();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handlePrevChapter, 
    handleNextChapter, 
    handleToggleSpeech,
    inputChinese, 
    chapterTitle, 
    novelTitle, 
    viewMode, 
    translation, 
    effectiveTranslationText,
    isSpeaking,
    isPaused,
    activeReadingParagraphIndex,
    canReadAloud
  ]);

  // Chỉ gọi tra cứu khi click từ ở tiếng Trung
  const handleChineseTokenClick = (tok: TranslatedToken) => {
    if (tok.isPunctuation) return;
    rememberEditViewport();
    openInspectModal(tok.original, tok.translated, tok.category as any || (tok.isName ? 'Nhân vật' : 'Khác'), tok.isName ? 'name' : 'vietphrase', translationStyle);
  };

  // Đồng bộ bôi đen hai chiều (Bidirectional Highlighting) & Nhận diện đa nghĩa
  const handleTextSelection = (source: 'chinese' | 'vietphrase') => {
    if (inspectModal.isOpen) return;
    const ta = chineseTextareaRef.current;
    let selectedText = '';
    let selStart = -1;
    let selEnd = -1;
    let rectX = window.innerWidth / 2;
    let rectY = 100;

    if (source === 'chinese' && ta && ta.selectionStart !== ta.selectionEnd) {
      selStart = ta.selectionStart;
      selEnd = ta.selectionEnd;
      selectedText = ta.value.substring(selStart, selEnd).trim();
      const taRect = ta.getBoundingClientRect();
      rectX = Math.max(20, Math.min(window.innerWidth - 200, taRect.left + taRect.width / 2));
      rectY = Math.max(70, taRect.top + 30);
    } else {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        setSelectionInfo(prev => ({ ...prev, visible: false }));
        setSyncedTokenIds(new Set());
        return;
      }
      selectedText = selection.toString().trim();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        rectX = rect.left + rect.width / 2;
        rectY = rect.top - 10;
      }
    }

    if (!selectedText || selectedText.length < 1) {
      setSelectionInfo(prev => ({ ...prev, visible: false }));
      setSyncedTokenIds(new Set());
      return;
    }

    // Tìm các token tương ứng với đoạn vừa bôi đen
    const matchedTokenIds = new Set<string>();
    let targetTok: TranslatedToken | undefined = undefined;
    let matchedSourceStart: number | undefined;
    let matchedSourceEnd: number | undefined;
    const matchedSourceParts: string[] = [];
    const matchedReaderElements: HTMLElement[] = [];

    if (source === 'vietphrase') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        // 1. Quét các phần tử span[data-token-id] giao thoa TRỰC TIẾP với vùng bôi đen (selection range)
        try {
          const containerEl = vietphraseScrollRef.current;
          if (containerEl) {
            const spans = containerEl.querySelectorAll<HTMLElement>('[data-token-id], [data-source-start][data-source-end]');
            spans.forEach((span, spanIndex) => {
              const tokenRange = document.createRange();
              tokenRange.selectNodeContents(span);
              // `Range.intersectsNode()` treats a boundary-touching sibling as
              // selected in some Chromium versions. Compare the actual text
              // ranges so adjacent spaces/punctuation cannot leak into the
              // synchronized highlight.
              const intersects =
                range.compareBoundaryPoints(Range.END_TO_START, tokenRange) < 0 &&
                range.compareBoundaryPoints(Range.START_TO_END, tokenRange) > 0;
              if (intersects) {
                const tId = span.dataset.tokenId;
                if (tId) matchedTokenIds.add(tId);
                const sourceStart = Number(span.dataset.sourceStart);
                const sourceEnd = Number(span.dataset.sourceEnd);
                if (Number.isInteger(sourceStart) && Number.isInteger(sourceEnd)) {
                  matchedSourceStart = matchedSourceStart === undefined ? sourceStart : Math.min(matchedSourceStart, sourceStart);
                  matchedSourceEnd = matchedSourceEnd === undefined ? sourceEnd : Math.max(matchedSourceEnd, sourceEnd);
                  matchedTokenIds.add(`quick-${spanIndex}`);
                  if (span.dataset.sourceText) matchedSourceParts.push(span.dataset.sourceText);
                  matchedReaderElements.push(span);
                }
              }
            });
          }
        } catch {}

        // 2. Nếu selection nằm hoàn toàn bên trong 1 token duy nhất
        if (matchedTokenIds.size === 0 && matchedSourceStart === undefined) {
          let currNode: Node | null = selection.anchorNode;
          while (currNode && currNode !== document.body) {
            if (currNode instanceof HTMLElement && currNode.dataset) {
              if (currNode.dataset.tokenId) {
                matchedTokenIds.add(currNode.dataset.tokenId);
                break;
              }
              const sourceStart = Number(currNode.dataset.sourceStart);
              const sourceEnd = Number(currNode.dataset.sourceEnd);
              if (Number.isInteger(sourceStart) && Number.isInteger(sourceEnd)) {
                matchedSourceStart = sourceStart;
                matchedSourceEnd = sourceEnd;
                if (currNode.dataset.sourceText) matchedSourceParts.push(currNode.dataset.sourceText);
                break;
              }
            }
            currNode = currNode.parentNode;
          }
          if (matchedTokenIds.size === 0 && selection.focusNode) {
            currNode = selection.focusNode;
            while (currNode && currNode !== document.body) {
              if (currNode instanceof HTMLElement && currNode.dataset) {
                if (currNode.dataset.tokenId) {
                  matchedTokenIds.add(currNode.dataset.tokenId);
                  break;
                }
                const sourceStart = Number(currNode.dataset.sourceStart);
                const sourceEnd = Number(currNode.dataset.sourceEnd);
                if (Number.isInteger(sourceStart) && Number.isInteger(sourceEnd)) {
                  matchedSourceStart = sourceStart;
                  matchedSourceEnd = sourceEnd;
                  if (currNode.dataset.sourceText) matchedSourceParts.push(currNode.dataset.sourceText);
                  break;
                }
              }
              currNode = currNode.parentNode;
            }
          }
        }
      }

      // 3. Fallback: Nếu không có thẻ span nào bắt được
      if (matchedTokenIds.size === 0) {
        const cleanSel = selectedText.trim().toLowerCase().replace(/\s+/g, ' ');
        for (let i = 0; i < translation.tokens.length; i++) {
          let accum = '';
          const candidateGroup: string[] = [];
          for (let j = i; j < Math.min(i + 8, translation.tokens.length); j++) {
            const tok = translation.tokens[j];
            if (tok.isPunctuation) continue;
            const currentVal = (tokenOverrides[tok.id] !== undefined ? tokenOverrides[tok.id] : tok.translated).trim().toLowerCase();
            accum = accum ? `${accum} ${currentVal}` : currentVal;
            candidateGroup.push(tok.id);
            if (accum === cleanSel || accum.replace(/\s+/g, '') === cleanSel.replace(/\s+/g, '')) {
              candidateGroup.forEach(id => matchedTokenIds.add(id));
              break;
            }
          }
          if (matchedTokenIds.size > 0) break;
        }
      }

      if (matchedTokenIds.size > 0) {
        const firstId = Array.from(matchedTokenIds)[0];
        targetTok = translation.tokens.find(t => t.id === firstId);

        // Align a partial Vietnamese selection to the complete rendered
        // segments, then select the exact corresponding Chinese source range.
        if (matchedReaderElements.length > 0 && matchedSourceStart !== undefined && matchedSourceEnd !== undefined) {
          const alignedRange = document.createRange();
          alignedRange.setStartBefore(matchedReaderElements[0]);
          alignedRange.setEndAfter(matchedReaderElements[matchedReaderElements.length - 1]);
          selection?.removeAllRanges();
          selection?.addRange(alignedRange);
          selectedText = matchedReaderElements.map(element => element.textContent || '').join('').trim();
          if (chineseTextareaRef.current) {
            const sourceTop = chineseTextareaRef.current.scrollTop;
            chineseTextareaRef.current.setSelectionRange(matchedSourceStart, matchedSourceEnd);
            chineseTextareaRef.current.scrollTop = sourceTop;
          }
        }
      }
    } else {
      // Người dùng bôi đen ở tiếng Trung:
      if (selStart !== -1 && selEnd !== -1) {
        // The reader renders Quick Translator segments, so synchronize against
        // those exact source ranges rather than the legacy converter tokens.
        // Highlight intersecting translations without expanding the Chinese
        // selection: a name can end inside a dictionary phrase (白峴南 | 面).
        // The exact user-selected text must remain the dictionary action target.
        const intersectingSegments = currentQuickTranslation?.segments
          .map((segment, index) => ({ segment, index }))
          .filter(({ segment }) => segment.sourceStart < selEnd && segment.sourceEnd > selStart) ?? [];

        if (intersectingSegments.length > 0) {
          intersectingSegments.forEach(({ index }) => matchedTokenIds.add(`quick-${index}`));
        } else {
          // Fallback for modes that do not render Quick Translator segments.
          for (const tok of translation.tokens) {
            if (tok.charStart !== undefined && tok.charEnd !== undefined && tok.charStart < selEnd && tok.charEnd > selStart) {
              matchedTokenIds.add(tok.id);
              if (!targetTok && !tok.isPunctuation && tok.charStart === selStart && tok.charEnd === selEnd) {
                targetTok = tok;
              }
            }
          }
        }
      }

      // Fallback theo chuỗi ký tự liền kề
      if (matchedTokenIds.size === 0) {
        const cleanCn = selectedText.trim().replace(/\s+/g, '');
        for (let i = 0; i < translation.tokens.length; i++) {
          let accum = '';
          const candidateGroup: string[] = [];
          for (let j = i; j < Math.min(i + 10, translation.tokens.length); j++) {
            const tok = translation.tokens[j];
            accum += tok.original;
            candidateGroup.push(tok.id);
            if (accum === cleanCn) {
              candidateGroup.forEach(id => matchedTokenIds.add(id));
              targetTok = translation.tokens[i];
              break;
            }
          }
          if (matchedTokenIds.size > 0) break;
        }
      }
    }

    setSyncedTokenIds(matchedTokenIds);

    // Trích xuất chữ Hán gốc tương ứng, nghĩa Vietphrase và tên Hán Việt viết hoa
    const orderedMatched = translation.tokens.filter(t => matchedTokenIds.has(t.id));
    let derivedChinese = '';
    let derivedHanviet = '';
    let derivedVietphrase = '';

    // Translate the exact highlighted Chinese range with the same engine and
    // dictionaries as the reader. A direct dictionary lookup alone only works
    // when the whole selection is one key; otherwise it used to fall back to
    // Han-Viet (or a meaning from just one nested token).
    const translateSelectedChinese = (value: string) => quickTranslateOneMeaningForBatchDetailed(
      value,
      namesList,
      vietphraseMap,
      {
        namesMainMap,
        phienAmMap,
        luatNhanMap,
        pronounsMap,
        ignoredPhrases: ignoredPhrasesList,
        translationAlgorithm: settings.quickTranslationAlgorithm,
        wrapType: 0,
        prioritizedName: settings.prioritizeNames,
        capitalizeLines: settings.capitalizeSentences,
      },
    ).text.trim();

    if (matchedSourceStart !== undefined && matchedSourceEnd !== undefined) {
      derivedChinese = matchedSourceParts.join('') || inputChinese.slice(matchedSourceStart, matchedSourceEnd);
      derivedVietphrase = selectedText;
      const lookup = inspectChinesePhrase(derivedChinese, namesList, vietphraseMap, { namesMainMap, customPhienAm: phienAmMap });
      derivedHanviet = lookup.hanviet;
    } else if (source === 'chinese') {
      // The highlight may cut through a dictionary token. The popup must show
      // exactly what the user selected instead of expanding to whole tokens.
      derivedChinese = selectedText;
      const lookup = inspectChinesePhrase(derivedChinese, namesList, vietphraseMap, {
        namesMainMap,
        customPhienAm: phienAmMap,
      });
      derivedVietphrase = translateSelectedChinese(derivedChinese) || lookup.existingVp || lookup.suggestedVietnamese || '';
      derivedHanviet = lookup.hanviet
        ? lookup.hanviet
            .trim()
            .split(/\s+/)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ')
        : '';
    } else if (orderedMatched.length > 0) {
      derivedChinese = orderedMatched.map(t => t.original).join('');
      derivedVietphrase = orderedMatched
        .map(t => (tokenOverrides[t.id] !== undefined ? tokenOverrides[t.id] : t.translated).trim())
        .filter(Boolean)
        .join(' ');
      derivedHanviet = orderedMatched
        .map(t => {
          if (t.hanviet) {
            return t.hanviet
              .trim()
              .split(/\s+/)
              .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
              .join(' ');
          }
          return '';
        })
        .filter(Boolean)
        .join(' ');
    } else {
      derivedChinese = selectedText;
      const lookup = inspectChinesePhrase(selectedText, namesList, vietphraseMap, { namesMainMap, customPhienAm: phienAmMap });
      derivedVietphrase = translateSelectedChinese(derivedChinese) || lookup.existingVp || lookup.suggestedVietnamese || '';
      derivedHanviet = lookup.hanviet
        ? lookup.hanviet
            .trim()
            .split(/\s+/)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ')
        : '';
    }

    // Tính danh sách nghĩa thay thế (khác nghĩa đang hiển thị)
    let availableAlternatives: string[] | undefined = undefined;
    if (targetTok && targetTok.alternatives && targetTok.alternatives.length > 1) {
      const currentMeaning = tokenOverrides[targetTok.id] !== undefined ? tokenOverrides[targetTok.id] : targetTok.translated;
      availableAlternatives = targetTok.alternatives.filter(
        alt => alt.trim().toLowerCase() !== currentMeaning.trim().toLowerCase()
      );
    }

    setSelectionInfo({
      text: selectedText,
      source,
      x: rectX,
      y: rectY,
      visible: true,
      targetToken: targetTok,
      alternatives: availableAlternatives,
      chineseOriginal: derivedChinese || undefined,
      hanvietText: derivedHanviet || undefined,
      vietphraseText: derivedVietphrase || undefined,
    });

    if (source === 'vietphrase' && ta) {
      const tokenStarts = orderedMatched.map(token => token.charStart).filter((value): value is number => value !== undefined);
      const tokenEnds = orderedMatched.map(token => token.charEnd).filter((value): value is number => value !== undefined);
      const sourceStart = matchedSourceStart ?? (tokenStarts.length ? Math.min(...tokenStarts) : undefined);
      const sourceEnd = matchedSourceEnd ?? (tokenEnds.length ? Math.max(...tokenEnds) : undefined);

      if (sourceStart !== undefined && sourceEnd !== undefined && sourceEnd > sourceStart) {
        // A browser only paints a textarea selection while it owns focus. The
        // VietPhrase side remains visibly marked by syncedTokenIds, so focusing
        // the source produces two simultaneous highlights. Preserve every
        // scroll position because focusing a textarea can otherwise jump it.
        const sourceScrollTop = ta.scrollTop;
        const readerScrollTop = vietphraseScrollRef.current?.scrollTop;
        const pageScrollX = window.scrollX;
        const pageScrollY = window.scrollY;
        ta.setSelectionRange(sourceStart, sourceEnd);
        ta.focus({ preventScroll: true });
        ta.scrollTop = sourceScrollTop;
        if (readerScrollTop !== undefined && vietphraseScrollRef.current) {
          vietphraseScrollRef.current.scrollTop = readerScrollTop;
        }
        window.scrollTo(pageScrollX, pageScrollY);
      }
    }
  };

  // Thay thế từ đang chọn bằng một nghĩa khác trong Vietphrase
  const handleSelectAlternativeMeaning = (tok: TranslatedToken, altMeaning: string) => {
    rememberEditViewport();
    setTokenOverrides(prev => ({
      ...prev,
      [tok.id]: altMeaning,
    }));

    if (savePriorityToDict && tok.original) {
      const raw = tok.rawVietphrase || vietphraseMap[tok.original] || (tok.alternatives ? tok.alternatives.join('/') : '');
      const reordered = reorderVietphraseMeanings(raw, altMeaning);
      addVietphrase(tok.original, reordered);
      showToast(`✓ Đã đổi sang "${altMeaning}" & lưu thứ tự ưu tiên vào từ điển!`);
    } else {
      showToast(`✓ Đã đổi sang "${altMeaning}"`);
    }

    setSelectionInfo(prev => ({ ...prev, visible: false }));
    setSyncedTokenIds(new Set());
    try {
      window.getSelection()?.removeAllRanges();
    } catch {}
  };

  // Dismiss selection menu when clicking outside
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('#selection-bubble-toolbar')) {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) {
          setSelectionInfo(prev => ({ ...prev, visible: false }));
          setSyncedTokenIds(new Set());
        }
      }
    };
    document.addEventListener('mousedown', handleGlobalClick);
    return () => document.removeEventListener('mousedown', handleGlobalClick);
  }, []);

  const fontClass = 'reader-vietnamese';
  const readerFontSize = Math.max(settings.fontSize, 18);
  const readerLineHeight = Math.max(settings.lineHeight, 1.75);

  const readerThemeClasses = {
    bg: 'bg-canvas', text: 'text-main', subtext: 'text-muted',
    border: 'border-line', card: 'bg-surface border-line text-main',
    bar: 'bg-surface border-line text-main', btn: 'bg-raised hover:bg-hover text-main border-line',
    pText: 'text-main',
  };

  const isLight = settings.theme === 'light';
  const isSepia = settings.theme === 'sepia';

  return (
    <div 
      ref={containerRef}
      className={`@container flex-1 min-w-0 flex flex-col h-full overflow-hidden relative transition-colors duration-150 ${readerThemeClasses.bg} ${readerThemeClasses.text}`}
    >
      {/* Hidden File Input for .txt and .docx */}
      <input
        type="file"
        ref={fileInputRef}
        accept=".txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Toast Notification Banner - Hỗ trợ chuẩn thông báo "Đã lưu" hoặc "Lỗi" màu đỏ */}
      {/* Floating Selection Tooltip Toolbar for Highlighted Words */}
      {quickLookupEnabled && selectionInfo.visible && !inspectModal.isOpen && createPortal(
        <div
          id="selection-bubble-toolbar"
          onMouseDown={event => {
            // Keep the source selection alive until the button's click fires.
            // Moving focus first can fire textarea onSelect and unmount this menu.
            if ((event.target as Element).closest('button')) event.preventDefault();
            event.stopPropagation();
          }}
          onMouseUp={event => event.stopPropagation()}
          onTouchEnd={event => event.stopPropagation()}
          onClickCapture={event => {
            if ((event.target as HTMLElement).closest('button')) rememberEditViewport();
          }}
          style={{
            position: 'fixed',
            left: `${Math.max(10, Math.min(window.innerWidth - 410, selectionInfo.x - 195))}px`,
            top: `${Math.max(12, Math.min(window.innerHeight - 260, selectionInfo.y - 220))}px`,
            zIndex: 60,
          }}
          role="dialog" aria-label="Tra cứu cụm từ đã chọn" className="flex w-[400px] max-w-[calc(100vw-20px)] max-h-[calc(100dvh-24px)] overflow-y-auto flex-col gap-3 p-3 bg-surface border border-line rounded-xl text-xs text-main"
        >
          <div className="space-y-1.5">
            <p className="text-lg leading-relaxed font-medium break-words" lang="zh">
              {selectionInfo.chineseOriginal || selectionInfo.text}
            </p>
            <p className="text-sm leading-relaxed text-muted break-words">
              {selectionInfo.hanvietText || inspectChinesePhrase(selectionInfo.chineseOriginal || selectionInfo.text, namesList, vietphraseMap, { namesMainMap, customPhienAm: phienAmMap }).hanviet || 'Chưa có phiên âm'}
            </p>
          </div>
          {selectionInfo.alternatives && selectionInfo.alternatives.length > 0 && selectionInfo.targetToken && (
            <div className="space-y-2 border-t border-line pt-3">
              <span className="text-muted">Nghĩa thay thế</span>
              <div className="flex flex-wrap gap-1.5">
                {selectionInfo.alternatives.map((meaning, index) => (
                  <button key={index} onClick={() => selectionInfo.targetToken && handleSelectAlternativeMeaning(selectionInfo.targetToken, meaning)} className="rounded-md border border-line px-2.5 py-1.5 text-main hover:bg-hover">{meaning}</button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-muted">
                <input type="checkbox" checked={savePriorityToDict} onChange={event => setSavePriorityToDict(event.target.checked)} className="accent-accent" />
                Đặt làm nghĩa ưu tiên trong từ điển
              </label>
            </div>
          )}
          {/* Hàng nút công cụ thao tác */}
          <div className="grid grid-cols-6 gap-1.5 border-t border-line pt-3 [&>button]:min-w-0 [&>button]:overflow-hidden [&>button]:px-1.5 [&>button]:gap-1 [&>button>span]:min-w-0 [&>button>span]:truncate [&>button>svg]:shrink-0">
            <button
              onClick={() => {
                const targetCn = selectionInfo.chineseOriginal || selectionInfo.text;
                const cleanVn = selectionInfo.source === 'vietphrase' ? selectionInfo.text.replace(/\s+/g, ' ').trim() : '';
                const targetVn = cleanVn || selectionInfo.hanvietText || selectionInfo.vietphraseText || '';
                openInspectModal(targetCn, targetVn, 'Nhân vật', 'name_main', translationStyle);
                setSelectionInfo(prev => ({ ...prev, visible: false }));
              }}
              className="studio-action col-span-2 w-full"
              title="Thêm từ đang chọn vào Name chính"
            >
              <BookmarkPlus size={13} />
              <span>Name chính</span>
            </button>

            <button
              onClick={() => {
                const targetCn = selectionInfo.chineseOriginal || selectionInfo.text;
                const cleanVn = selectionInfo.source === 'vietphrase' ? selectionInfo.text.replace(/\s+/g, ' ').trim() : '';
                const targetVn = cleanVn || selectionInfo.hanvietText || selectionInfo.vietphraseText || '';
                openInspectModal(targetCn, targetVn, 'Nhân vật', 'name', translationStyle);
                setSelectionInfo(prev => ({ ...prev, visible: false }));
              }}
              className="studio-action col-span-2 w-full"
              title="Thêm từ đang chọn vào Name phụ"
            >
              <BookmarkPlus size={13} />
              <span>Name phụ</span>
            </button>

            <button
              onClick={() => {
                const targetCn = selectionInfo.chineseOriginal || selectionInfo.text;
                const cleanVn = selectionInfo.source === 'vietphrase' 
                  ? selectionInfo.text.replace(/\s+/g, ' ').trim() 
                  : (selectionInfo.vietphraseText || '');
                const targetVn = cleanVn.toLowerCase();
                openInspectModal(targetCn, targetVn, 'Khác', 'vietphrase', translationStyle);
                setSelectionInfo(prev => ({ ...prev, visible: false }));
              }}
              className="studio-action col-span-2 w-full"
              title="Thêm vào từ điển Vietphrase"
            >
              <BookOpen size={13} />
              <span>VietPhrase</span>
            </button>

            <button
              onClick={() => setPendingDictionaryAction('ignore')}
              className="studio-action col-span-3 w-full"
              title="Thêm vào Tệp Bỏ qua (IgnoreChinesephrase.txt)"
            >
              <Plus size={13} /><span>Thêm bỏ qua</span>
            </button>

            <button
              onClick={() => setPendingDictionaryAction('delete')}
              className="studio-action col-span-3 w-full hover:text-danger"
              title="Xóa cụm từ này khỏi Tệp Name hoặc Vietphrase"
            >
              <Trash2 size={13} />
              <span>Xóa từ</span>
            </button>


          </div>
          {pendingDictionaryAction && (
            <div className="rounded-lg border border-line bg-raised text-main p-3 space-y-2" role="alertdialog" aria-label="Xác nhận thay đổi từ điển">
              <p className="leading-relaxed text-main">
                {pendingDictionaryAction === 'delete'
                  ? `Xóa "${selectionInfo.chineseOriginal || selectionInfo.text}" khỏi Name phụ và VietPhrase?`
                  : `Thêm "${selectionInfo.chineseOriginal || selectionInfo.text}" vào danh sách Bỏ qua?`}
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPendingDictionaryAction(null)} className="rounded-md border border-line px-3 py-1.5 text-muted hover:bg-hover hover:text-main">Hủy</button>
                <button
                  type="button"
                  onClick={() => {
                    const targetCn = selectionInfo.chineseOriginal || selectionInfo.text;
                    if (pendingDictionaryAction === 'delete') {
                      deletePhrase(targetCn);
                      showToast(`Đã xóa cụm "${targetCn}" khỏi Name phụ và VietPhrase`);
                    } else {
                      addIgnoredPhrase(targetCn);
                      showToast(`Đã thêm "${targetCn}" vào Tệp Bỏ qua`);
                    }
                    setPendingDictionaryAction(null);
                    setSelectionInfo(prev => ({ ...prev, visible: false }));
                  }}
                  className={`rounded-md px-3 py-1.5 font-medium ${pendingDictionaryAction === 'delete' ? 'bg-danger text-on-accent hover:brightness-105' : 'bg-warning-soft text-warning hover:brightness-105'}`}
                >
                  {pendingDictionaryAction === 'delete' ? 'Xóa từ' : 'Thêm bỏ qua'}
                </button>
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}

      {/* Top Controls Bar */}
      {(!isReadingMode || showReadingTools) && <div data-translate-toolbar className={`relative z-40 shrink-0 border-b p-2 px-3 flex flex-nowrap items-center justify-between gap-2 text-xs transition-colors [&_button]:shrink-0 [&_button]:disabled:opacity-35 [&_button]:disabled:pointer-events-none [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-cyan-400 [&_svg]:shrink-0 ${readerThemeClasses.bar}`}>
        <div role="group" aria-label="Công cụ văn bản" className="flex min-w-0 flex-1 items-center gap-1 overflow-visible @min-[900px]:gap-1.5">
          <button
            type="button"
            onClick={handleTriggerFileInput}
            disabled={isLoadingFile}
            className="h-10 w-10 rounded-lg bg-raised hover:bg-accent hover:text-main text-accent border border-line hover:border-accent flex items-center justify-center transition-all shadow-2xs group"
            title="Mở tệp (.txt, .docx)"
            aria-label="Mở tệp"
          >
            <FileUp size={15} className={isLoadingFile ? 'animate-bounce text-accent' : 'group-hover:scale-105 transition-transform'} />
          </button>

          <button
            type="button"
            onClick={handlePasteClipboard}
            className="h-10 w-10 rounded-lg bg-raised hover:bg-accent hover:text-main text-main border border-line hover:border-accent flex items-center justify-center transition-all shadow-2xs group"
            title="Dán từ clipboard"
            aria-label="Dán từ clipboard"
          >
            <ClipboardPaste size={15} className="text-accent group-hover:text-main transition-colors" />
          </button>

          <button
            type="button"
            onClick={handleCopyChapter}
            disabled={!inputChinese.trim()}
            className="h-10 w-10 rounded-lg bg-raised hover:bg-accent hover:text-main text-main border border-line hover:border-accent flex items-center justify-center transition-all shadow-2xs group"
            title="Sao chép bản dịch"
            aria-label="Sao chép bản dịch"
          >
            <Copy size={15} className="text-accent group-hover:text-main transition-colors" />
          </button>

          <button
            type="button"
            onClick={handleSaveAsTxtFile}
            disabled={!inputChinese.trim()}
            className="h-10 w-10 rounded-lg bg-raised hover:bg-success-soft text-main border border-line hover:border-success flex items-center justify-center transition-all shadow-2xs group"
            title="Lưu file .txt"
            aria-label="Lưu file .txt"
          >
            <Download size={15} className="text-success transition-colors" />
          </button>

          <div ref={moreMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsMoreMenuOpen(value => !value);
                setIsViewModeMenuOpen(false);
              }}
              className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors shadow-2xs ${
                isMoreMenuOpen ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-raised text-main hover:bg-hover'
              }`}
              title="Tùy chọn bản dịch"
              aria-label="Tùy chọn bản dịch"
              aria-haspopup="menu"
              aria-expanded={isMoreMenuOpen}
            >
              <Ellipsis size={20} />
            </button>

            {isMoreMenuOpen && (
              <div role="menu" aria-label="Công cụ bổ sung" className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-56 rounded-xl border border-line bg-surface p-1.5 text-main shadow-xl">
                <button
                  type="button"
                  role="menuitem"
                  data-toolbar-action="refresh"
                  disabled={isRefreshing || !inputChinese.trim()}
                  onClick={() => { handleRefreshTranslation(); setIsMoreMenuOpen(false); }}
                  className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-hover"
                >
                  <RefreshCw size={17} className={isRefreshing ? 'animate-spin text-accent' : 'text-muted'} />
                  <span className="flex-1 text-sm font-medium">Làm mới bản dịch</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-toolbar-action="clear"
                  disabled={!inputChinese.trim()}
                  onClick={() => { handleClearInput(); setIsMoreMenuOpen(false); }}
                  className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-danger hover:bg-danger-soft"
                >
                  <Trash2 size={17} />
                  <span className="flex-1 text-sm font-medium">Xóa nội dung</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-toolbar-action="find-replace"
                  onClick={() => { setIsFindReplaceOpen(value => !value); setIsMoreMenuOpen(false); }}
                  className={`flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-hover ${isFindReplaceOpen ? 'bg-accent-soft text-accent' : ''}`}
                >
                  <Replace size={17} />
                  <span className="flex-1 text-sm font-medium">Tìm và thay thế</span>
                  {isFindReplaceOpen && <Check size={15} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  data-toolbar-action="sync-scroll"
                  aria-checked={isSyncScroll}
                  onClick={() => {
                    setIsSyncScroll(previous => {
                      const next = !previous;
                      try { localStorage.setItem('convert_sync_scroll', String(next)); } catch {}
                      showToast(next ? 'Đã bật cuộn đồng bộ' : 'Đã tắt cuộn đồng bộ');
                      return next;
                    });
                    setIsMoreMenuOpen(false);
                  }}
                  className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-hover"
                >
                  {isSyncScroll ? <Link2 size={17} className="text-accent" /> : <Unlink2 size={17} className="text-muted" />}
                  <span className="flex-1 text-sm font-medium">Cuộn đồng bộ</span>
                  <span className="text-xs text-muted">{isSyncScroll ? 'Bật' : 'Tắt'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div ref={viewModeMenuRef} className="relative z-10 shrink-0 border-l border-line pl-2">
          <button
            type="button"
            onClick={() => {
              setIsViewModeMenuOpen(value => !value);
              setIsMoreMenuOpen(false);
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-accent/60 bg-accent-soft text-accent hover:bg-accent/20"
            title={`Chế độ bản dịch: ${viewMode === 'hanviet' ? 'Hán Việt' : viewMode === 'parallel' ? 'Song song' : 'Vietphrase'}`}
            aria-label={`Chọn chế độ bản dịch. Hiện tại: ${viewMode === 'hanviet' ? 'Hán Việt' : viewMode === 'parallel' ? 'Song song' : 'Vietphrase'}`}
            aria-haspopup="listbox"
            aria-expanded={isViewModeMenuOpen}
          >
            <TranslationModeIcon mode={viewMode === 'hanviet' || viewMode === 'parallel' ? viewMode : 'vietphrase'} />
          </button>

          {isViewModeMenuOpen && (
            <div role="listbox" aria-label="Chế độ bản dịch" className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-48 rounded-xl border border-line bg-surface p-1.5 text-main shadow-xl">
              {([
                ['vietphrase', 'Vietphrase', 'Dịch nghĩa tiếng Việt'],
                ['hanviet', 'Hán Việt', 'Phiên âm chữ Hán'],
                ['parallel', 'Song song', 'Đối chiếu bản gốc và bản dịch'],
              ] as const).map(([mode, label, description]) => (
                <button
                  key={mode}
                  type="button"
                  role="option"
                  data-translation-mode={mode}
                  aria-label={`${label}: ${description}`}
                  aria-selected={viewMode === mode}
                  onClick={() => { setViewMode(mode); setIsViewModeMenuOpen(false); }}
                  className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-hover"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-raised text-muted" aria-hidden="true">
                    <TranslationModeIcon mode={mode} size={22} />
                  </span>
                  <span className="flex-1"><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-muted">{description}</span></span>
                  {viewMode === mode && <Check size={15} className="text-accent" aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>}

      {/* Find & Replace Collapsible Panel */}
      {isFindReplaceOpen && (
        <div className="p-2.5 px-4 bg-surface border-b border-line flex flex-wrap items-center justify-between gap-2.5 text-xs animate-in slide-in-from-top-1 duration-150 shadow-md">
          <div className="flex flex-wrap items-center gap-2">
            {/* Find Input */}
            <div className="flex items-center gap-1.5 bg-canvas border border-line rounded-lg px-2 py-1">
              <Search size={14} className="text-muted" />
              <input
                type="text"
                placeholder="Tìm từ/tiếng Trung..."
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  setCurrentMatchIndex(0);
                }}
                className="bg-transparent text-main placeholder-subtle outline-none text-xs w-32 sm:w-44"
              />
              {findQuery && (
                <span className="text-xs text-muted px-1 font-mono">
                  {findMatches.length > 0 ? `${currentMatchIndex + 1}/${findMatches.length}` : '0'}
                </span>
              )}
              <button
                onClick={handlePrevMatch}
                disabled={findMatches.length === 0}
                className="p-0.5 text-muted hover:text-main disabled:opacity-30"
                title="Vị trí trước"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                onClick={handleNextMatch}
                disabled={findMatches.length === 0}
                className="p-0.5 text-muted hover:text-main disabled:opacity-30"
                title="Vị trí tiếp"
              >
                <ChevronRight size={13} />
              </button>
            </div>

            {/* Replace Input */}
            <div className="flex items-center gap-1.5 bg-canvas border border-line rounded-lg px-2 py-1">
              <Replace size={14} className="text-muted" />
              <input
                type="text"
                placeholder="Thay thế bằng..."
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                className="bg-transparent text-main placeholder-subtle outline-none text-xs w-32 sm:w-44"
              />
            </div>

            {/* Action Buttons */}
            <button
              onClick={handleReplaceOne}
              className="px-2.5 py-1 rounded-lg bg-raised hover:bg-hover text-main border border-line transition-colors font-medium"
            >
              Thay thế
            </button>
            <button
              onClick={handleReplaceAll}
              className="px-2.5 py-1 rounded-lg bg-accent hover:bg-accent text-main transition-colors font-medium shadow-2xs"
            >
              Thay tất cả
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Option to save to Vietphrase dictionary */}
            <label className="flex items-center gap-1.5 cursor-pointer text-muted hover:text-main select-none">
              <input
                type="checkbox"
                checked={saveToDictOnReplace}
                onChange={(e) => setSaveToDictOnReplace(e.target.checked)}
                className="rounded border-line bg-canvas text-accent focus:ring-0 w-3.5 h-3.5"
              />
              <span className="text-xs">Lưu vào từ điển Vietphrase</span>
            </label>

            <button
              onClick={() => setIsFindReplaceOpen(false)}
              className="p-1 text-muted hover:text-main rounded-md hover:bg-raised"
              title="Đóng thanh tìm kiếm"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace Split (Input & Reader) với thanh kéo thả điều chỉnh kích thước */}
      <div 
        ref={splitPaneRef} 
        data-translate-workspace
        className={`flex-1 min-h-0 min-w-0 flex ${isMdScreen ? 'flex-row' : 'flex-col'} overflow-hidden relative ${
          isDraggingSplit ? `select-none ${isMdScreen ? 'cursor-col-resize' : 'cursor-row-resize'}` : ''
        }`}
      >
        {/* Left / Top: Khung Trung */}
        {!isReadingMode && !isMdScreen && <button type="button" className="absolute inset-0 z-30 bg-black/45" aria-label="Đóng bản gốc" onClick={() => setIsReadingMode(true)} />}
        {!isReadingMode && (
           <div 
             data-source-pane
             data-source-collapsed={false}
             style={{
               width: isMdScreen ? `${splitPercent}%` : '100%',
               height: !isMdScreen ? '82%' : '100%',
               position: !isMdScreen ? 'absolute' : undefined,
               bottom: !isMdScreen ? 0 : undefined,
               zIndex: !isMdScreen ? 40 : undefined,
             }}
             className={`@container/source min-w-0 shrink-0 flex flex-col overflow-hidden transition-[height,background-color] duration-150 ${!isMdScreen ? 'rounded-t-2xl border-t border-line shadow-2xl' : ''} ${
               isLight ? 'bg-canvas/90 border-r border-line' : isSepia ? 'bg-surface/90 border-r border-line' : 'bg-surface/60'
             }`}
           >
            <div data-source-header style={{ height: isMdScreen ? readerHeaderHeight : 40 }} className={`shrink-0 px-3 py-1 ${isMdScreen ? 'border-b-0' : 'border-b'} flex items-center justify-between gap-2 text-xs transition-colors ${readerThemeClasses.bar}`}>
              <span title="Tiếng Trung" className="min-w-0 truncate font-semibold text-main">Tiếng Trung</span>
              <div className="flex shrink-0 items-center gap-1">
                <span title={`${inputChinese.length.toLocaleString('vi-VN')} chữ`} className="whitespace-nowrap text-xs tabular-nums opacity-75">
                  {inputChinese.length.toLocaleString('vi-VN')} chữ
                </span>
                <button type="button" onClick={() => setIsReadingMode(true)} className="grid h-10 min-w-10 place-items-center rounded-lg text-muted hover:bg-hover hover:text-main" title="Đóng bản gốc" aria-label="Đóng bản gốc"><X size={18} /></button>
              </div>
            </div>

            {/* Vùng soạn thảo tiếng Trung tự do */}
            <div className="flex-1 flex flex-col overflow-hidden bg-transparent">
              <textarea
                ref={chineseTextareaRef}
                value={inputChinese}
                onChange={(e) => {
                  setInputChinese(e.target.value);
                  setActiveRawText(e.target.value);
                }}
                onScroll={handleChineseScroll}
                // Programmatic selection/focus sync from the reader must not
                // reopen or move its popup. Handle completed user gestures only.
                onMouseUp={() => handleTextSelection('chinese')}
                onTouchEnd={() => handleTextSelection('chinese')}
                onKeyUp={(e) => {
                  if (e.key === 'Shift' || e.key.startsWith('Arrow')) {
                    handleTextSelection('chinese');
                  }
                }}
                placeholder="Nhập hoặc dán văn bản tiếng Trung vào đây..."
                className="flex-1 h-full w-full resize-none bg-transparent p-3 font-normal leading-relaxed text-main placeholder-subtle reader-chinese focus:outline-none focus:ring-0"
              />
            </div>
          </div>
        )}

        {/* Thanh kẻ tiếp xúc kéo thả (Draggable Split Divider) */}
        {!isReadingMode && isMdScreen && (
          <div
            data-split-divider
            role="separator"
            aria-label="Điều chỉnh tỷ lệ vùng nguồn và bản dịch"
            aria-orientation={isMdScreen ? 'vertical' : 'horizontal'}
            aria-valuemin={15}
            aria-valuemax={85}
            aria-valuenow={splitPercent}
            tabIndex={0}
            onPointerDown={handleDividerPointerDown}
            onPointerMove={handleDividerPointerMove}
            onPointerUp={handleDividerPointerUp}
            onPointerCancel={handleDividerPointerUp}
            onDoubleClick={handleDividerDoubleClick}
            onKeyDown={handleDividerKeyDown}
            className={`shrink-0 touch-none select-none relative z-30 flex items-center justify-center transition-colors group ${
              isMdScreen
                ? 'w-2 hover:w-2.5 cursor-col-resize h-full bg-raised hover:bg-accent/40 active:bg-accent border-x border-line/60'
                : 'h-2.5 hover:h-3 cursor-row-resize w-full bg-raised hover:bg-accent/40 active:bg-accent border-y border-line/60'
            } ${isDraggingSplit ? 'bg-accent ring-1 ring-accent' : ''}`}
            title="Kéo để chia tỷ lệ (Nhấp đúp: 50/50)"
          >
            {/* Grip handle indicator */}
            <div className={`rounded-full transition-colors ${
              isMdScreen ? 'w-1 h-8' : 'h-1 w-8'
            } ${isDraggingSplit ? 'bg-surface' : 'bg-hover group-hover:bg-accent-soft'}`} />
          </div>
        )}

        {/* Right / Bottom: Khung Vietphrase */}
        <div 
          style={{
            width: !isReadingMode && isMdScreen ? `${100 - splitPercent}%` : '100%',
            height: '100%',
          }}
          onMouseUp={() => handleTextSelection('vietphrase')}
          onTouchEnd={() => handleTextSelection('vietphrase')}
          data-reader-palette={readerPalette}
          className={`translation-reading-surface @container/reader flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden transition-colors duration-150 ${readerThemeClasses.bg} ${readerThemeClasses.text}`}
        >
          {/* Reader Action Bar */}
          {inputChinese.trim() && <div ref={readerHeaderRef} data-reader-header className={`min-h-12 shrink-0 px-3 py-1.5 ${isMdScreen ? 'border-b-0' : 'border-b'} grid auto-rows-[38px] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-xs transition-colors ${readerThemeClasses.bar}`}>
            <div className="min-w-0 flex flex-wrap items-center gap-1.5">
              <span className="font-semibold truncate">
                {viewMode === 'parallel' 
                  ? 'Song song'
                  : viewMode === 'hanviet' 
                    ? 'Hán Việt' 
                    : viewMode === 'chinese' 
                      ? 'Trung' 
                      : viewMode === 'ai'
                        ? 'Gemini AI'
                        : 'Vietphrase'}
              </span>
              <TranslationStyleSelect compact value={styleChoice} autoStyle={resolveTranslationStyle(styleTags, styleNovel?.translationStyle || 'auto')} tags={styleTags} onChange={setStyleChoice} />
            </div>

            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1 justify-self-end">
              {showVoiceSetup && <VoiceSetupDialog onClose={() => setShowVoiceSetup(false)} />}
              {/* TTS controls are only available for the Vietnamese translation. */}
              {(viewMode === 'vietphrase' || viewMode === 'parallel' || viewMode === 'ai') && <SpeechTransport speaking={isSpeaking} paused={isPaused} canRead={canReadAloud} previousDisabled={!voiceAvailable || !canReadAloud || readingPosition === 0} nextDisabled={!canReadAloud || readingPosition >= readableParagraphIndexes.length - 1} onToggle={handleToggleSpeech} onSeek={handleSeekSpeech} />}

              {(isSpeaking || activeReadingParagraphIndex !== null) && (
                <button
                  onClick={handleStopSpeech}
                  className="touch-target grid place-items-center rounded-md bg-raised hover:bg-danger-soft text-danger transition-colors"
                  title="Dừng đọc"
                  aria-label="Dừng đọc"
                >
                  <Square size={13} />
                </button>
              )}

              {/* Save to library */}
              <IconButton
                onClick={handleOpenSaveModal}
                className="touch-target grid place-items-center rounded-md text-muted hover:text-accent hover:bg-raised transition-colors"
                title="Lưu vào Thư viện"
                aria-label="Lưu vào Thư viện"
              >
                <BookmarkPlus size={15} />
              </IconButton>

              {/* Reading mode full screen */}
              <IconButton
                onClick={() => setIsReadingMode(!isReadingMode)}
                className="touch-target grid place-items-center text-muted hover:text-accent hover:bg-raised rounded-md transition-colors"
                title={isReadingMode ? 'Hiện ô nhập tiếng Trung' : 'Toàn màn hình đọc'}
                aria-label={isReadingMode ? 'Hiện ô nhập tiếng Trung' : 'Toàn màn hình đọc'}
              >
                {isReadingMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </IconButton>
            </div>
          </div>}

          {inputChinese.trim() && <div className="reader-title">
            <p>{activeNovelId ? novelTitle : 'Dịch nhanh'}{currentChapterIndex >= 0 ? ` / Chương ${currentChapterIndex + 1}` : ''}</p>
            <div className="flex items-start justify-between gap-3">
              <h2>{detectedHeading ? convertedChapterTitle : chapterTitle && chapterTitle !== 'Vietphrase' ? chapterTitle : 'Bản dịch'}</h2>
              <div className="reader-title-actions">
                <button type="button" onClick={() => setIsReadingMode(value => !value)} aria-expanded={!isReadingMode}>{isReadingMode ? 'Bản gốc' : 'Đóng bản gốc'}</button>
                <button type="button" onClick={() => setShowReadingTools(value => !value)} aria-expanded={showReadingTools}>Công cụ</button>
              </div>
            </div>
          </div>}

          {/* Reader Content Body */}
          <div 
            ref={vietphraseScrollRef}
            onScroll={handleVietphraseScroll}
            className="reader-content flex-1 overflow-y-auto space-y-4"
          >
            {(!activeAiTranslation && translation.paragraphs.length === 0) || !inputChinese.trim() ? (
              <section className="welcome-screen" aria-labelledby="welcome-title">
                <div className="welcome-content">
                  <p className="welcome-eyebrow">HERMES · DỊCH VÀ ĐỌC TRUYỆN</p>
                  <h2 id="welcome-title">Dịch truyện dễ dàng</h2>
                  <p className="welcome-description">Mở tệp truyện tiếng Trung để dịch và đọc ngay, hoặc dán văn bản cần dịch.</p>
                  <div className="welcome-actions">
                    <button type="button" className="welcome-action welcome-action-primary" onClick={handleTriggerFileInput} disabled={isLoadingFile}>
                      <FileIcon size={40} strokeWidth={1.6} aria-hidden="true" />
                      <span><strong>{isLoadingFile ? 'Đang mở tệp…' : 'Mở tệp truyện'}</strong><small>Hỗ trợ .txt và .docx</small></span>
                    </button>
                    <button type="button" className="welcome-action welcome-action-secondary" onClick={handlePasteClipboard}>
                      <Clipboard size={30} strokeWidth={1.8} aria-hidden="true" /><strong>Dán văn bản</strong>
                    </button>
                  </div>
                  <button type="button" className="welcome-manual" onClick={() => { setIsReadingMode(false); requestAnimationFrame(() => chineseTextareaRef.current?.focus()); }}>Hoặc tự nhập bản gốc <ChevronRight size={16} aria-hidden="true" /></button>
                  {recentChapter && <div className="welcome-recent">
                    <h3>Tiếp tục đọc</h3>
                    <button type="button" className="welcome-recent-card" onClick={() => {
                      setActiveRawText(recentChapter.originalText);
                      setActiveChapterTitle(recentChapter.title);
                      setActiveNovelTitle(recentChapter.novelTitle || novelsList.find(book => book.id === recentChapter.novelId)?.title || 'Tiểu thuyết');
                      setActiveNovelId(recentChapter.novelId || '');
                    }}>
                      <BookOpen size={24} aria-hidden="true" />
                      <span><strong>{recentChapter.novelTitle || novelsList.find(book => book.id === recentChapter.novelId)?.title || 'Truyện đã lưu'}</strong><small>{recentChapter.title}</small></span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </div>}
                  {!recentChapter && novelsList.length > 0 && <div className="welcome-recent">
                    <h3>Thư viện của bạn</h3>
                    <button type="button" className="welcome-recent-card" onClick={() => setActiveTab('library')}>
                      <BookOpen size={24} aria-hidden="true" /><span><strong>{novelsList.length} truyện đã lưu</strong><small>Mở thư viện để đọc tiếp</small></span><ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </div>}
                </div>
              </section>
            ) : viewMode === 'ai' ? (
              activeAiTranslation ? (
                <div className={`${fontClass} space-y-4 select-text`} style={{ fontSize: `${readerFontSize}px`, lineHeight: readerLineHeight }}>
                  {aiParagraphs.map((paragraph, index) => (
                    <p
                      key={index}
                      id={`p-reader-${index}`}
                      className={readerThemeClasses.pText}
                      style={settings.customTextColor ? { color: settings.customTextColor } : undefined}
                    >
                      {normalizeReaderTypography(paragraph)}
                    </p>
                  ))}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-muted">
                  <Sparkles size={28} className="text-accent" />
                  <p className="text-sm text-main">{isAiTranslating ? 'Đang dịch bằng Gemini...' : 'Chưa có bản dịch AI cho nội dung này'}</p>
                  {!isAiTranslating && (
                    <button type="button" onClick={() => void handleAiTranslate()} className="mt-1 inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-main hover:brightness-110">
                      <Sparkles size={14} />Dịch bằng Gemini
                    </button>
                  )}
                </div>
              )
            ) : currentQuickTranslation && (viewMode === 'vietphrase' || viewMode === 'hanviet') ? (
              <div className={`${fontClass} select-text whitespace-pre-wrap`} style={{ fontSize: `${readerFontSize}px`, lineHeight: readerLineHeight, color: settings.customTextColor || undefined }}>
                {viewMode === 'vietphrase'
                  ? currentQuickTranslation.segments.filter(segment => segment.sourceEnd > quickTranslationBodyStart).map((segment, index, bodySegments) => <span
                      key={`${segment.sourceStart}-${segment.sourceEnd}-${index}`}
                      data-source-start={segment.sourceStart}
                      data-source-end={segment.sourceEnd}
                      data-source-text={currentQuickTranslation.source.slice(segment.sourceStart, segment.sourceEnd)}
                      className={syncedTokenIds.has(`quick-${index}`) ? 'sync-highlight font-semibold ring-1 ring-accent/80 rounded-xs' : undefined}
                    >{normalizeReaderSegment(segment.text, index > 0 ? bodySegments[index - 1].text : '')}</span>)
                  : translation.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex} id={`p-reader-${paragraphIndex}`} className="mb-4 last:mb-0">
                      {paragraph.tokens.map((tok, tokIdx) => <React.Fragment key={tok.id}>
                        {separatorBeforeHanvietToken(paragraph.tokens, tokIdx)}
                        {renderHanvietReadingToken(tok, syncedTokenIds.has(tok.id), settings.customTextColor)}
                      </React.Fragment>)}
                    </p>)}
              </div>
            ) : viewMode === 'parallel' ? (
              // Song song view: Two-column / aligned paragraphs
              <div className="space-y-6">
                {translation.paragraphs.map((p, idx) => (
                  <div 
                    key={idx} 
                    id={`p-reader-${idx}`}
                    className={`grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl border transition-all duration-300 ${
                      activeReadingParagraphIndex === idx
                        ? isLight 
                          ? 'bg-accent-soft border-accent ring-2 ring-accent' 
                          : isSepia 
                            ? 'bg-surface border-warning ring-2 ring-warning/40'
                            : 'bg-accent-soft/40 border-accent ring-2 ring-accent/30'
                        : isLight 
                          ? 'bg-surface border-line' 
                          : isSepia 
                            ? 'bg-surface border-line' 
                            : 'bg-surface/50 border-line/60'
                    }`}
                  >
                    <div className={`reader-chinese text-sm text-muted leading-relaxed border-b md:border-b-0 md:border-r border-line pb-2 md:pb-0 md:pr-3`}>
                      {p.tokens.map(tok => {
                        const isSynced = syncedTokenIds.has(tok.id);
                        return (
                          <span
                            key={tok.id}
                            onClick={() => handleChineseTokenClick(tok)}
                            className={`cursor-pointer px-0.5 rounded-xs ${
                              isSynced ? 'sync-highlight ring-1 ring-accent' : ''
                            }`}
                          >
                            {tok.original}
                          </span>
                        );
                      })}
                    </div>
                    <div 
                      className={`${fontClass} leading-relaxed`}
                      style={{ 
                        fontSize: `${readerFontSize}px`,
                        lineHeight: readerLineHeight,
                        color: settings.customTextColor || undefined
                      }}
                    >
                      {/* Ở phần Vietphrase: Không có sự kiện click mở popup */}
                      {p.tokens.map((tok, tokIdx) => {
                        const isPunc = tok.isPunctuation || [',', '.', '!', '?', ';', ':', ')', ']', '}', '”', '"', "'"].includes(tok.translated);
                        return (
                          <React.Fragment key={tok.id}>
                            {separatorBeforeToken(p.tokens, tokIdx, tokenOverrides)}
                            {renderPureReadingToken(tok, syncedTokenIds.has(tok.id), settings.theme, tokenOverrides[tok.id], settings.customTextColor)}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : viewMode === 'chinese' ? (
              // Chinese view: with interactive token inspection
              <div 
                className={`reader-chinese leading-loose space-y-4`}
                style={{ fontSize: `${Math.max(settings.fontSize + 2, 18)}px`, lineHeight: readerLineHeight }}
              >
                {detectedHeading && (
                  <h2 className="text-lg font-bold text-accent mb-2 border-b border-line pb-2">
                    {detectedHeading.raw}
                  </h2>
                )}

                {translation.paragraphs.map((p, pIdx) => {
                  const isCurrentReading = activeReadingParagraphIndex === pIdx;
                  return (
                    <p 
                      key={pIdx} 
                      id={`p-reader-${pIdx}`}
                      className={`text-main transition-all duration-300 ${
                        isCurrentReading ? 'bg-accent-soft/40 border-l-4 border-accent pl-3 py-1.5 rounded-r-lg' : ''
                      }`}
                    >
                      {p.tokens.map(tok => {
                        const isSynced = syncedTokenIds.has(tok.id);
                        if (tok.isPunctuation) {
                          return <span key={tok.id}>{tok.original}</span>;
                        }

                        return (
                          <span
                            key={tok.id}
                            onClick={() => handleChineseTokenClick(tok)}
                            className={`cursor-pointer px-0.5 rounded-xs transition-colors ${
                              isSynced 
                                ? 'sync-highlight ring-1 ring-accent'
                                : tok.isName 
                                  ? 'text-accent font-medium hover:bg-raised' 
                                  : 'hover:bg-raised text-main'
                            }`}
                            title={`Dịch: ${tok.translated} | HV: ${tok.hanviet} | Bấm để tra/thêm Name`}
                          >
                            {tok.original}
                          </span>
                        );
                      })}
                    </p>
                  );
                })}
              </div>
            ) : (
              // Vietphrase or Hanviet view
              <div 
                className={`${fontClass} space-y-4 select-text`}
                style={{ fontSize: `${readerFontSize}px`, lineHeight: readerLineHeight }}
              >
                {/* Tiêu đề chương đã tự động convert sang tiếng Việt */}
                {detectedHeading && (
                  <h2 className={`text-lg font-bold mb-2 pb-2 border-b ${
                    settings.theme === 'light' || settings.theme === 'sepia' 
                      ? 'text-accent border-line' 
                      : 'text-accent border-line'
                  }`}>
                    {viewMode === 'hanviet' 
                      ? `${detectedHeading.prefix}${detectedHeading.name ? `: ${convertText(detectedHeading.name, namesList, vietphraseMap, { namesMainMap, customPhienAm: phienAmMap }).hanvietText}` : ''}`
                      : convertedChapterTitle}
                  </h2>
                )}

                {translation.paragraphs.map((p, pIdx) => {
                  const isCurrentReading = activeReadingParagraphIndex === pIdx;
                  return (
                    <p 
                      key={pIdx} 
                      id={`p-reader-${pIdx}`}
                      className={`${readerThemeClasses.pText} transition-all duration-300 ${
                        isCurrentReading 
                          ? isLight 
                            ? 'bg-accent-soft/90 border-l-4 border-accent pl-3 py-1.5 rounded-r-lg ring-1 ring-accent shadow-xs' 
                            : isSepia 
                              ? 'bg-surface border-l-4 border-warning pl-3 py-1.5 rounded-r-lg ring-1 ring-warning/40 shadow-xs'
                              : 'bg-accent-soft/40 border-l-4 border-accent pl-3 py-1.5 rounded-r-lg ring-1 ring-accent/30 shadow-xs'
                          : ''
                      }`}
                      style={settings.customTextColor ? { color: settings.customTextColor } : undefined}
                    >
                      {viewMode === 'hanviet'
                        ? p.tokens.map((tok, tokIdx) => (
                            <React.Fragment key={tok.id}>
                              {separatorBeforeHanvietToken(p.tokens, tokIdx)}
                              {renderHanvietReadingToken(tok, syncedTokenIds.has(tok.id), settings.customTextColor)}
                            </React.Fragment>
                          ))
                        // Ở phần Vietphrase: Không có sự kiện click mở popup
                        : p.tokens.map((tok, tokIdx) => {
                            const isPunc = tok.isPunctuation || [',', '.', '!', '?', ';', ':', ')', ']', '}', '”', '"', "'"].includes(tok.translated);
                            return (
                              <React.Fragment key={tok.id}>
                                {separatorBeforeToken(p.tokens, tokIdx, tokenOverrides)}
                                {renderPureReadingToken(tok, syncedTokenIds.has(tok.id), settings.theme, tokenOverrides[tok.id], settings.customTextColor)}
                              </React.Fragment>
                            );
                          })}
                    </p>
                  );
                })}
              </div>
            )}
          </div>
          {inputChinese.trim() && <div className="translation-chapter-footer" role="group" aria-label="Điều hướng chương">
            <button type="button" onClick={handlePrevChapter} disabled={currentChapterIndex <= 0} aria-label="Chương trước">‹ <span className="hidden sm:inline">Chương trước</span></button>
            <span>{currentChapterIndex >= 0 ? `${currentChapterIndex + 1} / ${currentNovelChapters.length}` : 'Bản dịch hiện tại'}</span>
            <button type="button" onClick={handleNextChapter} disabled={currentChapterIndex < 0 || currentChapterIndex >= currentNovelChapters.length - 1} aria-label="Chương sau"><span className="hidden sm:inline">Chương sau</span> ›</button>
          </div>}
        </div>
      {isMdScreen && !isReadingMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 z-40 border-t border-line"
          style={{ top: readerHeaderHeight - 1 }}
        />
      )}
      </div>

      {/* Modal Lưu Chương Thông Minh vào /local/Hermes/Lib */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-surface border border-line rounded-2xl shadow-2xl p-5 text-main flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-accent-soft/80 border border-accent/60 text-accent">
                  <BookmarkPlus size={16} />
                </div>
                <h3 className="font-bold text-base text-main">
                  Lưu Chương Vào Tủ Truyện
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsSaveModalOpen(false);
                  setIsInlineCreateNovel(false);
                }}
                className="p-1 rounded-lg text-muted hover:text-main hover:bg-raised transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Thông tin đường dẫn lưu trữ cố định theo thiết bị */}
            <div className="p-2.5 rounded-xl bg-canvas border border-line flex items-start gap-2 text-xs text-muted">
              <Folder size={15} className="text-accent shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="text-muted block">Đường dẫn tệp trong bộ nhớ máy:</span>
                <span className="font-mono text-accent break-all select-all">
                  /local/Hermes/Lib/{
                    isInlineCreateNovel 
                      ? (inlineNovelTitle.trim() || 'Tieu_Thuyet') 
                      : (novelsList.find(n => n.id === saveNovelId)?.title || novelTitle || 'Tieu_Thuyet')
                  }/{saveChapterPrefix.trim() || 'Chuong'}_{saveChapterName.trim() || '1'}.txt
                </span>
              </div>
            </div>

            {/* Chọn bộ truyện hoặc Tạo truyện mới */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-main">
                  Bộ truyện:
                </label>
                {!isInlineCreateNovel ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsInlineCreateNovel(true);
                      setInlineNovelTitle(novelTitle !== 'Tiểu Thuyết' ? novelTitle : '');
                    }}
                    className="text-xs text-accent hover:text-accent flex items-center gap-1 font-medium transition-colors"
                  >
                    <Plus size={13} />
                    <span>Tạo truyện mới</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsInlineCreateNovel(false)}
                    className="text-xs text-muted hover:text-main transition-colors"
                  >
                    Chọn truyện có sẵn
                  </button>
                )}
              </div>

              {!isInlineCreateNovel ? (
                <div>
                  <select
                    value={saveNovelId}
                    onChange={(e) => setSaveNovelId(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-accent"
                  >
                    {novelsList.map(n => (
                      <option key={n.id} value={n.id}>
                        {n.title} {n.author ? `(${n.author})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                /* Form tạo truyện mới trực tiếp tại chỗ */
                <div className="p-3 rounded-xl bg-canvas/70 border border-line space-y-2.5">
                  <div>
                    <label className="block text-xs text-muted mb-1">
                      Tên bộ truyện <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      value={inlineNovelTitle}
                      onChange={(e) => setInlineNovelTitle(e.target.value)}
                      placeholder="Ví dụ: Đấu La Đại Lục"
                      className="w-full bg-surface border border-line rounded-lg px-2.5 py-1.5 text-xs text-main focus:outline-none focus:border-accent"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-muted mb-1">
                        Tác giả
                      </label>
                      <input
                        type="text"
                        value={inlineNovelAuthor}
                        onChange={(e) => setInlineNovelAuthor(e.target.value)}
                        placeholder="Ví dụ: Đường Gia Tam Thiếu"
                        className="w-full bg-surface border border-line rounded-lg px-2.5 py-1.5 text-xs text-main focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-muted mb-1">
                        Thể loại
                      </label>
                      <select
                        value={inlineNovelGenre}
                        onChange={(e) => setInlineNovelGenre(e.target.value)}
                        className="w-full bg-surface border border-line rounded-lg px-2 py-1.5 text-xs text-main focus:outline-none focus:border-accent"
                      >
                        <option value="Huyền huyễn / Dị giới">Huyền huyễn</option>
                        <option value="Tiên hiệp / Tu chân">Tiên hiệp</option>
                        <option value="Đô thị / Dị năng">Đô thị</option>
                        <option value="Khoa huyễn / Mạt thế">Khoa huyễn</option>
                        <option value="Võng du / Đồng nhân">Võng du</option>
                        <option value="Kiếm hiệp / Cổ điển">Kiếm hiệp</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-muted mb-1">
                      Chọn ảnh bìa mẫu
                    </label>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {PRESET_COVERS.map((cov, idx) => (
                        <img
                          key={idx}
                          src={cov}
                          alt="Cover"
                          onClick={() => setInlineNovelCover(cov)}
                          className={`w-10 h-14 object-cover rounded-md cursor-pointer shrink-0 border transition-all ${
                            inlineNovelCover === cov
                              ? 'border-accent ring-2 ring-accent/50 scale-105'
                              : 'border-line opacity-60 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Tiêu đề & Tên chương (Tự động bắt từ header đã dịch) */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-main">
                Thông tin chương đã dịch:
              </label>

              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-5">
                  <label className="block text-xs text-muted mb-1">
                    Số / Tiền tố
                  </label>
                  <input
                    type="text"
                    value={saveChapterPrefix}
                    onChange={(e) => setSaveChapterPrefix(e.target.value)}
                    placeholder="Chương 30"
                    className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-accent font-medium"
                  />
                </div>

                <div className="col-span-7">
                  <label className="block text-xs text-muted mb-1 flex items-center justify-between">
                    <span>Tên chương</span>
                    <span className="text-xs text-accent font-mono">Tự động bắt</span>
                  </label>
                  <input
                    type="text"
                    value={saveChapterName}
                    onChange={(e) => setSaveChapterName(e.target.value)}
                    placeholder="Nguy Kịch"
                    className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-accent font-semibold focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Dòng xem trước tiêu đề chương đầy đủ */}
              <div className="p-2 rounded-lg bg-canvas/60 border border-line/80 text-[11.5px] text-muted flex items-center gap-1.5">
                <span className="text-muted">Tiêu đề lưu:</span>
                <span className="font-semibold text-main truncate">
                  {saveChapterPrefix.trim()}{saveChapterName.trim() ? `: ${saveChapterName.trim()}` : ''}
                </span>
              </div>
            </div>

            {/* Nút thao tác: Đúng chuẩn nút "Xác nhận" và nút Hủy */}
            <div className="pt-2 border-t border-line flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsSaveModalOpen(false);
                  setIsInlineCreateNovel(false);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-muted hover:text-main hover:bg-raised transition-colors"
              >
                Hủy
              </button>

              <button
                type="button"
                onClick={handleConfirmSave}
                className="px-5 py-2 bg-accent hover:bg-accent text-main rounded-xl text-xs font-bold transition-all shadow-md hover:shadow-cyan-500/20 flex items-center gap-1.5"
              >
                <Check size={14} />
                <span>Xác nhận</span>
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};

/**
 * Render từ trong bản dịch Vietphrase:
 * - LOẠI BỎ sự kiện onClick mở popup tra từ để trải nghiệm đọc không bị gián đoạn.
 * - Hỗ trợ highlight khi được đồng bộ bôi đen từ văn bản tiếng Trung (isSynced).
 * - Gắn dataset.tokenId để xác định chính xác từ khi quét bôi đen chọn nghĩa.
 * - Hiển thị từ đã thay thế (overrideText) nếu người dùng đã chọn nghĩa khác.
 */
function renderPureReadingToken(
  tok: TranslatedToken, 
  isSynced: boolean, 
  theme: string = 'dark',
  overrideText?: string,
  customTextColor?: string
) {
  const displayText = normalizeReaderTypography((overrideText !== undefined ? overrideText : tok.translated).trim());

  if (displayText === '') {
    return null;
  }

  if (tok.isPunctuation) {
    return <span key={tok.id} data-token-id={tok.id}>{displayText}</span>;
  }

  const isLightOrWarm = theme === 'light' || theme === 'sepia';

  // Nếu đang được đồng bộ bôi đen từ tiếng Trung
  if (isSynced) {
    return (
      <span
        key={tok.id}
        data-token-id={tok.id}
        className="sync-highlight font-semibold ring-1 ring-accent/80 rounded-xs px-0.5 mx-0.5 transition-colors"
      >
        {displayText}
      </span>
    );
  }

  // Tên riêng (Name)
  if (tok.isName) {
    return (
      <span
        key={tok.id}
        data-token-id={tok.id}
        style={customTextColor ? { color: customTextColor } : undefined}
        className={`font-semibold mx-0.5 ${!customTextColor ? (isLightOrWarm ? 'text-accent' : 'text-accent') : ''}`}
      >
        {displayText}
      </span>
    );
  }

  // Custom Vietphrase (ĐÃ SỬA: Loại bỏ màu vàng amber-300 ép buộc gây lỗi chữ vàng nền tối)
  if (tok.isCustom) {
    return (
      <span
        key={tok.id}
        data-token-id={tok.id}
        style={customTextColor ? { color: customTextColor } : undefined}
        className={`font-medium mx-0.5 border-b border-dotted border-accent/40 ${
          !customTextColor ? (isLightOrWarm ? 'text-main' : 'text-main') : ''
        }`}
      >
        {displayText}
      </span>
    );
  }

  // Từ thông thường (hoặc từ đã được người dùng đổi nghĩa)
  return (
    <span 
      key={tok.id} 
      data-token-id={tok.id}
      style={customTextColor ? { color: customTextColor } : undefined}
      className={`mx-0.2 ${
        !customTextColor ? (isLightOrWarm ? 'text-main' : 'text-main') : ''
      } ${overrideText !== undefined ? 'underline decoration-cyan-500/60 decoration-dotted underline-offset-2' : ''}`}
      title={tok.alternatives && tok.alternatives.length > 1 ? `Có ${tok.alternatives.length} nghĩa (Bôi đen để đổi)` : undefined}
    >
      {displayText}
    </span>
  );
}
