import { useState } from "react";
import { Link } from "react-router";
import { OdontoXBrand } from "./OdontoXBrand";
import { PublicSupportWidget } from "./PublicSupportWidget";

export function AboutUsPage() {
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportPrefill, setSupportPrefill] = useState("");

  const pillars = [
    {
      title: "Built for dental teams",
      description:
        "OdontoX is designed to support dentists, clinics, and patient workflows with practical tools that fit real care settings.",
    },
    {
      title: "AI with professional review",
      description:
        "Our platform highlights areas of interest in panoramic X-rays and keeps the dentist in the loop for interpretation and decisions.",
    },
    {
      title: "Clear patient communication",
      description:
        "We help turn complex results into something patients can actually understand, review, and discuss with their clinician.",
    },
    {
      title: "Security first",
      description:
        "Patient data is handled with privacy and access control in mind, so the experience stays professional and safe.",
    },
  ];

  const values = [
    "Useful over flashy",
    "Human review over blind automation",
    "Simple workflows over clutter",
    "Trustworthy communication over guesswork",
  ];

  return (
    <div className="min-h-screen bg-black px-8 py-8 text-white">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-10">
        <div className="flex items-center justify-between border-b border-white/25 pb-4">
          <OdontoXBrand to="/" />
          <div className="hidden items-center gap-8 text-[16px] text-white/65 md:flex">
            <Link to="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <Link to="/faq" className="hover:text-white transition-colors">
              FAQ
            </Link>
            <Link to="/login-form" className="hover:text-white transition-colors">
              Sign In
            </Link>
          </div>
        </div>

        <section className="grid gap-8 rounded-[32px] border border-white/15 bg-white/8 p-8 backdrop-blur-2xl md:grid-cols-[1.2fr_0.8fr] md:p-12">
          <div className="space-y-6">
            <p className="text-sm uppercase tracking-[0.2em] text-white/55">About OdontoX</p>
            <h1 className="max-w-3xl text-5xl font-bold leading-[1.05] md:text-6xl">
              A calm, practical AI platform for dental imaging and patient review.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-white/70">
              OdontoX helps dental teams review panoramic X-rays, organize cases, and communicate findings more clearly without turning the workflow into extra noise.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/login-form"
                className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-white/90"
              >
                Get started
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSupportPrefill("I want to learn more about OdontoX.");
                  setSupportOpen(true);
                }}
                className="rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Contact support
              </button>
            </div>
          </div>

          <div className="rounded-[28px] border border-white/15 bg-white/10 p-6">
            <h2 className="mb-4 text-2xl font-bold">What we focus on</h2>
            <div className="space-y-3 text-white/75">
              {values.map((value) => (
                <div key={value} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  {value}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          {pillars.map((pillar) => (
            <article
              key={pillar.title}
              className="rounded-[24px] border border-white/15 bg-white/8 p-6 backdrop-blur-xl"
            >
              <h2 className="text-2xl font-bold">{pillar.title}</h2>
              <p className="mt-3 text-[16px] leading-7 text-white/70">{pillar.description}</p>
            </article>
          ))}
        </section>

        <section className="rounded-[32px] border border-white/15 bg-white/8 p-8 backdrop-blur-2xl">
          <h2 className="text-3xl font-bold">Who it is for</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              "Dentists who need faster review and clearer summaries.",
              "Clinics that want more organized patient communication.",
              "Teams that want AI help without losing clinical oversight.",
            ].map((item) => (
              <div key={item} className="rounded-[20px] border border-white/10 bg-black/20 p-5 text-white/75">
                {item}
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col items-start justify-between gap-6 rounded-[32px] border border-white/15 bg-white/8 p-8 md:flex-row md:items-center">
          <div>
            <h2 className="text-3xl font-bold">Need help or want a walkthrough?</h2>
            <p className="mt-2 max-w-2xl text-white/70">
              Open support and we&apos;ll help you get oriented with the platform.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setSupportPrefill("");
                setSupportOpen(true);
              }}
              className="rounded-full border border-white/20 px-5 py-3 font-semibold text-white transition-colors hover:bg-white/10"
            >
              Help center
            </button>
            <Link
              to="/faq"
              className="rounded-full bg-white px-5 py-3 font-semibold text-black transition-colors hover:bg-white/90"
            >
              FAQ
            </Link>
          </div>
        </section>

        <div className="flex items-center justify-between border-t border-white/20 pt-6 text-sm text-white/55">
          <p>© 2026 OdontoX. All rights reserved.</p>
          <Link to="/" className="hover:text-white transition-colors">
            Back to home
          </Link>
        </div>
      </div>

      <PublicSupportWidget
        open={supportOpen}
        onOpenChange={setSupportOpen}
        prefillMessage={supportPrefill}
      />
    </div>
  );
}
