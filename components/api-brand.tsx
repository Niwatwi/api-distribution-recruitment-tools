import Image from "next/image";
import Link from "next/link";

const companyAddress =
  "เลขที่ 14 ซอย 21 ถนนสวัสดิการ 2 แขวงหนองแขม เขตหนองแขม กรุงเทพมหานคร 10160";

export function ApiDistributionLogo({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-3">
      <Image
        src="/api-distribution-mark.svg"
        alt=""
        aria-hidden="true"
        width={compact ? 34 : 48}
        height={compact ? 34 : 48}
        className="shrink-0 rounded-full"
      />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-white">
          API Distribution
        </span>
        {!compact && (
          <span className="mt-0.5 block text-xs text-slate-400">
            Ready To Market Solution
          </span>
        )}
      </span>
    </span>
  );
}

export function ApiDistributionFooter() {
  return (
    <footer className="border-t border-[#343434] bg-[#101010] px-5 py-5 text-slate-400 print:hidden sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Image
            src="/api-distribution-mark.svg"
            alt=""
            aria-hidden="true"
            width={34}
            height={34}
            className="shrink-0 rounded-full"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-200">
              บริษัท เอพีไอ ดิสทริบิวชั่น จำกัด
            </p>
            <a
              className="mt-1 block max-w-xl text-[11px] leading-5 text-slate-400 hover:text-white"
              href="https://www.google.com/maps/search/21+%E0%B8%96%E0%B8%99%E0%B8%99%E0%B8%AA%E0%B8%A7%E0%B8%B1%E0%B8%AA%E0%B8%94%E0%B8%B4%E0%B8%81%E0%B8%B2%E0%B8%A32+%E0%B9%81%E0%B8%82%E0%B8%A7%E0%B8%87%E0%B8%AB%E0%B8%99%E0%B8%AD%E0%B8%87%E0%B9%81%E0%B8%82%E0%B8%A1+%E0%B9%80%E0%B8%82%E0%B8%95%E0%B8%AB%E0%B8%99%E0%B8%AD%E0%B8%87%E0%B9%81%E0%B8%82%E0%B8%A1+%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3+10160?entry=gmail&source=g"
              rel="noreferrer"
              target="_blank"
            >
              {companyAddress}
            </a>
            <p className="mt-1 text-[11px] text-slate-500">
              เลขทะเบียนนิติบุคคล 0105569154727
            </p>
          </div>
        </div>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap gap-x-5 gap-y-2 text-xs"
        >
          <Link className="transition-colors hover:text-white" href="/recruitment">
            Talent pipeline
          </Link>
          <Link className="transition-colors hover:text-white" href="/dashboard">
            Workforce
          </Link>
          <Link className="transition-colors hover:text-white" href="/kpi">
            Performance
          </Link>
          <Link className="transition-colors hover:text-white" href="/upload">
            Data import
          </Link>
        </nav>
        <span className="text-[11px] text-slate-600">
          © {new Date().getFullYear()} API Distribution
        </span>
      </div>
    </footer>
  );
}