import { Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#B11116]/30 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B11116] transition-colors hover:bg-[#B11116] hover:text-white whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{compact ? 'Cài PWA' : 'Cài đặt ứng dụng'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-[#B11116]/40 hover:text-[#B11116] whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Smartphone className="h-4 w-4" aria-hidden="true" />
        <span>{compact ? 'Ứng dụng' : 'Cài đặt trên thiết bị'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-guide-title" className="text-lg font-bold text-slate-900">
                  Cài đặt NAU ExamPro (PWA)
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Sử dụng như ứng dụng gốc trên máy tính và điện thoại.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Đóng hướng dẫn cài đặt"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-slate-700">
              {isIOS ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="font-semibold text-slate-900">Trên iPhone / iPad (Safari):</p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                    <li>Nhấn biểu tượng <strong>Chia sẻ (Share)</strong> ở thanh dưới trình duyệt.</li>
                    <li>Cuộn xuống và chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>.</li>
                    <li>Nhấn <strong>Thêm</strong> để hoàn tất.</li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="font-semibold text-slate-900">Trên Chrome / Edge / Android:</p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                    <li>Mở menu trình duyệt hoặc nhấn biểu tượng cài đặt trên thanh địa chỉ.</li>
                    <li>Chọn <strong>Cài đặt NAU ExamPro</strong> hoặc <strong>Thêm vào màn hình chính</strong>.</li>
                  </ol>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#B11116] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#8F0D12]"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}
