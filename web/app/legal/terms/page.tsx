"use client";

import Link from "next/link";
import { LegalShell, Section } from "@/components/LegalShell";

export default function TermsPage() {
  return (
    <LegalShell title="Terms of Service" effective="1 January 2027" lastUpdated="25 December 2026">
      <p>
        These Terms of Service (<b>"Terms"</b>) govern your use of Baserastech Field Pharma
        (the <b>"Service"</b>), a pharmaceutical medical-representative field-force reporting
        platform operated by Baserastech (<b>"Baserastech"</b>, <b>"we"</b>, <b>"us"</b>).
        By creating an account or using the Service, you agree to these Terms. If you
        do not agree, do not use the Service.
      </p>

      <Section n="1" title="The Service">
        <p>
          The Service helps pharmaceutical companies run their field-force operations:
          doctor and chemist visits, daily call reports, tour and beat plans, order
          booking, sample distribution, secondary-sales reporting, expense reimbursement,
          attendance, and management dashboards. The Service is provided as
          software-as-a-service over the public internet.
        </p>
        <p>
          We may improve, modify, or discontinue features from time to time. We will
          give reasonable notice for material changes that reduce functionality.
        </p>
      </Section>

      <Section n="2" title="Who may use the Service">
        <p>
          The Service is for business use by pharmaceutical companies and their authorised
          employees and contractors. You must be at least 18 years old and legally able
          to enter into a contract on behalf of your organisation.
        </p>
        <p>
          The person who creates the company account (<b>"Admin"</b>) represents and
          warrants that they have authority to bind the organisation to these Terms.
        </p>
      </Section>

      <Section n="3" title="Accounts and security">
        <p>
          You are responsible for keeping your account credentials confidential and for
          all activity under your account. You must notify us promptly if you suspect
          unauthorised access. We may suspend accounts that we reasonably believe have
          been compromised, until the Admin resolves the issue.
        </p>
        <p>
          Each user account is for one named individual. You may not share accounts
          between people or sell, lease, or transfer accounts to third parties.
        </p>
      </Section>

      <Section n="4" title="Trial, subscription, and payment">
        <p>
          New companies receive a 7-day free trial with up to 10 user accounts. Continued
          use after the trial requires an active subscription under the plan displayed at
          signup or in the application. All fees are quoted in Indian Rupees and are
          exclusive of applicable taxes (GST), which we will add at the prevailing rate.
        </p>
        <p>
          Subscription fees are billed in advance and are non-refundable except where
          required by applicable law. You authorise us to charge the payment method on
          file for recurring fees until you cancel. If payment fails, we may suspend the
          Service after reasonable notice.
        </p>
        <p>
          If you cancel during a paid period, the Service remains available until the end
          of that period, and no pro-rata refund is given.
        </p>
      </Section>

      <Section n="5" title="Acceptable use">
        <p>You agree not to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>use the Service in violation of any law, including applicable pharmaceutical marketing codes (for example, the Uniform Code of Pharmaceutical Marketing Practices);</li>
          <li>upload content that infringes a third party's intellectual property, privacy, or other rights;</li>
          <li>upload samples, promotional material, or doctor information for which you do not have the right to use;</li>
          <li>attempt to reverse-engineer, decompile, or circumvent any technical limits of the Service;</li>
          <li>use the Service to send unsolicited commercial communications;</li>
          <li>interfere with the Service, probe for vulnerabilities, or attempt to access data belonging to another customer.</li>
        </ul>
      </Section>

      <Section n="6" title="Your content and data">
        <p>
          You retain ownership of all data and content you or your users upload into the
          Service (<b>"Customer Data"</b>), including doctor and chemist records, visit
          notes, photos, orders, and reports. You grant Baserastech a limited licence to
          host, process, transmit, and display Customer Data solely to provide the Service
          to you.
        </p>
        <p>
          You are solely responsible for the accuracy and legality of Customer Data, for
          obtaining any consents from your employees, doctors, chemists, and stockists
          that applicable law requires, and for complying with sector-specific rules on
          medical representative activity.
        </p>
      </Section>

      <Section n="7" title="Our intellectual property">
        <p>
          Baserastech and its licensors own all right, title, and interest in the Service,
          including the software, interface, documentation, and all improvements. These
          Terms do not transfer any intellectual property to you except the right to use
          the Service during an active subscription.
        </p>
      </Section>

      <Section n="8" title="Privacy">
        <p>
          Our handling of personal data is described in our{" "}
          <Link href="/legal/privacy" className="text-[color:var(--primary)] underline">
            Privacy Policy
          </Link>
          , which forms part of these Terms.
        </p>
      </Section>

      <Section n="9" title="Third-party services">
        <p>
          The Service relies on third-party providers for hosting, email delivery,
          authentication, and (when live) payment processing. We vet these providers but
          are not responsible for their independent acts or omissions. Where you sign in
          using Google, Google's own terms govern that sign-in.
        </p>
      </Section>

      <Section n="10" title="Suspension and termination">
        <p>
          You may cancel your subscription from your account at any time. We may suspend
          or terminate your access with reasonable notice if you breach these Terms,
          fail to pay, or use the Service in a way that risks harm to us or other users;
          serious breaches (fraud, security attacks, illegal content) can result in
          immediate termination.
        </p>
        <p>
          On termination, we will make Customer Data available for export for 30 days,
          after which we will delete it from live systems within 90 days and from backups
          in the ordinary backup rotation.
        </p>
      </Section>

      <Section n="11" title="Disclaimers">
        <p>
          The Service is provided on an "as is" and "as available" basis. To the
          maximum extent permitted by law, Baserastech disclaims all warranties, express
          or implied, including merchantability, fitness for a particular purpose,
          non-infringement, uninterrupted availability, and error-free operation. You
          are responsible for assessing whether the Service meets your regulatory and
          operational requirements.
        </p>
      </Section>

      <Section n="12" title="Limitation of liability">
        <p>
          To the maximum extent permitted by law, Baserastech's total liability under
          these Terms in any twelve-month period will not exceed the fees you paid us in
          that period. Neither party will be liable for indirect, incidental, special,
          consequential, or punitive damages, or for lost profits, revenue, goodwill, or
          data. This limitation does not apply to payment obligations, indemnification
          obligations, or liability that cannot be limited by law.
        </p>
      </Section>

      <Section n="13" title="Indemnity">
        <p>
          You will defend, indemnify, and hold Baserastech harmless from third-party
          claims arising from (a) your use of the Service in breach of these Terms,
          (b) Customer Data, or (c) your violation of applicable law, including
          pharmaceutical marketing codes and data-protection law.
        </p>
      </Section>

      <Section n="14" title="Changes to these Terms">
        <p>
          We may update these Terms as the Service evolves. If a change materially
          affects your rights, we will give at least 30 days' notice by email or in the
          application. Your continued use of the Service after the effective date of the
          revised Terms constitutes acceptance.
        </p>
      </Section>

      <Section n="15" title="Governing law and disputes">
        <p>
          These Terms are governed by the laws of India. Any dispute arising out of or
          relating to these Terms will be resolved by arbitration in Delhi under the
          Arbitration and Conciliation Act, 1996, before a sole arbitrator appointed by
          mutual agreement. The seat and venue of arbitration will be Delhi and the
          language will be English. Nothing in this clause prevents either party from
          seeking injunctive relief in a court of competent jurisdiction.
        </p>
      </Section>

      <Section n="16" title="Contact">
        <p>
          For questions about these Terms, email{" "}
          <a href="mailto:legal@baserastech.com" className="text-[color:var(--primary)] underline">
            legal@baserastech.com
          </a>
          .
        </p>
      </Section>
    </LegalShell>
  );
}
