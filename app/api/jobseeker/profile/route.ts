export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { jobseekerProfileUpdateSchema } from "@/lib/validation-schemas";
import { auth } from "@/lib/auth";
import { getRequestId } from "@/lib/api-guardrails";
import { supabaseAdmin } from "@/lib/supabase";
import { logAuditAction } from "@/lib/audit";
import { computeMatchingCompleteness } from "@/lib/matching/scoring-engine";
import { omitSecrets } from "@/lib/profile-secrets";
import { CONTACT_CONSENT_AT_COLUMN, CONTACT_CONSENT_COLUMN } from "@/lib/contact-sharing";

function computeProfileCompleteness(profile: Record<string, any>) {
  const checks = [
    Boolean(profile.first_name?.trim()),
    Boolean(profile.last_name?.trim()),
    Boolean(profile.birth_date),
    Boolean(profile.gender?.trim()),
    Boolean(profile.civil_status?.trim()),
    Boolean(profile.phone?.trim()),
    Boolean(profile.barangay?.trim()),
    Boolean(profile.city?.trim()),
    Boolean(profile.province?.trim()),
    Boolean(profile.employment_status?.trim()),
    // Added NSRP specific completeness checks
    // Boolean(profile.tin?.trim()), // Made optional
    // Religion is optional and never counted (adviser A3): leaving it blank
    // must not lower completeness.
    Boolean(profile.preferred_occupation_1?.trim()),
    Boolean(profile.preferred_work_location_local_1?.trim()),
  ];

  const filled = checks.filter(Boolean).length;
  const completeness = Math.round((filled / checks.length) * 100);

  return {
    profileComplete: completeness >= 80,
    profileCompleteness: completeness,
  };
}

async function getIdentity() {
  const session = await auth();
  const user = session?.user as { id?: string; role?: string } | undefined;
  if (!user?.id || user.role !== "jobseeker") {
    return null;
  }
  return { userId: user.id };
}

export async function GET(req: Request) {
  const requestId = getRequestId(req);

  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: "Unauthorized", requestId }, { status: 401 });
    }

    const result = await supabaseAdmin
      .from("jobseekers")
      .select("*")
      .eq("id", identity.userId)
      .maybeSingle();
    if (result.error) throw result.error;

    // No auto-provisioning here: profiles are created at signup or at the consent
    // gate, so consent is always recorded first.
    const profile = omitSecrets(result.data);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found", requestId }, { status: 404 });
    }
    const derived = computeProfileCompleteness(profile);

    return NextResponse.json(
      {
        profile: {
          ...profile,
          profileComplete: profile.profile_complete ?? derived.profileComplete,
          profileCompleteness: profile.profile_completeness ?? derived.profileCompleteness,
        },
        requestId,
      },
      { headers: { "x-request-id": requestId } }
    );
  } catch (error) {
    console.error("Jobseeker profile fetch error:", { requestId, error });
    return NextResponse.json({ error: "Internal server error", requestId }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const requestId = getRequestId(req);

  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: "Unauthorized", requestId }, { status: 401 });
    }

    const parsed = jobseekerProfileUpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: parsed.error.flatten(), requestId },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    // Convert camelCase to snake_case for Supabase
    const dbPayload: Record<string, any> = {};
    for (const [key, value] of Object.entries(payload)) {
      if (value !== undefined) {
        // Handle camelCase to snake_case, including numbered suffixes (e.g. location1 -> location_1)
        const snakeKey = key
          .replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`)
          .replace(/([a-z])([0-9])/g, '$1_$2');
        dbPayload[snakeKey] = value;
      }
    }

    const currentResult = await supabaseAdmin
      .from("jobseekers")
      .select("*")
      .eq("id", identity.userId)
      .single();

    if (!currentResult.data) {
      return NextResponse.json({ error: "Profile not found", requestId }, { status: 404 });
    }

    const currentProfile = currentResult.data as Record<string, any>;

    // Adviser A3: the 4Ps household ID is kept only while the 4Ps box is ticked.
    if (dbPayload.is_four_ps === false) dbPayload.household_id_no = null;

    // Adviser A2: contact-sharing consent is written separately (below) so a
    // database without the new column (migration 20261114120000 not applied)
    // never breaks the rest of the profile save. Only a real change is written.
    const requestedShare: boolean | undefined = dbPayload[CONTACT_CONSENT_COLUMN];
    delete dbPayload[CONTACT_CONSENT_COLUMN];
    const currentShare = currentProfile[CONTACT_CONSENT_COLUMN] === true;
    const shareChange = requestedShare === undefined || requestedShare === currentShare ? undefined : requestedShare;

    const mergedProfile = { ...currentProfile, ...dbPayload };
    const completeness = computeProfileCompleteness(mergedProfile);

    const updates: Record<string, any> = {
      ...dbPayload,
      profile_complete: completeness.profileComplete,
      profile_completeness: completeness.profileCompleteness,
      matching_completeness_pct: computeMatchingCompleteness(mergedProfile),
      updated_at: new Date().toISOString(),
    };

    const updated = await supabaseAdmin
      .from("jobseekers")
      .update(updates)
      .eq("id", identity.userId)
      .select("*")
      .single();

    if (updated.error) {
      console.error("Jobseeker profile update error:", { requestId, error: updated.error });
      return NextResponse.json({ error: "Failed to update profile", requestId }, { status: 500 });
    }

    if (!updated.data) {
      return NextResponse.json({ error: "Profile not found after update", requestId }, { status: 404 });
    }

    let savedProfile = updated.data as Record<string, any>;
    if (shareChange !== undefined) {
      const consentUpdate: Record<string, unknown> = { [CONTACT_CONSENT_COLUMN]: shareChange };
      // Turning it on records when; turning it off keeps the earlier time as history.
      if (shareChange) consentUpdate[CONTACT_CONSENT_AT_COLUMN] = new Date().toISOString();
      const consentResult = await supabaseAdmin
        .from("jobseekers")
        .update(consentUpdate)
        .eq("id", identity.userId)
        .select("*")
        .single();
      if (consentResult.error || !consentResult.data) {
        console.error("Jobseeker contact-sharing update failed:", { requestId, code: consentResult.error?.code });
        return NextResponse.json(
          { error: "Your profile was saved, but the contact-sharing setting is not available yet. Please try again later.", requestId },
          { status: 503 }
        );
      }
      savedProfile = consentResult.data as Record<string, any>;
      await logAuditAction({
        userId: identity.userId,
        role: "jobseeker",
        action: "profile_update",
        resourceType: "jobseeker",
        resourceId: identity.userId,
        payload: { updatedFields: Object.keys(consentUpdate), contactSharing: shareChange },
        req,
      });
    }

    // Sync profile image to auth metadata for sidebar/session use
    if (updates.profile_image) {
      await supabaseAdmin.auth.admin.updateUserById(identity.userId, {
        user_metadata: { avatar_url: updates.profile_image }
      });
    }

    await logAuditAction({
      userId: identity.userId,
      role: "jobseeker",
      action: "profile_update",
      resourceType: "jobseeker",
      resourceId: identity.userId,
      payload: { updatedFields: Object.keys(updates) },
      req,
    });

    return NextResponse.json(
      { message: "Profile updated", profile: omitSecrets(savedProfile), requestId },
      { headers: { "x-request-id": requestId } }
    );
  } catch (error) {
    console.error("Jobseeker profile update error:", { requestId, error });
    return NextResponse.json({ error: "Internal server error", requestId }, { status: 500 });
  }
}
