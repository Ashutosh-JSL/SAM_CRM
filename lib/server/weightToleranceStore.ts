import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ApiError } from '@/lib/server/errors';

export const DEFAULT_WEIGHT_TOLERANCE_KG = 10;
export const MAX_WEIGHT_TOLERANCE_KG = 10000;

export type WeightToleranceConfig = {
  toleranceKg: number;
  updatedBy: string | null;
  updatedAt: string | null;
};

const CONFIG_DIR = path.join(process.cwd(), 'data');
const CONFIG_FILE_PATH = path.join(CONFIG_DIR, 'weight-tolerance.json');

let writeQueue: Promise<unknown> = Promise.resolve();

function normalizeToleranceNumber(value: unknown): number | null {
  const parsed =
    typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (
    !Number.isFinite(parsed) ||
    parsed <= 0 ||
    parsed > MAX_WEIGHT_TOLERANCE_KG
  ) {
    return null;
  }

  return Math.round(parsed * 100) / 100;
}

export async function getWeightToleranceConfig(): Promise<WeightToleranceConfig> {
  try {
    const raw = await readFile(CONFIG_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<WeightToleranceConfig>;
    const normalizedTolerance = normalizeToleranceNumber(parsed.toleranceKg);

    if (normalizedTolerance === null) {
      return {
        toleranceKg: DEFAULT_WEIGHT_TOLERANCE_KG,
        updatedBy: null,
        updatedAt: null,
      };
    }

    return {
      toleranceKg: normalizedTolerance,
      updatedBy:
        typeof parsed.updatedBy === 'string' && parsed.updatedBy.trim()
          ? parsed.updatedBy.trim()
          : null,
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt.trim()
          : null,
    };
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return {
        toleranceKg: DEFAULT_WEIGHT_TOLERANCE_KG,
        updatedBy: null,
        updatedAt: null,
      };
    }

    console.error('Weight Tolerance Read Error:', error);
    return {
      toleranceKg: DEFAULT_WEIGHT_TOLERANCE_KG,
      updatedBy: null,
      updatedAt: null,
    };
  }
}

export async function saveWeightToleranceConfig(
  toleranceKg: number,
  updatedBy: string,
): Promise<WeightToleranceConfig> {
  const normalizedTolerance = normalizeToleranceNumber(toleranceKg);
  if (normalizedTolerance === null) {
    throw new ApiError(
      400,
      `Weight tolerance must be greater than 0 and at most ${MAX_WEIGHT_TOLERANCE_KG} kg.`,
    );
  }

  const nextConfig: WeightToleranceConfig = {
    toleranceKg: normalizedTolerance,
    updatedBy: updatedBy.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  const operation = writeQueue.then(async () => {
    await mkdir(CONFIG_DIR, { recursive: true });
    const serialized = `${JSON.stringify(nextConfig, null, 2)}\n`;
    const tempPath = path.join(
      CONFIG_DIR,
      `weight-tolerance.${process.pid}.${Date.now()}.tmp`,
    );

    try {
      await writeFile(tempPath, serialized, 'utf8');
      await rename(tempPath, CONFIG_FILE_PATH);
    } catch (renameError) {
      await rm(tempPath, { force: true }).catch(() => undefined);

      // Windows antivirus/indexers can briefly lock rename targets; retry direct write once.
      if (
        renameError &&
        typeof renameError === 'object' &&
        'code' in renameError &&
        (renameError.code === 'EPERM' || renameError.code === 'EBUSY')
      ) {
        await writeFile(CONFIG_FILE_PATH, serialized, 'utf8');
      } else {
        throw renameError;
      }
    }

    return nextConfig;
  });

  writeQueue = operation.catch(() => undefined);
  return operation;
}
