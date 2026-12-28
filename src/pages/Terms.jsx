import { Link } from 'react-router-dom';

const CONTACT_EMAIL = 'lauronu.l.03@gmail.com';
const TERMS_VERSION = '1.1';
const LAST_UPDATED = 'December 28, 2026';

const SECTIONS = [
  {
    title: '1. What A-Eye is',
    body: [
      "A-Eye is a phone app that uses AI to check a person's eyes for signs of three conditions: mature cataract (cloudy lens), conjunctivitis (sore eyes), and scleral icterus (yellowing of the white part of the eye). It then helps them book a visit at a partner clinic. This website is where partner clinics manage their clinic page, appointments, and payments. A-Eye admins check each clinic before it can join.",
      "These rules apply to every clinic that applies to A-Eye or uses this website. When your clinic applies or logs in, it agrees to these rules.",
    ],
  },
  {
    title: '2. Who can join, and the documents you send',
    points: [
      "Your clinic must be a real clinic that is legally allowed to operate in the Philippines.",
      "You must send your current Business Permit. Send a DOH License to Operate too, but only if your clinic needs one.",
      "Your documents must be real, clear, and not expired. If you send fake or edited documents, we can turn down your application or remove your clinic.",
      "A-Eye admins decide whether to approve your clinic after checking your documents. Approval is not guaranteed.",
      "Only A-Eye admins and your own clinic can see your documents. If a document expires or was wrong, please upload a new one.",
    ],
  },
  {
    title: '3. Your account and keeping it safe',
    points: [
      "An A-Eye admin makes your account. The first time you log in, you must change the temporary password.",
      "Keep your password private and don't share it. You are responsible for everything done with your account.",
      "If you think someone used your account without permission, tell A-Eye right away.",
      "A-Eye is built so that each clinic can see only its own information. Still, no system is 100% safe, so we can't promise that nothing will ever go wrong.",
      "A-Eye admins can suspend any account that breaks these rules.",
    ],
  },
  {
    title: '4. Open dates and appointments',
    points: [
      "Post your open dates and how many patients you can take each day, and keep them correct. Remove any date you can't take patients.",
      "Patients book a walk-in visit on the dates you post. There is no extra step to confirm the booking, so please accept those patients. The number of spots is only there to help you plan.",
      "After each visit, mark honestly and quickly whether the patient came or did not come. Fees are based on visits marked as done, so marking a visit as done when it did not happen breaks these rules.",
    ],
  },
  {
    title: '5. Fees',
    points: [
      "A-Eye charges a fee of PHP 50 for each visit you mark as done. Cancelled visits, patients who did not come, and visits that haven't happened yet are free.",
      "Fees add up on your Payments page until you pay them. You pay the full fee for each visit; you can't pay only part of one.",
      "You must pay the fee for each visit within 7 days of marking it as done. Your Payments page shows the due date of each unpaid visit.",
      "Being featured is optional and costs PHP 300, paid once. It starts after you pay and an A-Eye admin checks your payment.",
      "A-Eye does not charge patients anything.",
      "If our fees change, we will tell you ahead of time. A change won't affect visits that were already done and billed.",
    ],
  },
  {
    title: '6. How you pay, and how we check payments',
    points: [
      "You pay by card through Stripe, on the Payments page. The website adds up the fees for your done, unpaid visits for you.",
      "After you pay, your payment shows as waiting to be checked. An A-Eye admin checks it against the receipt, then marks it as paid. You can still open your receipt from the Payments page.",
      "A-Eye admins can also record a payment you made another way.",
      "If you think an amount is wrong, contact A-Eye before you pay.",
      "Please note: this is a school capstone project, and Stripe is in test mode. No real money is charged or collected. Do not type in real card details.",
    ],
  },
  {
    title: '7. Your privacy',
    body: [
      "A-Eye handles personal information following the Data Privacy Act of 2012 (Republic Act No. 10173).",
    ],
    points: [
      "What we keep about clinics: clinic name, address, contact details, login email, the documents you send, your open dates, appointments, and payment records.",
      "Your card details are handled by Stripe. A-Eye never sees or keeps your card number.",
      "We use this information to check applications, run A-Eye, and handle payments. We never sell it. We share it only with the services A-Eye needs to run, like our database, website hosting, picture storage, and payment services.",
      "We keep clinic records while your account is open, and for as long as we need them for our records or by law.",
      "You can ask us to show, fix, or delete your information. Some records, like payment history, may need to be kept.",
      "A clinic can see a patient's booking and eye check result only if that patient booked with that clinic. A-Eye admins see only overall totals. They never see who the patients are or their eye photos.",
    ],
  },
  {
    title: '8. Patient information and AI results',
    points: [
      "Use a patient's information and eye check result only to care for that patient. Keep it private. Don't share it, sell it, or use it for ads.",
      "An A-Eye result is only a first check, not a diagnosis. Your clinic must examine the patient and decide for itself. Never tell a patient that an A-Eye result is their final diagnosis.",
    ],
  },
  {
    title: '9. What A-Eye admins must do',
    points: [
      "Use admin access only for A-Eye work. Keep your password safe and don't share it.",
      "Review every application fairly, based on the documents sent. Keep those documents private. Don't copy or share them.",
      "Use only the overall totals. Never try to find out who a patient is, and keep any downloaded report private.",
      "Check each payment against its receipt before marking it as paid.",
      "Suspend or remove a clinic only for a good reason, like fake documents or breaking these rules.",
    ],
  },
  {
    title: '10. Suspending and removing clinics',
    points: [
      "A-Eye can turn down, suspend, or remove a clinic for fake documents, misuse, marking visits as done when they didn't happen, or breaking these rules in any other way.",
      "A suspended clinic can't log in and won't get new bookings.",
      "Removing a clinic for good deletes its records, documents, and login. Payment records may be kept for accounting.",
      "You still have to pay any unpaid fees after your clinic is suspended or removed. You can ask to leave A-Eye at any time.",
    ],
  },
  {
    title: '11. If something goes wrong',
    body: [
      "A-Eye is a student capstone project and is offered as it is. It may stop working for a while or change. As far as the law allows, A-Eye and its makers are not responsible for medical decisions, how a patient's health turns out, missed appointments, or losses caused by the website being down or making a mistake.",
    ],
  },
  {
    title: '12. Changes to these rules',
    body: [
      "We may update these rules. When we do, the version number and date at the top will change, and we will tell clinics about big changes in the website. If you keep using the website, you accept the new rules.",
    ],
  },
  {
    title: '13. Which laws apply, and how to reach us',
    body: [
      "These rules follow the laws of the Republic of the Philippines.",
      `For questions, requests about your information, or concerns, email: ${CONTACT_EMAIL}`,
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
        Please read these rules carefully. They apply to every clinic that applies to A-Eye or uses this website.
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
          Back to the application form
        </Link>
      </div>
    </div>
  );
}