import { type MouseEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import { OdontoXBrand } from "../app/components/OdontoXBrand";
import { PublicSupportWidget } from "../app/components/PublicSupportWidget";
import svgPaths from "./svg-st3kugr4zk";
import heroAiDemoVideo from "./landing-media/hero-ai-demo.mp4";
import aiXrayPreviewImage from "./landing-media/ai-xray-preview.jpeg";
import dentalProfessionalsPreviewImage from "./landing-media/dental-professionals-preview.png";
import untitledDesign6Video from "./landing-media/Untitled design (6).mp4";

const makeSvgDataUrl = (label: string, from: string, to: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="rgba(255,255,255,0.82)" font-family="Inter, Arial, sans-serif" font-size="46">${label}</text></svg>`
  )}`;

const imgCustomerCare = makeSvgDataUrl("Customer Care", "#7f8ea3", "#4a5568");

type LandingSectionId = "model" | "features";

const LANDING_SCROLL_OFFSETS: Record<LandingSectionId, number> = {
  model: 1573,
  features: 2977,
};

function isLandingSectionId(value: string): value is LandingSectionId {
  return value === "model" || value === "features";
}

function scrollToLandingSection(sectionId: LandingSectionId, behavior: ScrollBehavior = "smooth") {
  const target = document.getElementById(sectionId);

  if (target) {
    target.scrollIntoView({ behavior, block: "start" });
    return;
  }

  window.scrollTo({
    top: LANDING_SCROLL_OFFSETS[sectionId],
    behavior,
  });
}

function handleLandingNavClick(event: MouseEvent<HTMLAnchorElement>, sectionId: LandingSectionId) {
  event.preventDefault();
  window.history.pushState(null, "", `#${sectionId}`);
  scrollToLandingSection(sectionId);
}

function Text() {
  return (
    <div className="content-stretch flex flex-col gap-[32px] items-center leading-[0] not-italic relative shrink-0 text-center w-[862px]" data-name="Text">
      <div className="flex flex-col font-['Inter'] font-bold justify-center relative shrink-0 text-[64px] text-white tracking-[-1.28px] w-[832px]">
        <h1 className="block leading-[1.1] font-bold text-[48px]">AI-Assisted Dental X-ray Analysis, Guided by Dentists</h1>
      </div>
      <div className="flex flex-col font-['Inter'] font-medium justify-center relative shrink-0 text-[24px] text-[rgba(255,255,255,0.55)] tracking-[-0.12px] w-[1176px]">
        <p className="leading-[1.45] text-[20px]">
          {'Clear visual insights from panoramic dental X-rays, supported by AI.'.split('').map((char, index) => (
            <span
              key={index}
              className="inline-block transition-all duration-300 ease-out hover:text-white hover:font-bold hover:scale-[1.15] cursor-default"
            >
              {char === ' ' ? '\u00A0' : char}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

function PrimaryButton() {
  return (
    <Link to="/login-form" className="bg-white content-stretch flex items-center justify-center px-[16px] py-[12px] relative rounded-[12px] shrink-0 hover:scale-[1.02] transition-transform" data-name="Primary button">
      <div className="flex flex-col font-['Inter'] font-medium justify-center leading-[0] not-italic relative shrink-0 text-[#1e1e1e] text-[18px] text-center tracking-[-0.09px] whitespace-nowrap">
        <p className="leading-[1.45] text-[16px] font-bold">Use OdontoX AI tool</p>
      </div>
    </Link>
  );
}

function SecondaryButton() {
  return (
    <Link to="/dentist/login" className="content-stretch flex items-center justify-center px-[16px] py-[12px] relative rounded-[12px] shrink-0" data-name="Secondary button">
      <div aria-hidden="true" className="absolute border-2 border-[rgba(255,255,255,0.15)] border-solid inset-0 pointer-events-none rounded-[12px]" />
      <div className="flex flex-col font-['Inter'] font-medium justify-center leading-[0] not-italic relative shrink-0 text-[18px] text-left text-white tracking-[-0.09px] whitespace-nowrap">
        <p className="leading-[1.45] text-[14px]">Dentist Login</p>
      </div>
    </Link>
  );
}

function Buttons() {
  return (
    <div className="content-center cursor-pointer flex flex-wrap gap-[16px] items-center relative shrink-0" data-name="Buttons">
      <PrimaryButton />
      <SecondaryButton />
    </div>
  );
}

function Hero() {
  return (
    <section className="absolute content-stretch flex flex-col gap-[28px] items-center justify-center left-[88px] pb-[124px] pt-[120px] px-[24px] top-[118px] w-[1280px]" data-name="Hero 1">
      <Text />
      <Buttons />
      <div className="relative mt-[-4px] h-[clamp(380px,38vw,560px)] w-[min(1240px,calc(100vw-32px))] overflow-hidden rounded-[8px] bg-black">
        <video
          className="h-full w-full object-cover"
          src={heroAiDemoVideo}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="OdontoX AI tool preview"
        />
      </div>
    </section>
  );
}

function CustomerCare() {
  return (
    <div className="fixed right-[40px] bottom-[40px] rounded-[41px] size-[77px] z-50" data-name="Customer Care">
      <img alt="" className="absolute inset-0 max-w-none object-cover pointer-events-none rounded-[41px] size-full" src={imgCustomerCare} />
      <div className="absolute bg-[rgba(255,255,255,0.3)] border border-solid border-white inset-0 rounded-[41px]" data-name="Icon Background" />
      <div className="absolute inset-[16.88%_10.39%_16.88%_11.69%]" data-name="Vector">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 60 51">
          <g id="Vector">
            <path d={svgPaths.p34c3b580} fill="white" />
            <path d={svgPaths.p17bce000} fill="var(--fill-0, white)" />
          </g>
        </svg>
      </div>
    </div>
  );
}

function MenuItems() {
  return (
    <div className="flex gap-[48px] items-center font-['Inter'] font-normal text-[20px] text-[rgba(255,255,255,0.55)] whitespace-nowrap" data-name="Menu Items">
      <a href="#model" onClick={(event) => handleLandingNavClick(event, "model")} className="leading-[normal] cursor-pointer hover:text-white transition-colors">Our AI Model</a>
      <a href="#features" onClick={(event) => handleLandingNavClick(event, "features")} className="leading-[normal] cursor-pointer hover:text-white transition-colors">Features</a>
      <Link to="/signup" className="leading-[normal] cursor-pointer hover:text-white transition-colors">Get Started</Link>
      <Link to="/about" className="leading-[normal] cursor-pointer hover:text-white transition-colors">About Us</Link>
    </div>
  );
}

function LogoContainer() {
  return (
    <OdontoXBrand
      className="font-['Inter']"
      logoClassName="h-[42px] w-[43px]"
      textClassName="text-[32px]"
    />
  );
}

function Navbar() {
  return (
    <div className="absolute left-[108px] right-[108px] top-[50px]" data-name="Navbar">
      <div className="flex items-center justify-between w-full">
        <LogoContainer />
        <MenuItems />
      </div>
      <div className="absolute h-0 left-0 top-[43px] w-full">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
    </div>
  );
}

function Group2() {
  const modelSteps = [
    "Upload a panoramic dental X-ray image.",
    "AI processes the image and identifies areas of interest.",
    "Results are generated with visual highlights and explanations.",
    "Findings can be reviewed, downloaded, or shared.",
    "Feedback and confirmations help improve system accuracy.",
  ];

  return (
    <div className="absolute contents left-[71px] top-[2349px]">
      <div className="-translate-x-1/2 absolute h-[340px] left-[calc(50%-347px)] overflow-hidden rounded-[52px] top-[2382px] w-[604px] border border-solid border-white bg-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.45)]" data-name="Process step background">
        <video
          className="h-full w-full object-cover"
          src={untitledDesign6Video}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="How OdontoX model works"
        />
      </div>
      <div className="absolute left-[742px] top-[2440px] w-[650px]">
        <div className="relative pl-[42px]">
          <div className="absolute left-[5px] top-[11px] h-[calc(100%-22px)] w-px bg-white/38" />
          <div className="space-y-[25px]">
            {modelSteps.map((step) => (
              <div key={step} className="relative flex min-h-[30px] items-start">
                <span className="absolute left-[-42px] top-[8px] size-[12px] rounded-full bg-[#D9D9D9]" />
                <p className="font-['Inter'] text-[23px] font-normal leading-[1.28] tracking-[-0.46px] text-white">
                  {step}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="absolute font-['Inter'] font-bold leading-[1.1] left-[745px] not-italic text-[36px] text-white top-[2349px] tracking-[-0.72px] whitespace-nowrap">How does our model works?</p>
    </div>
  );
}

function Group1() {
  return (
    <div className="absolute contents left-[107px] top-[1573px]">
      <div className="absolute bg-[rgba(255,255,255,0.15)] border border-solid border-white h-[593px] left-[107px] rounded-[84px] top-[1573px] w-[1270px]" data-name="X-ray image background" />
      <div className="absolute h-[454px] left-[158px] rounded-[36px] top-[1648px] w-[498px]" data-name="X-ray image">
        <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-[36px]">
          <img alt="AI-assisted dental X-ray preview" className="h-full w-full object-contain bg-black" src={aiXrayPreviewImage} />
        </div>
      </div>
      <div className="-translate-y-1/2 absolute flex flex-col font-['Inter'] font-normal h-[332px] justify-center leading-[0] left-[709px] not-italic text-[20px] text-white top-[1875px] tracking-[-0.4px] w-[620px] whitespace-pre-wrap">
        <p className="leading-[1.1] mb-0">The platform applies artificial intelligence to analyze panoramic dental X-ray images and identify regions that may require professional attention.</p>
        <p className="leading-[1.1] mb-0">
          <br aria-hidden="true" />
          {` Detected areas are highlighted visually to support dentists during the evaluation process and help patients better understand their X-ray results.`}
        </p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1]">All AI-generated findings are presented as supportive insights only and must be reviewed and interpreted by qualified dental professionals before any clinical decision is made.</p>
      </div>
      <p className="absolute font-['Inter'] font-bold leading-[1.1] left-[675px] not-italic text-[36px] text-white top-[1626px] tracking-[-0.72px] whitespace-nowrap">AI-Assisted Dental X-ray Analysis</p>
    </div>
  );
}

function ValidationFeatureIconContainer() {
  return (
    <div className="w-[40px] h-[38px] mx-auto mb-[20px]" data-name="Validation feature icon container">
      <svg className="block size-full ml-[-106px] mr-[0px] my-[0px]" fill="none" preserveAspectRatio="none" viewBox="0 0 34.5959 38">
        <g id="Validation feature icon container" className="transition-colors duration-500">
          <path d={svgPaths.p21389d80} className="group-hover:fill-black fill-white transition-colors duration-500" id="Vector" />
          <path d={svgPaths.p255e5800} className="group-hover:fill-black fill-white transition-colors duration-500" id="Vector_2" />
          <path d={svgPaths.p3b056500} className="group-hover:fill-black fill-white transition-colors duration-500" id="Vector_3" />
        </g>
      </svg>
    </div>
  );
}

function ValidationFeatureCard() {
  return (
    <div 
      className="group relative border border-solid border-white h-[246px] rounded-[46px] w-[318px] overflow-hidden transition-all duration-500 hover:rotate-[-5deg] hover:scale-105 hover:z-10 hover:shadow-[0_0_60px_rgba(255,255,255,0.6)]" 
      data-name="Validation feature card"
    >
      {/* Gradient fill from bottom */}
      <div className="absolute inset-0 bg-gradient-to-t from-white via-white to-transparent translate-y-full group-hover:translate-y-0 transition-transform duration-700 ease-out" />
      
      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-start pt-[40px] px-[28px]">
        <ValidationFeatureIconContainer />
        <h3 className="font-['Inter'] font-bold text-white group-hover:text-black text-left w-full tracking-[-0.48px] mb-[12px] transition-colors duration-500 text-[20px]">
          Dentist-Supervised
        </h3>
        <p className="font-['Inter'] font-normal text-[16px] text-white group-hover:text-black text-left tracking-[-0.32px] leading-[1.1] transition-colors duration-500">
          AI-generated findings are reviewed and validated by qualified dental professionals.
        </p>
      </div>
    </div>
  );
}

function DisclaimerFeatureIconContainer1() {
  return (
    <div className="w-[38px] h-[38px] mx-auto mb-[20px]" data-name="Disclaimer feature icon container">
      <svg className="block size-full ml-[-113px] mr-[0px] my-[0px]" fill="none" preserveAspectRatio="none" viewBox="0 0 30.4 38">
        <g id="Disclaimer feature icon container" className="transition-colors duration-500">
          <path d={svgPaths.p15f2c6f0} className="group-hover:fill-black fill-white transition-colors duration-500" id="Vector" />
          <path d={svgPaths.p2a529900} className="group-hover:fill-black fill-white transition-colors duration-500" id="Vector_2" />
        </g>
      </svg>
    </div>
  );
}

function DisclaimerFeatureIconContainer() {
  return (
    <div className="contents" data-name="Disclaimer feature icon container">
      <DisclaimerFeatureIconContainer1 />
    </div>
  );
}

function DisclaimerFeatureCard() {
  return (
    <div 
      className="group relative border border-solid border-white h-[246px] rounded-[46px] w-[318px] overflow-hidden transition-all duration-500 hover:rotate-[-5deg] hover:scale-105 hover:z-10 hover:shadow-[0_0_60px_rgba(255,255,255,0.6)]" 
      data-name="Disclaimer feature card"
    >
      {/* Gradient fill from bottom */}
      <div className="absolute inset-0 bg-gradient-to-t from-white via-white to-transparent translate-y-full group-hover:translate-y-0 transition-transform duration-700 ease-out" />
      
      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-start pt-[40px] px-[20px]">
        <DisclaimerFeatureIconContainer />
        <h3 className="font-['Inter'] font-bold text-white group-hover:text-black text-left w-full tracking-[-0.48px] mb-[12px] transition-colors duration-500 text-[20px]">
          Medical Disclaimer Applied
        </h3>
        <p className="font-['Inter'] font-normal text-[16px] text-white group-hover:text-black text-left tracking-[-0.32px] leading-[1.1] transition-colors duration-500">
          The system provides AI-assisted analysis and does not replace professional medical diagnosis.
        </p>
      </div>
    </div>
  );
}

function LanguageFeatureCard() {
  return (
    <div 
      className="group relative border border-solid border-white h-[246px] rounded-[46px] w-[318px] overflow-hidden transition-all duration-500 hover:rotate-[-5deg] hover:scale-105 hover:z-10 hover:shadow-[0_0_60px_rgba(255,255,255,0.6)]" 
      data-name="Language feature card"
    >
      {/* Gradient fill from bottom */}
      <div className="absolute inset-0 bg-gradient-to-t from-white via-white to-transparent translate-y-full group-hover:translate-y-0 transition-transform duration-700 ease-out" />
      
      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-start pt-[40px] px-[20px]">
        <div className="w-[38px] h-[38px] mx-auto mb-[20px]" data-name="Vector">
          <svg className="block size-full ml-[-113px] mr-[0px] my-[0px]" fill="none" preserveAspectRatio="none" viewBox="0 0 38 38">
            <path d={svgPaths.p7d4ac00} className="group-hover:fill-black fill-white transition-colors duration-500" id="Vector" />
          </svg>
        </div>
        <h3 className="font-['Inter'] font-bold text-white group-hover:text-black text-left w-full tracking-[-0.48px] mb-[12px] transition-colors duration-500 text-[20px]">
          {`Arabic & English Support`}
        </h3>
        <p className="font-['Inter'] font-normal text-[16px] text-white group-hover:text-black text-left tracking-[-0.32px] leading-[1.1] transition-colors duration-500">
          The platform supports both Arabic and English interfaces for accessibility.
        </p>
      </div>
    </div>
  );
}

function SecurityFeatureCard() {
  return (
    <div 
      className="group relative border border-solid border-white h-[246px] rounded-[46px] w-[318px] overflow-hidden transition-all duration-500 hover:rotate-[-5deg] hover:scale-105 hover:z-10 hover:shadow-[0_0_60px_rgba(255,255,255,0.6)]" 
      data-name="Security feature card"
    >
      {/* Gradient fill from bottom */}
      <div className="absolute inset-0 bg-gradient-to-t from-white via-white to-transparent translate-y-full group-hover:translate-y-0 transition-transform duration-700 ease-out" />
      
      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-start pt-[40px] px-[28px]">
        <div className="w-[30px] h-[38px] mx-auto mb-[20px]" data-name="Vector">
          <svg className="block size-full fill-none ml-[-106px] mr-[0px] my-[0px]" fill="none" preserveAspectRatio="none" viewBox="0 0 30 38">
            <path d={svgPaths.p19a7ef00} className="group-hover:fill-black fill-white transition-colors duration-500" id="Vector" />
          </svg>
        </div>
        <h3 className="font-['Inter'] font-bold text-white group-hover:text-black text-left w-full tracking-[-0.48px] mb-[12px] transition-colors duration-500 text-[20px]">
          {`Secure & Encrypted`}
        </h3>
        <p className="font-['Inter'] font-normal text-[16px] text-white group-hover:text-black text-left tracking-[-0.32px] leading-[1.1] transition-colors duration-500">
          All uploaded dental X-ray images and user data are securely stored and encrypted during processing and transmission.
        </p>
      </div>
    </div>
  );
}

function Group() {
  return (
    <div className="absolute left-[58px] top-[1031px] flex gap-[25px] peer-hover:opacity-50">
      <SecurityFeatureCard />
      <ValidationFeatureCard />
      <DisclaimerFeatureCard />
      <LanguageFeatureCard />
    </div>
  );
}

function Group3() {
  const professionalFeatures = [
    "Review AI-assisted X-ray analysis with clearly highlighted regions and confidence indicators.",
    "Access organized patient cases including current and historical X-ray images.",
    "Compare previous and recent X-rays side by side to monitor treatment progress.",
    "Add professional notes and feedback to support diagnosis and communication.",
    "Generate structured diagnostic reports for documentation and patient reference.",
    "Communicate securely with patients through the built-in messaging system.",
  ];

  return (
    <div className="absolute left-0 top-[2928px] w-full overflow-hidden px-[clamp(24px,8vw,134px)]">
      <div className="mx-auto grid w-full max-w-[1360px] grid-cols-[minmax(0,570px)_minmax(560px,1fr)] items-center gap-[clamp(42px,5vw,82px)] max-[1050px]:grid-cols-1">
        <div className="min-w-0">
          <h2 className="font-['Inter'] text-[clamp(28px,3vw,36px)] font-bold leading-[1.15] text-white">
            Designed for Dental Professionals
          </h2>
          <div className="relative mt-9 pl-8">
            <div className="absolute left-[5px] top-[8px] h-[calc(100%-16px)] w-px bg-white/38" />
            <div className="space-y-5">
              {professionalFeatures.map((feature) => (
                <div key={feature} className="relative">
                  <span className="absolute left-[-32px] top-[7px] size-3 rounded-full bg-[#D9D9D9]" />
                  <p className="font-['Inter'] text-[clamp(16px,1.7vw,22px)] font-normal leading-[1.35] text-white">
                    {feature}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 justify-end max-[1050px]:justify-center">
          <img
            alt="OdontoX dental professionals preview"
            className="block h-auto max-h-[690px] w-full max-w-[820px] rotate-[-3deg] object-contain drop-shadow-[0_30px_65px_rgba(0,0,0,0.55)] transition-transform duration-500 hover:rotate-[-1deg] max-[1050px]:max-h-[520px] max-[1050px]:max-w-[min(820px,100%)] max-[1050px]:rotate-0"
            src={dentalProfessionalsPreviewImage}
          />
        </div>
      </div>
    </div>
  );
}

function Group4() {
  const [openItem, setOpenItem] = useState("");

  const faqs = [
    {
      id: "how-this-work",
      question: "How this work?",
      answer:
        "Yet bed any for assistance indulgence unpleasing. Not thoughts all exercise blessing. Indulgence way everything joy alteration boisterous the attachment.",
    },
    {
      id: "additional-fee",
      question: "Are there any additional fee?",
      answer: "All core features are included in the base subscription. Additional storage or advanced analytics may incur extra fees.",
    },
    {
      id: "get-app",
      question: "How can I get the app?",
      answer: "The application is web-based and accessible through any modern browser. No installation required. Mobile apps are coming soon.",
    },
    {
      id: "features",
      question: "What features do you offer and other not?",
      answer: "We offer AI-assisted dental X-ray analysis, dentist supervision, secure encryption, multilingual support, and professional reporting tools.",
    },
  ];

  const toggleItem = (id: string) => {
    setOpenItem(openItem === id ? "" : id);
  };

  return (
    <div className="absolute left-[134px] top-[3594px] w-[1071.2px] h-[373.6px]">
      {/* Left side - Heading and intro */}
      <div className="absolute left-0 top-0 w-[564px] h-[117px]">
        {/* Heading */}
        <div className="absolute left-0 top-[-3.4px]">
          <h2 className="font-['Inter'] font-bold text-[48px] leading-[60px] text-white mb-0">
            Any questions?
          </h2>
        </div>
        <div className="absolute left-0 top-[56.6px]">
          <h3 className="font-['Inter'] font-bold text-[36px] leading-[60px] text-white mb-0">
            We got you.
          </h3>
        </div>
      </div>

      {/* Paragraph with decorative elements */}
      <div className="absolute left-[32px] top-[132px] w-[468px]">
        {/* Vertical line - positioned at left: 146.01px from page, which is 146.01 - 134 = 12.01px from container */}
        <div 
          className="absolute left-[12.01px] top-[98px] w-[199.02px] h-0 border-t border-white opacity-38 mx-[-34px] my-[67px]"
          style={{ transform: 'rotate(-90deg)', transformOrigin: 'left top' }}
        />
        
        {/* Top gray dot - positioned at left: 140px from page, which is 140 - 134 = 6px from container */}
        <div className="absolute left-[-27px] top-[10.01px] size-[12px]">
          <svg className="block size-full" fill="none" viewBox="0 0 12 12">
            <circle cx="6" cy="6" fill="#D9D9D9" r="6" />
          </svg>
        </div>

        {/* Sample paragraph text */}
        <div className="mb-[24px]">
          <p className="font-['Inter'] font-normal text-[20px] leading-[29px] text-[#D1D5DC] px-[0px] py-[0px]">
            Yet bed any for assistance indulgence unpleasing. Not thoughts all exercise blessing. Indulgence way everything joy alteration boisterous the attachment.
          </p>
        </div>

        {/* Bottom purple dot - positioned at left: 140px from page, top: 3854.01px, which is 3854.01 - 3594 = 260.01px from container top */}
        <div className="absolute left-[-27px] top-[133.01px] size-[12px]">
          <svg className="block size-full" fill="none" viewBox="0 0 12 12">
            <circle cx="6" cy="6" fill="#7C86FF" r="6" />
          </svg>
        </div>

        {/* More FAQs link - positioned at left: 168px from page, which is 168 - 134 = 34px from container */}
        <Link to="/faq" className="absolute left-[34px] top-[255px] inline-flex items-center gap-[8px] font-['Inter'] font-medium leading-[24px] text-[#7C86FF] hover:text-[#9CA8FF] transition-colors text-[13px] mx-[-28px] my-[-130px]">
          More FAQs
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M3.33333 8H12.6667" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M8 3.33333L12.6667 8L8 12.6667" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </div>

      {/* Right side - FAQ Accordion - positioned at left: 736px from page, which is 736 - 134 = 602px from container */}
      <div className="absolute left-[602px] top-[6px] w-[469.2px]">
        {faqs.map((faq, index) => {
          const isOpen = openItem === faq.id;
          
          return (
            <div key={faq.id}>
              {/* FAQ Button */}
              <div 
                className="box-border flex flex-row justify-between items-start pt-[24px] pb-0 px-0 cursor-pointer hover:bg-white/5 transition-colors border-b-[0.8px] border-[#364153]"
                onClick={() => toggleItem(faq.id)}
              >
                <div className="flex-grow">
                  <p className="font-['Inter'] font-medium text-[20px] leading-[24px] text-white mb-0 pb-[24px]">
                    {faq.question}
                  </p>
                </div>
                <div className="size-[20px] flex-shrink-0 ml-[16px]">
                  {isOpen ? (
                    <svg className="block size-full" fill="none" viewBox="0 0 20 20">
                      <path d="M4.16667 10H15.8333" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.66667" />
                    </svg>
                  ) : (
                    <svg className="block size-full" fill="none" viewBox="0 0 20 20">
                      <path d="M4.16667 10H15.8333" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.66667" />
                      <path d="M10 4.16667V15.8333" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.66667" />
                    </svg>
                  )}
                </div>
              </div>
              
              {/* FAQ Answer */}
              {isOpen && (
                <div className="w-[469.2px] pt-[24px] pb-0">
                  <p className="font-['Inter'] font-normal text-[16px] leading-[26px] text-[#D1D5DC] mb-0">
                    {faq.answer}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Desktop() {
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportPrefill, setSupportPrefill] = useState("");

  useEffect(() => {
    const scrollFromHash = () => {
      const sectionId = window.location.hash.replace("#", "");

      if (isLandingSectionId(sectionId)) {
        window.setTimeout(() => scrollToLandingSection(sectionId, "auto"), 0);
      }
    };

    scrollFromHash();
    window.addEventListener("hashchange", scrollFromHash);

    return () => window.removeEventListener("hashchange", scrollFromHash);
  }, []);

  return (
    <div className="bg-black min-h-[4415px] overflow-x-hidden relative w-full" data-name="Desktop - 2">
      <div id="model" aria-hidden="true" className="absolute left-0 top-[1573px] size-px" />
      <div id="features" aria-hidden="true" className="absolute left-0 top-[2977px] size-px" />
      <section id="hero">
        <Hero />
      </section>
      
      <div className="-translate-y-1/2 absolute flex flex-col font-['Inter'] font-medium justify-center leading-[0] left-[662px] not-italic text-[18px] text-white top-[786px] tracking-[-0.09px] whitespace-nowrap">
        <p className="leading-[1.45]">Discover More...</p>
      </div>
      <div className="absolute left-[742px] size-[12px] top-[2700.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <Navbar />
      <div className="absolute h-0 left-[108px] top-[900px] w-[1240px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <div className="absolute h-0 left-[108px] top-[1439px] w-[1240px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <div className="absolute h-0 left-[100px] top-[2262px] w-[1240px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <div className="absolute h-0 left-[122px] top-[2838px] w-[1240px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <div className="absolute h-0 left-[100px] top-[3550px] w-[1240px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <div className="absolute h-0 left-[100px] top-[4044px] w-[1240px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <section id="process">
        <Group2 />
      </section>
      <section>
        <Group1 />
      </section>
      <section id="feature-cards">
        <Group />
      </section>
      <section>
        <Group3 />
      </section>
      <Group4 />
      <PublicSupportWidget
        open={supportOpen}
        onOpenChange={setSupportOpen}
        prefillMessage={supportPrefill}
      />
      <div className="absolute h-[127px] left-[43px] top-[4101px] w-[1353px]" data-name="Vector">
        {/* Footer content */}
        <div className="flex items-start justify-between h-full w-full gap-[64px]">
          {/* Left side - Quote */}
          <div className="flex flex-col gap-[12px] max-w-[400px]">
            <div className="font-['Inter'] font-bold text-[20px] text-white">
              OdontoX
            </div>
            <div className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] leading-[1.6] italic">
              {'"Empowering dental professionals with AI-assisted X-ray analysis for better patient care and diagnosis."'.split('').map((char, index) => (
                <span
                  key={index}
                  className="inline-block transition-all duration-300 ease-out hover:text-white hover:font-bold hover:scale-[1.15] cursor-default"
                >
                  {char === ' ' ? '\u00A0' : char}
                </span>
              ))}
            </div>
          </div>
          
          {/* Right side - Links */}
          <div className="flex gap-[80px]">
            {/* Product Links */}
            <div className="flex flex-col gap-[12px]">
              <div className="font-['Inter'] font-semibold text-[14px] text-white mb-[4px]">
                Product
              </div>
              <a href="#features" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Features
              </a>
              <a href="#analysis" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                AI Analysis
              </a>
              <a href="#pricing" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Pricing
              </a>
            </div>
            
            {/* Company Links */}
            <div className="flex flex-col gap-[12px]">
              <div className="font-['Inter'] font-semibold text-[14px] text-white mb-[4px]">
                Company
              </div>
              <Link to="/about" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                About Us
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSupportPrefill("I'd like help from the OdontoX team.");
                  setSupportOpen(true);
                }}
                className="text-left font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors"
              >
                Contact
              </button>
              <a href="#careers" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Careers
              </a>
            </div>
            
            {/* Legal Links */}
            <div className="flex flex-col gap-[12px]">
              <div className="font-['Inter'] font-semibold text-[14px] text-white mb-[4px]">
                Legal
              </div>
              <a href="#privacy" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Privacy Policy
              </a>
              <a href="#terms" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Terms of Service
              </a>
              <a href="#disclaimer" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Medical Disclaimer
              </a>
            </div>
            
            {/* Support Links */}
            <div className="flex flex-col gap-[12px]">
              <div className="font-['Inter'] font-semibold text-[14px] text-white mb-[4px]">
                Support
              </div>
              <button
                type="button"
                onClick={() => {
                  setSupportPrefill("");
                  setSupportOpen(true);
                }}
                className="text-left font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors"
              >
                Help Center
              </button>
              <a href="#faq" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                FAQ
              </a>
              <a href="#documentation" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Documentation
              </a>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute h-[154px] left-[8px] top-[4261px] w-[1426.273px]" data-name="Subtract">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1426.27 154">
          <path d={svgPaths.peae0e00} fill="var(--fill-0, #2A2A2A)" id="Subtract" />
        </svg>
      </div>
    </div>
  );
}
