import { Link } from "react-router";
import imgLogo from "../../dentist/imports/HomeScreen/00a46689821f7494df2d25aa6b9afd3ca8cc7a2e.png";

type OdontoXBrandProps = {
  to?: string;
  className?: string;
  logoClassName?: string;
  textClassName?: string;
};

export function OdontoXBrand({
  to,
  className = "",
  logoClassName = "size-[52px]",
  textClassName = "text-[32px]",
}: OdontoXBrandProps) {
  const content = (
    <>
      <img alt="DontoX Logo" className={`${logoClassName} object-contain`} src={imgLogo} />
      <span className={`font-bold text-white tracking-[-0.68px] ${textClassName}`}>dontoX</span>
    </>
  );

  const baseClassName = `flex items-center gap-3 ${className}`;

  if (to) {
    return (
      <Link to={to} className={baseClassName}>
        {content}
      </Link>
    );
  }

  return <div className={baseClassName}>{content}</div>;
}
