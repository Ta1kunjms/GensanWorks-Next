export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// PESO (2026-11): the job seeker may see the employer's contact person, phone
// and email "once the employer accepts a referral". PESO answer 2026-12-01
// (Mr. Don Rey Orantoy, PESO staff): whether the employer "accepts" depends on
// the employer's evaluation, and PESO must receive a timely status update. The
// employer's status update is therefore the signal: contact is visible once the
// employer moves the referral to one of these statuses (stored lowercase,
// decision 2026-10-22). See FACTS_ADVISER_REVIEW.md, "PESO answers 2026-12-01
// to 2026-12-04".
const EMPLOYER_CONTACT_VISIBLE_AT_STATUSES: readonly string[] = ["interview", "hired"];

type EmployerContact = { contactPerson: string | null; phone: string | null; email: string | null };

export async function GET() {
  const session = await auth();
  const user = session?.user as { id?: string; role?: string } | undefined;
  
  if (!user?.id || user.role !== "jobseeker") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { data: slips, error } = await supabaseAdmin
      .from("referral_slips")
      .select(`
        id, 
        slip_number, 
        issued_at, 
        valid_until, 
        status, 
        qr_code_url,
        job_id,
        jobs (
          position_title,
          employers (
            establishment_name,
            address,
            city
          )
        )
      `)
      .eq("applicant_id", user.id)
      .order("issued_at", { ascending: false });

    if (error) throw error;

    // Employer contact, only for this job seeker's own referrals that the
    // employer has accepted (see EMPLOYER_CONTACT_VISIBLE_AT_STATUSES). Slips and
    // referrals are linked by (job seeker, job); at most one open referral exists
    // per pair (migration M26). Contact columns are read only for accepted ones.
    const jobIds = [...new Set(slips.map((s) => s.job_id).filter((v): v is string => typeof v === "string"))];
    const acceptedEmployerByJob = new Map<string, string>();
    if (jobIds.length > 0) {
      const { data: referrals, error: referralError } = await supabaseAdmin
        .from("referrals")
        .select("job_id, employer_id, status")
        .eq("jobseeker_id", user.id)
        .in("job_id", jobIds);
      if (referralError) throw referralError;
      for (const r of referrals ?? []) {
        if (r.job_id && r.employer_id && EMPLOYER_CONTACT_VISIBLE_AT_STATUSES.includes(String(r.status ?? "").toLowerCase())) {
          acceptedEmployerByJob.set(r.job_id, r.employer_id);
        }
      }
    }
    const contactByEmployer = new Map<string, EmployerContact>();
    const acceptedEmployerIds = [...new Set(acceptedEmployerByJob.values())];
    if (acceptedEmployerIds.length > 0) {
      const { data: employers, error: employerError } = await supabaseAdmin
        .from("employers")
        .select("id, contact_person, contact_phone, email")
        .in("id", acceptedEmployerIds);
      if (employerError) throw employerError;
      for (const e of employers ?? []) {
        contactByEmployer.set(e.id, { contactPerson: e.contact_person ?? null, phone: e.contact_phone ?? null, email: e.email ?? null });
      }
    }

    const formattedSlips = slips.map((slip) => {
      const job = slip.jobs as unknown as { position_title: string; employers: { establishment_name: string; address: string; city: string } };
      const acceptedEmployerId = slip.job_id ? acceptedEmployerByJob.get(slip.job_id) : undefined;
      const employerContact = acceptedEmployerId ? contactByEmployer.get(acceptedEmployerId) : undefined;
      return {
        id: slip.id,
        slipNumber: slip.slip_number,
        issuedAt: slip.issued_at,
        validUntil: slip.valid_until,
        status: slip.status,
        qrCodeUrl: slip.qr_code_url,
        jobTitle: job?.position_title ?? "Unknown Job",
        employerName: job?.employers?.establishment_name ?? "Unknown Employer",
        employerAddress: `${job?.employers?.address ?? ""}, ${job?.employers?.city ?? ""}`.trim().replace(/^, /, ""),
        // Present only after the employer accepts the referral; absent before.
        ...(employerContact ? { employerContact } : {}),
      };
    });

    return NextResponse.json({ slips: formattedSlips });
  } catch (error) {
    console.error("Failed to fetch referrals:", error);
    return NextResponse.json({ error: "Failed to fetch referrals" }, { status: 500 });
  }
}
