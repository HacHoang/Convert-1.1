import React from 'react';

export function DictionaryPagination({ totalItems, pageSize, setPageSize, page, totalPages, setPage }: {
  totalItems: number; pageSize: number; setPageSize: (size: number) => void;
  page: number; totalPages: number; setPage: (page: number) => void;
}) {
  const compact = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
  return <div data-dictionary-pagination className="flex h-12 shrink-0 items-center justify-between gap-2 overflow-hidden border-t border-line bg-surface px-2 text-xs @min-[768px]/app:h-auto @min-[768px]/app:px-3 @min-[768px]/app:py-2">
    <div className="flex min-w-0 shrink items-center gap-1.5 text-muted">
      <span className="shrink-0 @min-[768px]/app:hidden" title={`${totalItems.toLocaleString('vi-VN')} mục`}>{compact.format(totalItems)} mục</span>
      <span className="hidden shrink-0 @min-[768px]/app:inline">{totalItems.toLocaleString('vi-VN')} mục</span>
      <select aria-label="Số dòng mỗi trang" value={pageSize} onChange={event => setPageSize(Number(event.target.value))} className="h-8 w-12 rounded-lg border border-line bg-surface px-1 text-main @min-[768px]/app:w-auto">{[25, 50, 100, 200].map(size => <option key={size} value={size}>{size}</option>)}</select>
      <span className="hidden @min-[768px]/app:inline">mục/trang</span>
    </div>
    <form className="flex shrink-0 items-center gap-1" onSubmit={event => {
      event.preventDefault();
      const input = event.currentTarget.elements.namedItem('page') as HTMLInputElement;
      const next = Math.max(1, Math.min(totalPages, Math.trunc(Number(input.value)) || 1));
      setPage(next); input.value = String(next);
    }}>
      <button type="button" aria-label="Trang đầu" disabled={page === 1} onClick={() => setPage(1)} className="h-8 w-7 rounded-lg border border-line disabled:opacity-30 @min-[768px]/app:w-8">«</button>
      <button type="button" aria-label="Trang trước" disabled={page === 1} onClick={() => setPage(page - 1)} className="h-8 w-7 rounded-lg border border-line disabled:opacity-30 @min-[768px]/app:w-8">‹</button>
      <input key={page} name="page" aria-label="Đến trang" type="text" inputMode="numeric" pattern="[0-9]*" defaultValue={page} className="h-8 w-12 rounded-lg border border-line bg-canvas px-1 text-center tabular-nums text-main @min-[768px]/app:w-16" />
      <span data-dictionary-total-pages className="shrink-0 whitespace-nowrap tabular-nums text-muted" title={`Tổng ${totalPages.toLocaleString('vi-VN')} trang`}>/ {totalPages.toLocaleString('vi-VN')}</span>
      <button type="submit" className="hidden">Đi đến trang</button>
      <button type="button" aria-label="Trang tiếp" disabled={page === totalPages} onClick={() => setPage(page + 1)} className="h-8 w-7 rounded-lg border border-line disabled:opacity-30 @min-[768px]/app:w-8">›</button>
      <button type="button" aria-label="Trang cuối" disabled={page === totalPages} onClick={() => setPage(totalPages)} className="h-8 w-7 rounded-lg border border-line disabled:opacity-30 @min-[768px]/app:w-8">»</button>
    </form>
  </div>;
}
