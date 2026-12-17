import { NextResponse } from 'next/server';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function handleRouteError(
  error: unknown,
  logContext: string,
  fallbackMessage: string,
) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: error.status },
    );
  }

  console.error(`${logContext}:`, error);

  return NextResponse.json(
    { success: false, message: fallbackMessage },
    { status: 500 },
  );
}
