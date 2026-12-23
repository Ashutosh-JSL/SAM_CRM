export type FieldErrors<T extends string> = Partial<Record<T, string>>;

export function hasFieldErrors<T extends string>(
  errors: FieldErrors<T>,
): boolean {
  return Object.values(errors).some(Boolean);
}

export function validateEmployeeCode(
  value: string,
  label = 'Employee code',
  maxLength = 20,
): string | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    return `${label} is required.`;
  }

  if (trimmed.length < 2) {
    return `${label} must be at least 2 characters.`;
  }

  if (trimmed.length > maxLength) {
    return `${label} must not exceed ${maxLength} characters.`;
  }

  if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return `${label} may only contain letters, numbers, hyphens, or underscores.`;
  }

  return undefined;
}

export function validateLoginIdentifier(value: string): string | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    return 'Employee code or email is required.';
  }

  if (trimmed.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return 'Enter a valid corporate email address.';
    }
    return undefined;
  }

  if (trimmed.length < 2) {
    return 'Employee code must be at least 2 characters.';
  }

  return undefined;
}

export function validateIsoDateInput(
  value: string,
  label = 'Date',
): string | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    return `${label} is required.`;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${label} must be a valid YYYY-MM-DD date.`;
  }

  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== trimmed
  ) {
    return `${label} is not a valid calendar date.`;
  }

  return undefined;
}

export function validateIsoDateTimeInput(
  value: string,
  label = 'Date & time',
): string | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    return `${label} is required.`;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return validateIsoDateInput(trimmed, label);
  }

  const match = trimmed.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match) {
    return `${label} must be a valid date and time.`;
  }

  const dateError = validateIsoDateInput(match[1], label);
  if (dateError) {
    return dateError;
  }

  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = match[4] !== undefined ? Number(match[4]) : 0;

  if (hour > 23 || minute > 59 || second > 59) {
    return `${label} must contain a valid time.`;
  }

  return undefined;
}

export function validateDecimalInput(
  value: string,
  label: string,
): string | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    return `${label} is required.`;
  }

  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return `${label} must be a non-negative number with up to 2 decimal places.`;
  }

  const parsed = Number(trimmed);

  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 99999999.99) {
    return `${label} must be between 0 and 99,999,999.99.`;
  }

  return undefined;
}

export function validateTextLength(
  value: string,
  label: string,
  options: { required?: boolean; minLength?: number; maxLength: number },
): string | undefined {
  const trimmed = value.trim();

  if (!trimmed) {
    return options.required ? `${label} is required.` : undefined;
  }

  if (options.minLength !== undefined && trimmed.length < options.minLength) {
    return `${label} must be at least ${options.minLength} characters.`;
  }

  if (trimmed.length > options.maxLength) {
    return `${label} must not exceed ${options.maxLength} characters.`;
  }

  return undefined;
}
