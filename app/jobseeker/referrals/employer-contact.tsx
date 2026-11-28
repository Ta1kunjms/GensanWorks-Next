import React from "react";
import { Mail, Phone, User } from "lucide-react";

export type EmployerContactInfo = {
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
};

/**
 * Round 3, Part E (2026-11-28): the employer's contact details on a referral
 * slip. The API (GET /api/jobseeker/referrals) returns `employerContact` only
 * when the job seeker's referral is at Interview or Hired; with no contact,
 * nothing is rendered.
 */
export function EmployerContact({ contact }: { contact?: EmployerContactInfo | null }) {
  if (!contact) return null;
  const rows = [
    { key: "person", icon: User, label: "Contact person", value: contact.contactPerson },
    { key: "phone", icon: Phone, label: "Phone", value: contact.phone },
    { key: "email", icon: Mail, label: "Email", value: contact.email },
  ].filter((r) => r.value && r.value.trim());
  return (
    <section aria-label="Employer contact" className="pt-2 border-t border-slate-100">
      <h4 className="text-sm font-semibold text-slate-800">Employer contact</h4>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-slate-500">The employer has not provided contact details yet.</p>
      ) : (
        <dl className="mt-1 space-y-1 text-sm">
          {rows.map(({ key, icon: Icon, label, value }) => (
            <div key={key} className="flex items-start gap-3">
              <Icon className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" aria-hidden="true" />
              <dt className="sr-only">{label}</dt>
              <dd className="text-slate-700 break-all">
                {key === "email" ? <a href={`mailto:${value}`} className="text-blue-700 underline">{value}</a> : key === "phone" ? <a href={`tel:${value}`} className="text-blue-700 underline">{value}</a> : value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
