import { Link } from "react-router";
import { OdontoXBrand } from "./OdontoXBrand";

const sections = [
  {
    title: "1. Using OdontoX",
    content:
      "OdontoX provides tools for dental imaging review, patient communication, appointment workflows, and AI-assisted informational analysis. You must use the platform lawfully and provide accurate account information.",
  },
  {
    title: "2. Medical disclaimer",
    content:
      "OdontoX does not replace a dentist, clinical examination, diagnosis, or treatment plan. AI-generated findings are supportive insights only. A qualified dental professional must review and interpret results before any clinical decision is made.",
  },
  {
    title: "3. Accounts and access",
    content:
      "You are responsible for protecting your login details and for activity performed through your account. Do not share access credentials or attempt to access another user's information without authorization.",
  },
  {
    title: "4. Uploaded images and information",
    content:
      "Only upload dental X-rays, messages, and personal information that you are authorized to use. Uploaded content may be processed to provide requested platform features, including AI-assisted analysis and secure communication.",
  },
  {
    title: "5. Privacy and data handling",
    content:
      "We use account details, uploaded images, and platform activity to operate and improve the requested services. Access is limited to authorized users and service components. Do not upload information that is unrelated to dental care or your use of OdontoX.",
  },
  {
    title: "6. Security",
    content:
      "We apply reasonable technical and organizational safeguards to protect platform data. No online service can guarantee absolute security, so please contact support promptly if you suspect unauthorized access.",
  },
  {
    title: "7. Acceptable use",
    content:
      "Do not misuse the platform, interfere with its operation, upload malicious content, attempt unauthorized access, or use AI-assisted results as a substitute for professional dental care.",
  },
  {
    title: "8. Changes to these terms",
    content:
      "We may update these terms as the platform evolves. The latest version will be published on this page with its effective date. Continuing to use OdontoX after an update means you accept the revised terms.",
  },
];

export function TermsPrivacyPage() {
  return (
    <div className="public-black-theme min-h-screen bg-black px-8 py-8 text-white">
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-10">
        <div className="flex items-center justify-between border-b border-white/25 pb-4">
          <OdontoXBrand to="/" />
          <div className="hidden items-center gap-8 text-[16px] text-white/65 md:flex">
            <Link to="/" className="transition-colors hover:text-white">
              Home
            </Link>
            <Link to="/faq" className="transition-colors hover:text-white">
              FAQ
            </Link>
            <Link to="/login-form" className="transition-colors hover:text-white">
              Sign In
            </Link>
          </div>
        </div>

        <section className="rounded-[32px] border border-white/15 bg-white/8 p-8 backdrop-blur-2xl md:p-12">
          <p className="text-sm uppercase tracking-[0.2em] text-white/55">Legal</p>
          <h1 className="mt-4 text-5xl font-bold tracking-tight">Terms &amp; Privacy Policy</h1>
          <p className="mt-4 text-sm text-white/55">Effective date: June 1, 2026</p>
          <p className="mt-7 max-w-3xl text-lg leading-8 text-white/70">
            These terms explain how OdontoX may be used and how information is handled
            when you create an account or use the platform.
          </p>
        </section>

        <section className="grid gap-4">
          {sections.map((section) => (
            <article
              key={section.title}
              className="rounded-[24px] border border-white/15 bg-white/8 p-6 backdrop-blur-xl"
            >
              <h2 className="text-xl font-bold">{section.title}</h2>
              <p className="mt-3 leading-7 text-white/70">{section.content}</p>
            </article>
          ))}
        </section>

        <section className="rounded-[24px] border border-white/15 bg-white/8 p-6">
          <h2 className="text-xl font-bold">Questions?</h2>
          <p className="mt-3 leading-7 text-white/70">
            For questions about these terms or your data, contact the OdontoX support
            team through the Help Center on the home page.
          </p>
        </section>

        <div className="flex items-center justify-between border-t border-white/20 pt-6 text-sm text-white/55">
          <p>© 2026 OdontoX. All rights reserved.</p>
          <Link to="/" className="transition-colors hover:text-white">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
