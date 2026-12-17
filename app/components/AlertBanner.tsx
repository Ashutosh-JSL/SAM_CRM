'use client';

type AlertBannerProps = {
  tone: 'error' | 'success';
  message: string;
  className?: string;
};

export default function AlertBanner({
  tone,
  message,
  className = 'mb-5',
}: AlertBannerProps) {
  if (!message) {
    return null;
  }

  const isError = tone === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`${className} flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
        isError
          ? 'border-red-200 bg-red-50/90 text-red-800'
          : 'border-emerald-200 bg-emerald-50/90 text-emerald-800'
      }`}
    >
      <span
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
          isError ? 'bg-red-600' : 'bg-emerald-600'
        }`}
        aria-hidden="true"
      />
      <p className="leading-5">{message}</p>
    </div>
  );
}
