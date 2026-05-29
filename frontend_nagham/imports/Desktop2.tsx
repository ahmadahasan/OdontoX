import { type MouseEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import { OdontoXBrand } from "../app/components/OdontoXBrand";
import { PublicSupportWidget } from "../app/components/PublicSupportWidget";
import svgPaths from "./svg-st3kugr4zk";
import heroAiDemoVideo from "./landing-media/hero-ai-demo.mp4";
import aiXrayPreviewImage from "./landing-media/ai-xray-preview.jpeg";
import modelWorkflowVideo from "./landing-media/model-workflow.mp4";
import imgUntitledDesign121 from "./landing-media/dental-professionals-preview.png";
import untitledDesign6Video from "./landing-media/Untitled design (6).mp4";

const makeSvgDataUrl = (label: string, from: string, to: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="rgba(255,255,255,0.82)" font-family="Inter, Arial, sans-serif" font-size="46">${label}</text></svg>`
  )}`;

const imgCustomerCare = makeSvgDataUrl("Customer Care", "#7f8ea3", "#4a5568");

type LandingSectionId = "model" | "analysis" | "features";

const LANDING_SCROLL_OFFSETS: Record<LandingSectionId, number> = {
  model: 1573,
  analysis: 1573,
  features: 2977,
};

function isLandingSectionId(value: string): value is LandingSectionId {
  return value === "model" || value === "analysis" || value === "features";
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
    <div className="flex w-[862px] flex-col items-center gap-[32px] text-center" data-name="Text">
      <div className="flex w-[832px] flex-col justify-center font-['Inter'] font-bold text-white">
        <h1 className="text-[64px] font-bold leading-[1.1] tracking-[-1.28px]">
          AI-Assisted Dental X-ray
          <br />
          Analysis, Guided by
          <br />
          Dentists
        </h1>
      </div>
      <div className="flex w-[1176px] flex-col justify-center font-['Inter'] text-[24px] font-medium leading-[1.45] tracking-[-0.12px] text-[rgba(255,255,255,0.55)]">
        <p className="leading-[1.45] text-[20px]">
          {"Clear visual insights from panoramic dental X-rays, supported by AI.".split("").map((char, index) => (
            <span
              key={index}
              className="inline-block cursor-default transition-all duration-300 ease-out hover:scale-[1.15] hover:font-bold hover:text-white"
            >
              {char === " " ? "\u00A0" : char}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

function PrimaryButton() {
  return (
    <Link to="/login-form" className="flex h-[50px] w-[204px] items-center justify-center gap-2 rounded-[12px] bg-white px-[16px] py-[12px] transition-transform hover:scale-[1.02]" data-name="Primary button">
      <div className="flex h-[26px] w-[172px] items-center justify-center font-['Inter'] text-[18px] font-medium leading-[1.45] tracking-[-0.09px] text-[#1e1e1e]">
        <p className="text-[18px] leading-[1.45]">Use OdontoX AI tool</p>
      </div>
    </Link>
  );
}

function SecondaryButton() {
  return (
    <Link to="/dentist/login" className="box-border flex h-[50px] w-[181px] items-center justify-center gap-2 rounded-[12px] border-2 border-[rgba(255,255,255,0.15)] px-[16px] py-[12px]" data-name="Secondary button">
      <div className="flex h-[26px] w-[149px] items-center justify-center font-['Inter'] text-[18px] font-medium leading-[1.45] tracking-[-0.09px] text-white">
        <p className="text-[18px] leading-[1.45]">For Dental Clinics</p>
      </div>
    </Link>
  );
}

function Buttons() {
  return (
    <div className="flex h-[50px] w-[401px] flex-row flex-wrap items-center content-start gap-[16px]" data-name="Buttons">
      <PrimaryButton />
      <SecondaryButton />
    </div>
  );
}

function Hero() {
  return (
    <section
      className="absolute left-0 top-[118px] h-[619px] w-full overflow-hidden bg-black"
      data-name="Hero 1"
      >
      <video
        className="absolute inset-0 h-full w-full object-cover object-[50%_24%] scale-[1.04]"
        src={heroAiDemoVideo}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        onLoadedData={(event) => {
          event.currentTarget.currentTime = 0.05;
        }}
        aria-label="OdontoX AI tool preview"
      />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.16)_0%,rgba(0,0,0,0.42)_44%,rgba(0,0,0,0.9)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-[180px] bg-gradient-to-b from-transparent to-black" />
      <div className="absolute left-1/2 top-0 z-10 h-[619px] w-[1280px] -translate-x-1/2">
        <div className="flex h-full w-full flex-col items-center justify-center gap-[48px] px-[64px] pt-[120px] pb-[124px]">
          <Text />
          <Buttons />
        </div>
      </div>
      <div className="absolute bottom-[28px] left-1/2 z-10 -translate-x-1/2 font-['Inter'] text-[18px] font-medium leading-[1.45] tracking-[-0.09px] text-white">
        Discover More...
      </div>
    </section>
  );
}

function HeroLegacyVideo() {
  return (
    <div className="absolute inset-x-0 bottom-0 h-[clamp(460px,52vw,760px)] overflow-hidden bg-black">
        <video
          className="h-full w-full object-cover object-[50%_22%] scale-[1.18] opacity-100"
          src={heroAiDemoVideo}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onLoadedData={(event) => {
            event.currentTarget.currentTime = 0.05;
          }}
          aria-label="OdontoX AI tool preview"
        />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0)_0%,rgba(0,0,0,0.08)_58%,rgba(0,0,0,0.92)_100%)]" />
        <div className="absolute inset-x-[88px] top-0 h-px bg-white/45" />
        <div className="absolute inset-x-0 bottom-0 h-[88px] bg-gradient-to-b from-transparent to-black" />
    </div>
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
    <div className="flex gap-[48px] items-center font-['Inter'] text-[18px] font-semibold text-[rgba(255,255,255,0.66)] whitespace-nowrap" data-name="Menu Items">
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
  return (
    <div className="absolute contents left-[71px] top-[2349px]">
      <div className="-translate-y-1/2 absolute flex flex-col font-['Inter'] font-normal justify-center leading-[0] left-[783px] not-italic text-[24px] text-white top-[2596px] tracking-[-0.48px] w-[622px] whitespace-pre-wrap">
        <p className="leading-[1.1] mb-0">Upload a panoramic dental X-ray image.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1] mb-0">AI processes the image and identifies areas of interest.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1] mb-0">Results are generated with visual highlights and explanations.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1] mb-0">Findings can be reviewed, downloaded, or shared.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1]">Feedback and confirmations help improve system accuracy.</p>
      </div>
      <div className="-translate-x-1/2 absolute border border-solid border-white h-[340px] left-[calc(50%-347px)] rounded-[52px] top-[2382px] w-[604px] overflow-hidden" data-name="Process step background">
        <video
          className="h-full w-full object-cover rounded-[52px]"
          src={untitledDesign6Video}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="Untitled design (6) preview"
        />
      </div>
      <div className="absolute flex h-[367.039px] items-center justify-center left-[749.34px] top-[2385.98px] w-0" style={{ "--transform-inner-width": "1185", "--transform-inner-height": "22" } as React.CSSProperties}>
        <div className="-rotate-90 flex-none">
          <div className="h-0 relative w-[367.039px]">
            <div className="absolute inset-[-1px_0_0_0]">
              <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 367.039 1">
                <line id="Line 9" stroke="var(--stroke-0, white)" strokeOpacity="0.38" x2="367.039" y1="0.5" y2="0.5" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute left-[742px] size-[12px] top-[2460.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[742px] size-[12px] top-[2511.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[742px] size-[12px] top-[2564.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[742px] size-[12px] top-[2646.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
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
  return (
    <div className="absolute contents left-[134px] top-[2700px]">
      <div className="-translate-y-1/2 absolute flex flex-col font-['Inter'] font-normal justify-center leading-[0] left-[166px] not-italic text-[24px] text-white top-[3251px] tracking-[-0.48px] w-[860px] whitespace-pre-wrap">
        <p className="leading-[1.1] mb-0">Review AI-assisted X-ray analysis with clearly highlighted regions and confidence indicators.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1] mb-0">Access organized patient cases including current and historical X-ray images.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1] mb-0">Compare previous and recent X-rays side by side to monitor treatment progress.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1] mb-0">Add professional notes and feedback to support diagnosis and communication.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1] mb-0">Generate structured diagnostic reports for documentation and patient reference.</p>
        <p className="leading-[1.1] mb-0">&nbsp;</p>
        <p className="leading-[1.1]">Communicate securely with patients through the built-in messaging system.</p>
      </div>
      <p className="absolute font-['Inter'] font-bold leading-[1.1] left-[134px] not-italic text-[36px] text-white top-[2977px] tracking-[-0.72px] whitespace-nowrap">Designed for Dental Professionals</p>
      <div className="absolute flex h-[694.118px] items-center justify-center left-[776px] top-[2700px] w-[689.579px]" style={{ "--transform-inner-width": "1185", "--transform-inner-height": "22" } as React.CSSProperties}>
        <div className="flex-none rotate-[-24.71deg]">
          <div className="h-[526.188px] relative w-[516.931px]" data-name="Untitled design (12) 1">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <img alt="" className="absolute h-full left-[-38.74%] max-w-none top-0 w-[180.96%]" src={imgUntitledDesign121} />
            </div>
          </div>
        </div>
      </div>
      <div className="absolute flex h-[462px] items-center justify-center left-[140px] top-[3010px] w-0" style={{ "--transform-inner-width": "1185", "--transform-inner-height": "22" } as React.CSSProperties}>
        <div className="-rotate-90 flex-none">
          <div className="h-0 relative w-[462px]">
            <div className="absolute inset-[-1px_0_0_0]">
              <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 462 1">
                <line id="Line 7" stroke="var(--stroke-0, white)" strokeOpacity="0.38" x2="462" y1="0.5" y2="0.5" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute left-[134px] size-[12px] top-[3062.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[134px] size-[12px] top-[3139.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[134px] size-[12px] top-[3195.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[134px] size-[12px] top-[3273.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[134px] size-[12px] top-[3351.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
      </div>
      <div className="absolute left-[134px] size-[12px] top-[3428.03px]">
        <svg className="absolute block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 12 12">
          <circle cx="6" cy="6" fill="var(--fill-0, #D9D9D9)" id="Ellipse 11" r="6" />
        </svg>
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
      <div id="analysis" aria-hidden="true" className="absolute left-0 top-[1573px] size-px" />
      <div id="features" aria-hidden="true" className="absolute left-0 top-[2977px] size-px" />
      <section id="hero">
        <Hero />
      </section>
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
      <div className="absolute h-0 left-[100px] top-[2838px] w-[1240px]">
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
              <a href="#features" onClick={(event) => handleLandingNavClick(event, "features")} className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                Features
              </a>
              <a href="#analysis" onClick={(event) => handleLandingNavClick(event, "analysis")} className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                AI Analysis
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
              <Link to="/faq" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.65)] hover:text-white transition-colors">
                FAQ
              </Link>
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
