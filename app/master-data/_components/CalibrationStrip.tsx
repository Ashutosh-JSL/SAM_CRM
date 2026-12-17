'use client';

import FieldError from '@/app/components/FieldError';
import { formatDecimal } from '@/app/lib/weightEntries';

type CalibrationStripProps = {
  toleranceKg: number;
  toleranceInput: string;
  toleranceError?: string;
  toleranceUpdatedBy: string | null;
  toleranceUpdatedAt: string | null;
  isAdmin: boolean;
  isSavingTolerance: boolean;
  isLoadingMasters: boolean;
  onToleranceChange: (nextValue: string) => void;
  onToleranceBlur: () => void;
  onPresetSelect: (presetKg: number) => void;
  onSubmit: () => void;
};

const CALIBRATION_PRESETS = [2.5, 5, 10, 25, 50];

// Piecewise scale knots: [sliderPercent (0-100), weightKg]
const SCALE_KNOTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [20, 5],
  [40, 10],
  [60, 25],
  [80, 50],
  [100, 100],
];

const SCALE_LABELS = [
  { percent: 0, text: '0' },
  { percent: 20, text: '±5' },
  { percent: 40, text: '±10' },
  { percent: 60, text: '±25' },
  { percent: 80, text: '±50' },
  { percent: 100, text: '100+ kg' },
];

function kgToSliderPercent(valueKg: number): number {
  if (!Number.isFinite(valueKg) || valueKg <= 0) {
    return 0;
  }
  if (valueKg >= 100) {
    return 100;
  }

  for (let i = 0; i < SCALE_KNOTS.length - 1; i += 1) {
    const [p0, k0] = SCALE_KNOTS[i];
    const [p1, k1] = SCALE_KNOTS[i + 1];
    if (valueKg >= k0 && valueKg <= k1) {
      const ratio = (valueKg - k0) / (k1 - k0);
      return p0 + ratio * (p1 - p0);
    }
  }

  return 100;
}

function sliderPercentToKg(percent: number): number {
  const clamped = Math.min(Math.max(percent, 2), 100);

  for (let i = 0; i < SCALE_KNOTS.length - 1; i += 1) {
    const [p0, k0] = SCALE_KNOTS[i];
    const [p1, k1] = SCALE_KNOTS[i + 1];
    if (clamped >= p0 && clamped <= p1) {
      const ratio = (clamped - p0) / (p1 - p0);
      const rawKg = k0 + ratio * (k1 - k0);
      if (rawKg <= 10) {
        return Math.max(0.5, Math.round(rawKg * 4) / 4);
      }
      return Math.round(rawKg * 2) / 2;
    }
  }

  return 100;
}

export default function CalibrationStrip({
  toleranceKg,
  toleranceInput,
  toleranceError,
  toleranceUpdatedBy,
  toleranceUpdatedAt,
  isAdmin,
  isSavingTolerance,
  isLoadingMasters,
  onToleranceChange,
  onToleranceBlur,
  onPresetSelect,
  onSubmit,
}: CalibrationStripProps) {
  const trimmedInput = toleranceInput.trim();
  const parsedInput = Number(trimmedInput);
  const normalizedCurrent = Math.round(toleranceKg * 100) / 100;
  const hasValidNumber = trimmedInput !== '' && Number.isFinite(parsedInput);
  const normalizedInput = hasValidNumber
    ? Math.round(parsedInput * 100) / 100
    : null;
  const hasEditedMismatch =
    normalizedInput !== null && normalizedInput !== normalizedCurrent;
  const canApplyLimit =
    hasEditedMismatch && !isSavingTolerance && !isLoadingMasters;

  const livePreviewKg =
    hasValidNumber && parsedInput > 0 ? parsedInput : toleranceKg;
  const savedMarkerPercent = kgToSliderPercent(toleranceKg);
  const liveMarkerPercent = kgToSliderPercent(livePreviewKg);
  const sliderControlValue = Math.min(Math.max(liveMarkerPercent, 2), 100);

  return (
    <section
      aria-label="Instrumentation tolerance calibration"
      className="master-calibration-panel relative overflow-hidden rounded-2xl border border-[#184b41] p-5 text-white shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="master-mono inline-flex items-center gap-1.5 rounded-sm border border-[#eab308]/35 bg-[#eab308]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#fde68a]">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[#eab308]"
                  aria-hidden="true"
                />
                Calibration Gate
              </span>
              <span className="master-mono text-[11px] uppercase tracking-wider text-emerald-100/70">
                Weight Variance Trigger
              </span>
            </div>
            <h3 className="master-display mt-2 text-lg font-semibold tracking-tight text-white">
              Instrumentation Tolerance
            </h3>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-emerald-100/80">
              Entries at or exceeding ±{formatDecimal(toleranceKg)} kg
              automatically escalate to Instrumentation verification.
            </p>
          </div>

          <div className="rounded-xl border border-white/15 bg-black/20 px-3.5 py-2.5 text-right backdrop-blur-xs">
            <p className="master-mono text-[10px] uppercase tracking-[0.14em] text-emerald-100/65">
              Active Limit
            </p>
            <p className="master-display master-mono mt-0.5 text-2xl font-bold tabular-nums text-[#fde68a]">
              ±{formatDecimal(toleranceKg)}
              <span className="ml-1 text-xs font-medium text-emerald-100/75">
                kg
              </span>
            </p>
          </div>
        </div>

        {/* Live Interactive Calibration Slicer */}
        <div className="rounded-xl border border-white/10 bg-black/20 px-3.5 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            {isAdmin ? (
              <label
                htmlFor="master-tolerance-slicer"
                className="master-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-100/70"
              >
                Live Tolerance Slicer
              </label>
            ) : (
              <span className="master-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-100/70">
                Active Scale Position
              </span>
            )}
            <span
              className={`master-mono rounded-sm px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                hasEditedMismatch
                  ? 'border border-[#eab308]/45 bg-[#eab308]/20 text-[#fef08a]'
                  : 'text-emerald-100/75'
              }`}
            >
              {hasEditedMismatch
                ? `Pending: ±${formatDecimal(livePreviewKg)} kg`
                : `Calibrated: ±${formatDecimal(toleranceKg)} kg`}
            </span>
          </div>

          <div className="relative h-7 select-none">
            {/* Base rail */}
            <div className="pointer-events-none absolute inset-x-0 top-3 h-1 rounded-full bg-white/15" />

            {/* Tick marks along rail */}
            {SCALE_LABELS.map((tick) => (
              <span
                key={tick.percent}
                aria-hidden="true"
                className="pointer-events-none absolute top-2 h-3 w-px -translate-x-1/2 bg-white/25"
                style={{ left: `${tick.percent}%` }}
              />
            ))}

            {/* Ghost marker for currently active saved tolerance when sliding */}
            {hasEditedMismatch ? (
              <div
                aria-hidden="true"
                title={`Current active limit: ±${formatDecimal(toleranceKg)} kg`}
                className="pointer-events-none absolute top-1.5 h-4 w-0.5 -translate-x-1/2 bg-emerald-200/75"
                style={{ left: `${savedMarkerPercent}%` }}
              />
            ) : null}

            {/* Live amber fill bar */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-3 h-1 rounded-full bg-[#eab308] transition-[width] duration-75"
              style={{ width: `${liveMarkerPercent}%` }}
            />

            {/* Accessible native range input overlay */}
            {isAdmin ? (
              <input
                id="master-tolerance-slicer"
                type="range"
                min={2}
                max={100}
                step={1}
                disabled={isSavingTolerance || isLoadingMasters}
                value={sliderControlValue}
                aria-label="Live weight tolerance slicer in kg"
                aria-valuemin={0.5}
                aria-valuemax={100}
                aria-valuenow={Number(livePreviewKg.toFixed(2))}
                aria-valuetext={`±${formatDecimal(livePreviewKg)} kilograms`}
                onChange={(event) => {
                  const nextPercent = Number(event.target.value);
                  const nextKg = sliderPercentToKg(nextPercent);
                  onToleranceChange(nextKg.toFixed(2));
                }}
                className="peer absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0 disabled:cursor-not-allowed"
              />
            ) : null}

            {/* Glowing calibration reticle thumb */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 -translate-x-1/2 transition-[left] duration-75 peer-focus-visible:ring-2 peer-focus-visible:ring-[#fef08a] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#0b2520] rounded-xs"
              style={{ left: `${liveMarkerPercent}%` }}
            >
              <div className="h-5 w-2.5 rounded-xs border border-[#fef08a] bg-[#eab308] shadow-[0_0_12px_rgba(234,179,8,0.75)]" />
            </div>
          </div>

          <div
            aria-hidden="true"
            className="master-mono relative mt-1 h-4 text-[10px] text-emerald-100/60"
          >
            {SCALE_LABELS.map((mark) => (
              <span
                key={mark.percent}
                className={`absolute top-0 whitespace-nowrap ${
                  mark.percent === 0
                    ? 'left-0'
                    : mark.percent === 100
                      ? 'right-0'
                      : '-translate-x-1/2'
                }`}
                style={
                  mark.percent === 0 || mark.percent === 100
                    ? undefined
                    : { left: `${mark.percent}%` }
                }
              >
                {mark.text}
              </span>
            ))}
          </div>
        </div>

        {isAdmin ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!canApplyLimit) {
                return;
              }
              onSubmit();
            }}
            className="space-y-3 border-t border-white/12 pt-4"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="master-mono mr-1 text-[10px] uppercase tracking-wider text-emerald-100/65">
                Presets:
              </span>
              {CALIBRATION_PRESETS.map((preset) => {
                const isSelected = Number(toleranceInput) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={isSavingTolerance || isLoadingMasters}
                    onClick={() => onPresetSelect(preset)}
                    className={`master-mono cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'border-[#eab308] bg-[#eab308]/20 text-[#fef08a]'
                        : 'border-white/15 bg-white/5 text-emerald-100/80 hover:border-white/30 hover:bg-white/10'
                    }`}
                  >
                    ±{preset}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <label htmlFor="master-tolerance-kg" className="sr-only">
                  Weight tolerance limit in kg
                </label>
                <div className="relative">
                  <input
                    id="master-tolerance-kg"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    max="10000"
                    required
                    value={toleranceInput}
                    aria-invalid={Boolean(toleranceError)}
                    aria-describedby={
                      toleranceError ? 'master-tolerance-kg-error' : undefined
                    }
                    onChange={(event) => onToleranceChange(event.target.value)}
                    onBlur={onToleranceBlur}
                    className={`master-mono h-11 w-full rounded-lg border bg-white/95 pr-10 pl-3 text-base font-medium tabular-nums text-[#101b17] outline-none transition-colors sm:h-10 sm:text-sm ${
                      toleranceError
                        ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-200'
                        : 'border-white/25 focus:border-[#eab308] focus:ring-2 focus:ring-[#eab308]/35'
                    }`}
                    placeholder="10.00"
                  />
                  <span className="master-mono pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">
                    kg
                  </span>
                </div>
                {toleranceError ? (
                  <div className="mt-1.5 rounded-md bg-red-950/75 px-2.5 py-1 text-red-200">
                    <FieldError
                      id="master-tolerance-kg-error"
                      message={toleranceError}
                    />
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={!canApplyLimit}
                aria-busy={isSavingTolerance}
                className="h-11 shrink-0 cursor-pointer rounded-lg bg-[#eab308] px-4 text-xs font-semibold text-[#0b2520] transition-colors hover:bg-[#facc15] disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/50 sm:h-10"
              >
                {isSavingTolerance ? 'Applying...' : 'Apply Limit'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 border-t border-white/12 pt-3 text-xs text-emerald-100/80">
            <span>Only Admin role users may recalibrate tolerance limits.</span>
            <span className="master-mono shrink-0 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white">
              Locked
            </span>
          </div>
        )}

        {toleranceUpdatedBy || toleranceUpdatedAt ? (
          <p className="master-mono text-[11px] text-emerald-100/60">
            Last calibrated
            {toleranceUpdatedBy ? ` by ${toleranceUpdatedBy}` : ''}
            {toleranceUpdatedAt
              ? ` · ${toleranceUpdatedAt.slice(0, 19).replace('T', ' ')}`
              : ''}
          </p>
        ) : null}
      </div>
    </section>
  );
}
