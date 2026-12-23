import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/server/auth';
import { handleRouteError } from '@/lib/server/errors';
import { getUserProfileDetails } from '@/lib/server/services/profileService';

export async function GET() {
  try {
    const auth = await requireSession();
    if (!auth.ok) {
      return auth.response;
    }

    const profile = await getUserProfileDetails(auth.employeeCode);

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (error) {
    return handleRouteError(
      error,
      'Profile GET Error',
      'Unable to load user profile details.',
    );
  }
}
