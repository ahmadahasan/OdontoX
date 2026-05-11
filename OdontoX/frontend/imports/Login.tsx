import svgPaths from "./svg-zjo5a9k9yc";
import imgBe4Dd94603F94635Af36F0557Da9B75512 from "figma:asset/00a46689821f7494df2d25aa6b9afd3ca8cc7a2e.png";

function MenuItems() {
  return (
    <div className="absolute contents font-['Inter:Regular',sans-serif] font-normal inset-[5.27%_9.03%_92.38%_51.53%] leading-[0] not-italic text-[20px] text-[rgba(255,255,255,0.55)] text-center whitespace-nowrap" data-name="Menu Items">
      <div className="absolute flex flex-col inset-[5.27%_30.42%_92.38%_63.89%] justify-center">
        <p className="leading-[normal]">Features</p>
      </div>
      <div className="absolute flex flex-col inset-[5.27%_18.89%_92.38%_73.4%] justify-center">
        <p className="leading-[normal]">Get Started</p>
      </div>
      <div className="absolute flex flex-col inset-[5.27%_9.03%_92.38%_84.86%] justify-center">
        <p className="leading-[normal]">About Us</p>
      </div>
      <div className="absolute flex flex-col inset-[5.27%_39.93%_92.38%_51.53%] justify-center">
        <p className="leading-[normal]">Our AI Model</p>
      </div>
    </div>
  );
}

function LogoContainer() {
  return (
    <div className="absolute contents left-[140px] top-[50px]" data-name="Logo Container">
      <div className="absolute h-[42px] left-[140px] top-[50px] w-[43px]" data-name="be4dd946-03f9-4635-af36-f0557da9b755 (1) 2">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <img alt="" className="absolute h-[113.52%] left-[-5.07%] max-w-none top-[-4.62%] w-[110.13%]" src={imgBe4Dd94603F94635Af36F0557Da9B75512} />
        </div>
      </div>
      <p className="-translate-x-1/2 absolute font-['Inter:Bold',sans-serif] font-bold h-[41.794px] leading-[normal] left-[244.25px] not-italic text-[32px] text-center text-white top-[50px] w-[122.5px]">dontoX</p>
    </div>
  );
}

function Icon() {
  return (
    <div className="absolute inset-[45.59%_41.15%_52.68%_57.43%]" data-name="icon">
      <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 20.491 17.6967">
        <g id="icon">
          <path d={svgPaths.pedfcc00} fill="var(--fill-0, white)" id="Vector" />
          <path d={svgPaths.p20535c0} fill="var(--fill-0, white)" id="Vector_2" />
          <path d={svgPaths.pf3a7a00} fill="var(--fill-0, white)" id="Vector_3" />
        </g>
      </svg>
    </div>
  );
}

function PrimaryButton() {
  return (
    <button className="absolute bg-[rgba(217,217,217,0.32)] content-stretch cursor-pointer flex h-[33px] items-center justify-center left-[567px] px-[16px] py-[12px] rounded-[32px] top-[540px] w-[135px]" data-name="Primary button">
      <div aria-hidden="true" className="absolute border-[0.5px] border-solid border-white inset-0 pointer-events-none rounded-[32px]" />
      <div className="flex flex-col font-['Inter:Medium',sans-serif] font-medium justify-center leading-[0] not-italic relative shrink-0 text-[18px] text-center text-white tracking-[-0.09px] whitespace-nowrap">
        <p className="leading-[1.45]">Login</p>
      </div>
    </button>
  );
}

function Group() {
  return (
    <div className="absolute contents left-[693px] top-[632px]">
      <div className="absolute bg-black h-[18px] left-[693px] top-[632px] w-[24px]" />
      <div className="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col font-['Inter:Regular',sans-serif] font-normal justify-center leading-[0] left-[705.5px] not-italic text-[12px] text-[rgba(255,255,255,0.55)] text-center top-[640.5px] whitespace-nowrap">
        <p className="leading-[normal]">OR</p>
      </div>
    </div>
  );
}

function Svg() {
  return (
    <div className="relative shrink-0 size-[18px]" data-name="svg">
      <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 18 18">
        <g clipPath="url(#clip0_61_67)" id="svg">
          <path d={svgPaths.p27bca680} fill="var(--fill-0, black)" id="Vector" />
          <path d={svgPaths.pdc9d780} fill="var(--fill-0, black)" id="Vector_2" />
          <path d={svgPaths.pbf60f00} fill="var(--fill-0, black)" id="Vector_3" />
          <path d={svgPaths.p12969b00} fill="var(--fill-0, black)" id="Vector_4" />
        </g>
        <defs>
          <clipPath id="clip0_61_67">
            <rect fill="white" height="18" width="18" />
          </clipPath>
        </defs>
      </svg>
    </div>
  );
}

function Span() {
  return (
    <div className="flex-[1_0_0] h-[24px] min-h-px min-w-px relative" data-name="span">
      <div className="bg-clip-padding border-0 border-[transparent] border-solid relative size-full">
        <p className="-translate-x-1/2 absolute font-['Inter:Medium',sans-serif] font-medium leading-[24px] left-[77.5px] not-italic text-[#1e1e1e] text-[16px] text-center top-[-0.6px] whitespace-nowrap">Login with Google</p>
      </div>
    </div>
  );
}

function Div() {
  return (
    <div className="h-[24px] relative shrink-0 w-[183.275px]" data-name="div">
      <div className="bg-clip-padding border-0 border-[transparent] border-solid content-stretch flex gap-[12px] items-center relative size-full">
        <Svg />
        <Span />
      </div>
    </div>
  );
}

function Button() {
  return (
    <div className="absolute bg-[#d9d9d9] content-stretch flex h-[44px] items-center justify-center left-[536px] rounded-[32px] top-[670px] w-[346px]" data-name="button">
      <Div />
    </div>
  );
}

export default function Login() {
  return (
    <div className="bg-black relative size-full" data-name="login">
      <MenuItems />
      <LogoContainer />
      <div className="absolute h-0 left-[108px] top-[93px] w-[1240px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1240 1">
            <line id="Line 39" stroke="var(--stroke-0, white)" x2="1240" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <p className="-translate-x-1/2 absolute font-['Inter:Extra_Bold',sans-serif] font-extrabold h-[47.198px] leading-[normal] left-[584.34px] not-italic text-[48px] text-center text-white top-[281px] w-[472.68px]">LOGIN</p>
      <div className="absolute inset-[39.4%_41.3%_59.16%_57.43%]" data-name="icon">
        <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 18.3155 14.7933">
          <path d={svgPaths.peb4ca00} fill="var(--fill-0, white)" id="icon" />
        </svg>
      </div>
      <div className="absolute h-0 left-[560px] top-[422.44px] w-[291.652px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 291.652 1">
            <line id="Line 1" stroke="var(--stroke-0, white)" x2="291.652" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <p className="-translate-x-1/2 absolute font-['Inter:Bold',sans-serif] font-bold h-[20px] leading-[normal] left-[599px] not-italic text-[16px] text-center text-white top-[395.97px] w-[64px]">Email</p>
      <Icon />
      <div className="absolute h-0 left-[560px] top-[490.78px] w-[291.652px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 291.652 1">
            <line id="Line 1" stroke="var(--stroke-0, white)" x2="291.652" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <div className="absolute h-0 left-[575px] top-[640.49px] w-[270.002px]">
        <div className="absolute inset-[-1px_0_0_0]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 270.002 1">
            <line id="Line 43" stroke="var(--stroke-0, #D9D9D9)" strokeOpacity="0.33" x2="270.002" y1="0.5" y2="0.5" />
          </svg>
        </div>
      </div>
      <p className="-translate-x-1/2 absolute font-['Inter:Bold',sans-serif] font-bold h-[21px] leading-[normal] left-[611px] not-italic text-[16px] text-center text-white top-[466.97px] w-[88px]">Password</p>
      <PrimaryButton />
      <div className="absolute flex h-[410px] items-center justify-center left-[519px] top-[328px] w-[2px]" style={{ "--transform-inner-width": "1200", "--transform-inner-height": "22" } as React.CSSProperties}>
        <div className="flex-none rotate-[-89.72deg]">
          <div className="h-0 relative w-[410.005px]">
            <div className="absolute inset-[-1px_0_0_0]">
              <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 410.005 1">
                <line id="Line 38" stroke="var(--stroke-0, white)" x2="410.005" y1="0.5" y2="0.5" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col font-['Inter:Regular',sans-serif] font-normal justify-center leading-[0] left-[770px] not-italic text-[12px] text-[rgba(255,255,255,0.55)] text-center top-[565.5px] whitespace-nowrap">
        <p className="leading-[normal]">Forgot Password?</p>
      </div>
      <Group />
      <Button />
    </div>
  );
}