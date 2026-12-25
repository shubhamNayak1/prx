"use client";

import { LegalShell, Section } from "@/components/LegalShell";

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy" effective="1 January 2027" lastUpdated="25 December 2026">
      <p>
        Baserastech (<b>"we"</b>, <b>"us"</b>) runs Baserastech Field Pharma (the <b>"Service"</b>),
        a field-force reporting platform for pharmaceutical companies. This Privacy Policy
        explains what personal data we handle, why, and what rights you have. It is
        aligned with the Digital Personal Data Protection Act, 2023 and the Information
        Technology Act, 2000 of India.
      </p>
      <p>
        The Service is business-to-business: your employer (the <b>"Customer"</b>) is the
        data fiduciary for the records they upload about their employees, doctors, chemists,
        and stockists. Baserastech is a data processor acting on the Customer's documented
        instructions. For personal data belonging to end-users of this platform (your account
        profile), Baserastech is the fiduciary.
      </p>

      <Section n="1" title="Data we collect">
        <p><b>Account data.</b> Name, email, phone number (optional), role, employee code, manager relationship, password hash, and sign-in timestamps.</p>
        <p><b>Field activity.</b> Visits with timestamps, photos and location (latitude/longitude), attendance punches with photos, daily call reports, expenses with receipts, tour and beat plans.</p>
        <p><b>Customer-business data.</b> Doctor, chemist, and stockist records, orders, sample distributions, secondary-sales uploads, retail-prescription-audit entries. This data is the Customer's; we process it on their behalf.</p>
        <p><b>Operational logs.</b> IP addresses, user-agent strings, error traces, and slow-query traces, used for security and to keep the Service running.</p>
      </Section>

      <Section n="2" title="How we use data">
        <p>We use the data listed above only to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>provide and maintain the Service — authentication, visit capture, dashboards, reports, PDF and CSV exports;</li>
          <li>send operational emails (verification, password reset, service notifications);</li>
          <li>protect the Service against abuse — rate limiting, anomaly detection, error monitoring;</li>
          <li>comply with legal obligations and respond to lawful requests from authorities;</li>
          <li>improve the Service in aggregated and de-identified form.</li>
        </ul>
        <p>
          We do not sell personal data. We do not use Customer Data to train general-purpose
          machine-learning models. We do not use Customer Data for cross-customer analytics.
        </p>
      </Section>

      <Section n="3" title="Who sees your data">
        <p>
          Within your tenant, access is scoped by role: field persons see their own records,
          regional and senior managers see their reporting subtree, and the Customer's admins
          see the whole tenant. Baserastech staff access production data only on a strict
          need-to-know basis — to fix issues or honour support requests — and such access is
          logged.
        </p>
        <p>We share data with the following processors to deliver the Service:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Amazon Web Services</b> — hosting of application servers, databases, and photo object storage. Data stored in the ap-south-1 (Mumbai) region unless we tell you otherwise in advance.</li>
          <li><b>Resend</b> — transactional email delivery for verification and reset links.</li>
          <li><b>Google Sign-In</b> — authentication when a user chooses the "Sign in with Google" button.</li>
          <li><b>Razorpay (or equivalent)</b> — payment processing once paid plans go live.</li>
        </ul>
        <p>Each processor is bound by a written agreement to use the data only to perform the service they provide to us.</p>
      </Section>

      <Section n="4" title="Where data is stored">
        <p>
          Application data is stored in managed Postgres databases in India. Photos are stored
          in Amazon S3 in the ap-south-1 (Mumbai) region. Transit between your browser or
          device and our servers is encrypted with TLS. Photos are retrieved through
          short-lived presigned URLs. Passwords are stored as bcrypt hashes.
        </p>
      </Section>

      <Section n="5" title="Retention">
        <p>
          While a Customer has an active subscription, we retain their data to operate the
          Service. After cancellation or termination, Customer Data remains available for
          export for 30 days, is deleted from live systems within 90 days thereafter, and is
          purged from routine backups in the ordinary rotation cycle (typically within 35
          additional days). We may retain minimum legally required records (for example,
          tax invoices) for longer, as Indian law requires.
        </p>
      </Section>

      <Section n="6" title="Your rights">
        <p>Under applicable law, you may have the right to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>access the personal data we hold about you;</li>
          <li>correct inaccurate or incomplete personal data;</li>
          <li>withdraw consent, where processing is based on consent;</li>
          <li>request erasure of your personal data, subject to legitimate retention needs;</li>
          <li>nominate a person to exercise your rights in the event of your death or incapacity;</li>
          <li>complain to the Data Protection Board of India.</li>
        </ul>
        <p>
          Because the Service is primarily B2B, Customer employees should raise rights
          requests with their employer (the Customer) first. If a request cannot be
          resolved there, write to us at the address below.
        </p>
      </Section>

      <Section n="7" title="Security">
        <p>
          We maintain administrative, technical, and physical safeguards appropriate to the
          sensitivity of the data we handle: TLS in transit, encryption at rest for
          databases and object storage, bcrypted passwords, role-scoped application access,
          rate limiting on authentication endpoints, and audit logs for admin actions. No
          internet-connected service is perfectly secure, and we cannot guarantee absolute
          security.
        </p>
        <p>
          If a personal data breach materially affects you, we will notify you and the
          Data Protection Board of India as applicable law requires.
        </p>
      </Section>

      <Section n="8" title="Cookies and local storage">
        <p>
          The Service uses local storage in your browser to hold your sign-in token and
          an outbox for offline field entries. We do not use third-party advertising cookies.
          Essential first-party storage used for sign-in and offline support does not require
          consent under Indian law.
        </p>
      </Section>

      <Section n="9" title="Children">
        <p>The Service is not intended for anyone under 18. Do not create an account if you are under 18.</p>
      </Section>

      <Section n="10" title="International transfers">
        <p>
          Our primary infrastructure is in India. Some processors (for example, Resend for
          transactional email) may process metadata outside India. Where we transfer personal
          data outside India, we do so only to jurisdictions permitted under applicable law
          and on the basis of processor agreements that require equivalent protection.
        </p>
      </Section>

      <Section n="11" title="Changes to this Policy">
        <p>
          We may update this Privacy Policy as the Service evolves. For material changes,
          we will give at least 30 days' notice by email or in the application before the
          change takes effect.
        </p>
      </Section>

      <Section n="12" title="Grievance officer">
        <p>
          In accordance with the Information Technology Act, 2000 and the Consumer Protection
          Act, 2019, the grievance officer for the Service may be contacted at:
        </p>
        <p className="pl-4 border-l-2 border-[color:var(--outline)]">
          Grievance Officer<br />
          Baserastech<br />
          Email:{" "}
          <a href="mailto:grievance@baserastech.com" className="text-[color:var(--primary)] underline">
            grievance@baserastech.com
          </a>
        </p>
        <p>
          We will acknowledge grievances within 48 hours and dispose of them within one
          month of receipt.
        </p>
      </Section>
    </LegalShell>
  );
}
