import { ApiError } from '@/lib/server/errors';

export async function parseJsonBody<T extends Record<string, unknown>>(
  req: Request,
  invalidMessage = 'Invalid JSON request body.',
): Promise<T> {
  let body: unknown;

  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, invalidMessage);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, invalidMessage);
  }

  return body as T;
}

export function optionalTrimmedString(
  value: unknown,
  fieldName: string,
  maxLength?: number,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new ApiError(400, `${fieldName} must be a string.`);
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  if (maxLength !== undefined && trimmed.length > maxLength) {
    throw new ApiError(
      400,
      `${fieldName} must not exceed ${maxLength} characters.`,
    );
  }

  return trimmed;
}

export function requireTrimmedString(
  value: unknown,
  fieldName: string,
  maxLength?: number,
  requiredMessage = `${fieldName} is required.`,
): string {
  const normalized = optionalTrimmedString(value, fieldName, maxLength);

  if (!normalized) {
    throw new ApiError(400, requiredMessage);
  }

  return normalized;
}

export function requirePositiveInt(value: unknown, fieldName: string): number {
  if (value === undefined || value === null || value === '') {
    throw new ApiError(400, `${fieldName} is required.`);
  }

  const parsed = typeof value === 'number' ? value : Number(String(value).trim());

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ApiError(400, `${fieldName} is required.`);
  }

  return parsed;
}

function parseDecimalInput(
  value: unknown,
  fieldName: string,
  minValue: number,
  maxValue: number,
  exclusiveMin = false,
): number {
  if (value === undefined || value === null || value === '') {
    throw new ApiError(400, `${fieldName} is required.`);
  }

  const parsed = typeof value === 'number' ? value : Number(String(value).trim());

  if (!Number.isFinite(parsed)) {
    throw new ApiError(400, `${fieldName} is required.`);
  }

  const belowMin = exclusiveMin ? parsed <= minValue : parsed < minValue;
  if (belowMin || parsed > maxValue) {
    throw new ApiError(
      400,
      exclusiveMin
        ? `${fieldName} must be greater than ${minValue} and at most ${maxValue.toLocaleString('en-US')}.`
        : `${fieldName} must be between ${minValue} and ${maxValue.toLocaleString('en-US')}.`,
    );
  }

  return Math.round(parsed * 100) / 100;
}

export function requireNonNegativeDecimal(
  value: unknown,
  fieldName: string,
): number {
  return parseDecimalInput(value, fieldName, 0, 99999999.99, false);
}

export function requirePositiveDecimal(
  value: unknown,
  fieldName: string,
  maxValue = 10000,
): number {
  return parseDecimalInput(value, fieldName, 0, maxValue, true);
}

export function requireIsoDate(value: unknown, fieldName: string): string {
  const dateString = requireTrimmedString(value, fieldName, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    throw new ApiError(400, `${fieldName} must be a valid YYYY-MM-DD date.`);
  }

  const parsedDate = new Date(`${dateString}T00:00:00.000Z`);

  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== dateString
  ) {
    throw new ApiError(400, `${fieldName} must be a valid calendar date.`);
  }

  return dateString;
}

export function requireIsoDateTime(value: unknown, fieldName: string): string {
  const raw = requireTrimmedString(value, fieldName, 19);

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return requireIsoDate(raw, fieldName);
  }

  const match = raw.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match) {
    throw new ApiError(
      400,
      `${fieldName} must be a valid YYYY-MM-DD HH:mm date and time.`,
    );
  }

  const datePart = match[1];
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = match[4] !== undefined ? Number(match[4]) : 0;

  requireIsoDate(datePart, fieldName);

  if (hour > 23 || minute > 59 || second > 59) {
    throw new ApiError(400, `${fieldName} must contain a valid time.`);
  }

  return `${datePart} ${match[2]}:${match[3]}:${match[4] ?? '00'}`;
}

export function requirePositiveIntList(
  value: unknown,
  emptyMessage: string,
): number[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((item) => Number.isInteger(item) && Number(item) > 0)
  ) {
    throw new ApiError(400, emptyMessage);
  }

  return Array.from(new Set(value as number[]));
}
