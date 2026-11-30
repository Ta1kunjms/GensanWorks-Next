export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { tryCreateNotification } from "@/lib/notifications";

const applySchema = z
  .object({
    jobId: z.string().uuid(),
    coverLetter: z.string().max(5000).optional(),
    resumeUrl: z.string().max(500).optional(),
  })
  .strict();

async function getJobseekerSession() {
  const session = await auth();
  const user = session?.user as { role?: string; id?: string; email?: string; name?: string } | undefined;
  return {
    isJobseeker: user?.role === "jobseeker",
    applicantId: user?.id,
    applicantEmail: user?.email,
    applicantName: user?.name,
  };
}

export async function GET() {
  try {
    const { isJobseeker, applicantId } = await getJobseekerSession();
    if (!isJobseeker || !applicantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await supabaseAdmin
      .from("applications")
      .select(
        `id, status, source, submitted_at, reviewed_at, interview_date, job_id,
         jobs(
           position_title,
           employers(establishment_name, city, province)
         )`
      )
      .eq("jobseeker_id", applicantId)
      .order("submitted_at", { ascending: false });

    // Fetch referral slips separately and match by jobseeker_id + job_id
    const jobIds = (result.data ?? []).map((a: Record<string, unknown>) => a.job_id as string).filter(Boolean);
    const slipsMap = new Map<string, { qr_code_url: string | null; slip_number: string | null }>();
    if (jobIds.length > 0) {
      const { data: slips } = await supabaseAdmin
        .from("referral_slips")
        .select("job_id, qr_code_url, slip_number")
        .eq("applicant_id", applicantId)
        .in("job_id", jobIds);
      (slips ?? []).forEach((s: Record<string, unknown>) => {
        slipsMap.set(String(s.job_id), { qr_code_url: s.qr_code_url as string | null, slip_number: s.slip_number as string | null });
      });
    }

    const applications = (result.data ?? []).map((a: Record<string, unknown>) => {
      const jobRaw = a.jobs;
      const job = Array.isArray(jobRaw) ? jobRaw[0] : (jobRaw as Record<string, unknown> | null);
      const employerRaw = job?.employers;
      const employer = Array.isArray(employerRaw)
        ? employerRaw[0]
        : (employerRaw as Record<string, unknown> | null);
      const city = employer?.city as string | null;
      const province = employer?.province as string | null;
      const location = (employer?.location as string | null)
        ?? [city, province].filter(Boolean).join(", ")
        ?? null;
      const slip = slipsMap.get(String(a.job_id));

      return {
        id: a.id,
        status: a.status,
        source: a.source,
        submittedAt: a.submitted_at,
        reviewedAt: a.reviewed_at,
        feedback: a.feedback,
        interviewDate: a.interview_date,
        jobId: a.job_id,
        positionTitle: (job?.position_title as string | null) ?? null,
        location,
        employerName: (employer?.establishment_name as string | null) ?? null,
        qrCodeUrl: slip?.qr_code_url ?? null,
        slipNumber: slip?.slip_number ?? null,
      };
    });


    return NextResponse.json({ applications });
  } catch (error) {
    console.error("Jobseeker applications list error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { isJobseeker, applicantId, applicantEmail, applicantName } = await getJobseekerSession();
    if (!isJobseeker || !applicantId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = applySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const jobResult = await supabaseAdmin
      .from("jobs")
      .select("id, employer_id, position_title, job_status, is_active, archived")
      .eq("id", parsed.data.jobId)
      .maybeSingle();
    if (jobResult.error) throw jobResult.error;

    const job = jobResult.data;

    if (!job || String(job.job_status).toLowerCase() !== "active" || !job.is_active || job.archived) {
      return NextResponse.json({ error: "Job is not available for application" }, { status: 400 });
    }

    const existingResult = await supabaseAdmin
      .from("applications")
      .select("id")
      .eq("jobseeker_id", applicantId)
      .eq("job_id", parsed.data.jobId)
      .maybeSingle();

    if (existingResult.data) {
      return NextResponse.json({ error: "You already applied to this job" }, { status: 409 });
    }

    const jobseekerResult = await supabaseAdmin
      .from("jobseekers")
      .select("first_name, middle_name, last_name, suffix, email")
      .eq("id", applicantId)
      .single();

    const jobseekerProfile = jobseekerResult.data;
    const composedApplicantNameParts = jobseekerProfile
      ? [jobseekerProfile.first_name, jobseekerProfile.middle_name, jobseekerProfile.last_name, jobseekerProfile.suffix]
          .filter((part): part is string => Boolean(part && String(part).trim()))
          .map((part) => String(part).trim())
      : [];
    const composedApplicantName = composedApplicantNameParts.length > 0 ? composedApplicantNameParts.join(" ") : null;

    const inserted = await supabaseAdmin
      .from("applications")
      // Live applications columns only (no applicant name/email/cover letter/resume).
      .insert({
        job_id: parsed.data.jobId,
        jobseeker_id: applicantId,
        employer_id: job.employer_id,
        source: "direct",
        status: "pending",
        submitted_at: new Date().toISOString(),
      })
      .select("id, job_id, status, submitted_at")
      .single();

    if (inserted.error || !inserted.data) {
      // 23505 = unique violation on (jobseeker_id, job_id): a second click that
      // raced the first. Same answer as the check above (adviser review F2).
      if (inserted.error?.code === "23505") {
        return NextResponse.json({ error: "You already applied to this job" }, { status: 409 });
      }
      return NextResponse.json({ error: "Failed to create application" }, { status: 500 });
    }

    await tryCreateNotification({
      userId: applicantId,
      role: "jobseeker",
      type: "application",
      title: "Application Submitted",
      message: `Your application for ${job.position_title} was submitted successfully.`,
      relatedId: inserted.data.id,
      relatedType: "application",
    });

    await tryCreateNotification({
      userId: job.employer_id,
      role: "employer",
      type: "application",
      title: "New Job Application",
      message: `${composedApplicantName ?? applicantName ?? "A candidate"} applied for ${job.position_title}.`,
      relatedId: inserted.data.id,
      relatedType: "application",
    });

    return NextResponse.json({ message: "Application submitted", application: inserted.data }, { status: 201 });
  } catch (error) {
    console.error("Job application submit error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}