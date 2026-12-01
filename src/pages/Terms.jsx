import { Link } from 'react-router-dom';

const CONTACT_EMAIL = 'lauronu.l.03@gmail.com';
const TERMS_VERSION = '1.0';
const LAST_UPDATED = 'November 11, 2026';

const SECTIONS = [
  {
    title: '1. About A-Eye and these Terms',
    body: [
      "A-Eye is an AI-assisted eye screening mobile app. It helps patients check for signs of mature cataract, conjunctivitis, and scleral icterus, and refers them to partner clinics. This web portal lets partner clinics manage their listing, appointments, and billing. A-Eye administrators review each clinic's application before it can join.",
      "These Terms apply to every clinic that applies to join A-Eye or uses the portal. By applying to join, or by signing in, your clinic agrees to them.",
    ],
  },
  {
    title: '2. Eligibility and submitted documents (clinics)',
    points: [
      "Your clinic must be a legitimate, lawfully operating clinic in the Philippines.",
      "You must submit a current Business Permit and the PRC license of the attending physician. A DOH License to Operate is required only if it applies to your facility.",
      "Documents must be genuine, clear, and current. Submitting false or altered documents is grounds for rejection or removal.",
      "Approval is decided by A-Eye administrators after reviewing your documents. Approval is not guaranteed.",
      "Your documents are visible only to A-Eye administrators and to your own clinic. Please replace any document that expires or was wrong.",
    ],
  },
  {
    title: '3. Accounts and security',
    points: [
      "An administrator creates your login. You must change the temporary password the first time you sign in.",
      "Keep your login details confidential and do not share them. You are responsible for all activity under your account.",
      "Tell the administrator immediately if you suspect your account was used without your permission.",
      "A-Eye uses secure sign-in and access rules so that each clinic can see only its own information. No system is completely secure, and we cannot promise absolute security.",
      "Administrators may deactivate any account that breaches these Terms.",
    ],
  },
  {
    title: '4. Availability and appointments (clinics)',
    points: [
      "Publish your open dates and slot counts accurately and keep them up to date. Remove dates you cannot serve.",
      "Patients book walk-in appointments on the dates you publish, with no separate confirmation step. Please honor those bookings. Slot counts are a planning aid.",
      "Mark appointment outcomes (completed or no-show) truthfully and promptly. Fees are based on appointments marked completed, so marking an appointment completed when it did not happen is a breach of these Terms.",
    ],
  },
  {
    title: '5. Fees and how they accumulate',
    points: [
      "A-Eye charges a commission of PHP 50 for each appointment you mark as completed. Cancelled, no-show, and still-booked appointments are not charged.",
      "Commission accumulates on your Billing page as unpaid until you pay it. Paying only part of an appointment is not possible.",
      "Commission for each appointment is due within 7 days of the appointment being marked completed. Your Billing page shows the due date for each unpaid appointment.",
      "A featured listing is optional and costs a flat PHP 300. It becomes active after you pay and an administrator verifies the payment.",
      "Patients are not charged by A-Eye.",
      "If fees change, we will announce it in advance. A change does not affect appointments already completed and billed.",
    ],
  },
  {
    title: '6. Payment methods and verification',
    points: [
      "You pay by card through Stripe on the Billing page. The system works out the amount from your completed, unpaid appointments.",
      "After you pay, the payment shows as awaiting verification. An administrator checks it against the receipt and then records it as paid. Your receipt link stays available on the Billing page.",
      "Administrators may also record a payment made outside the system.",
      "If you believe an amount is wrong, contact the administrator before paying.",
      "Demonstration notice: in the current capstone version, Stripe runs in test mode. No real money is charged or collected, and you should not enter real card details.",
    ],
  },
  {
    title: '7. Privacy and data protection',
    body: [
      "A-Eye handles personal data in line with the Data Privacy Act of 2012 (Republic Act No. 10173).",
    ],
    points: [
      "What we collect from clinics: clinic name, address, contact details, login email, submitted documents, availability, appointments, and billing and payment records.",
      "Card details are handled by Stripe. A-Eye does not see or store your card number.",
      "We use this information to review applications, run the service, and handle billing. We do not sell it. We share it only with the providers needed to run A-Eye, such as cloud database, hosting, image storage, and payment services.",
      "We keep clinic records while your account is active and for as long as needed for our records and legal obligations.",
      "You may ask to see, correct, or delete your information by contacting us. Some records, such as payment history, may need to be kept.",
      "Clinics can see a patient's booking details and the linked screening result only for patients who booked with that clinic. Administrators see only combined statistics, not individual patient identities or scan photos.",
    ],
  },
  {
    title: '8. Patient information and AI results (clinics)',
    points: [
      "Use patient information and screening results only to care for that patient. Keep them confidential, and do not share, sell, or use them for marketing.",
      "A-Eye's screening result is a preliminary aid and not a diagnosis. You must make your own professional assessment, and you must not present an A-Eye result to a patient as a final diagnosis.",
    ],
  },
  {
    title: '9. How A-Eye administrators handle your information',
    points: [
      "Use administrator access only for A-Eye operations. Keep your credentials secure and do not share them.",
      "Review applications fairly and against the submitted documents. Keep those documents confidential, and do not copy or share them.",
      "Use only the combined reports. Do not try to identify any patient, and keep any downloaded report confidential.",
      "Check each payment against its receipt before recording it as paid.",
      "Deactivate or delete a clinic only for a valid reason, such as false documents or a breach of these Terms.",
    ],
  },
  {
    title: '10. Suspension, deactivation, and deletion',
    points: [
      "A-Eye may reject, deactivate, or delete a clinic for false documents, misuse, falsely completed appointments, or any other breach of these Terms.",
      "A deactivated clinic cannot sign in or receive new bookings.",
      "Deleting a clinic permanently removes its record, its documents, and its login record. Payment records may be kept for accounting.",
      "Unpaid fees remain due after deactivation or deletion. You may ask to leave A-Eye at any time.",
    ],
  },
  {
    title: '11. Service availability and liability',
    body: [
      "A-Eye is provided as it is, as a student capstone project. The service may be interrupted or changed. To the extent allowed by law, A-Eye and its developers are not liable for clinical decisions, patient outcomes, missed appointments, or losses caused by outages or errors.",
    ],
  },
  {
    title: '12. Changes to these Terms',
    body: [
      "We may update these Terms. The version number and date at the top will change, and we will notify clinics in the portal about important changes. Continuing to use the portal means you accept the updated Terms.",
    ],
  },
  {
    title: '13. Governing law and contact',
    body: [
      "These Terms are governed by the laws of the Republic of the Philippines.",
      `Questions, data requests, or concerns: ${CONTACT_EMAIL}`,
    ],
  },
];

export default function Terms({ standalone = false }) {
  const content = (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm">
      <h3 className="font-display text-lg text-ink-900">Terms and Conditions</h3>
      <p className="mt-1 font-sans text-xs text-slate-400">
        Version {TERMS_VERSION} · Last updated {LAST_UPDATED}
      </p>
      <p className="mt-3 font-sans text-sm text-slate-600">
        Please read these terms carefully. They apply to clinics that apply to join or use the A-Eye web portal.
      </p>

      <div className="mt-6 space-y-6">
        {SECTIONS.map((s) => (
          <div key={s.title}>
            <h4 className="font-display text-base text-ink-900">{s.title}</h4>
            {s.body?.map((p, i) => (
              <p key={i} className="mt-2 font-sans text-sm leading-relaxed text-slate-600">
                {p}
              </p>
            ))}
            {s.points && (
              <ul className="mt-2 list-disc space-y-1 pl-5 font-sans text-sm leading-relaxed text-slate-600">
                {s.points.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );

  if (!standalone) return content;

  return (
    <div className="min-h-screen bg-paper-100 px-6 py-10">
      <div className="mx-auto max-w-3xl">
        {content}
        <Link to="/clinic-signup" className="mt-6 inline-block font-sans text-sm font-semibold text-ink-900 underline">
          Back to application
        </Link>
      </div>
    </div>
  );
}