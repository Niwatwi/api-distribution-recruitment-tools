"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BriefcaseBusiness,
  FileSpreadsheet,
  Gauge,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react";
import {
  ApiDistributionFooter,
  ApiDistributionLogo,
} from "@/components/api-brand";
import { ThemeToggle } from "@/components/theme-provider";
import { supabase } from "@/lib/supabase";

const navigation = [
  {
    href: "/recruitment",
    label: "Talent pipeline",
    mobileLabel: "ATS",
    icon: BriefcaseBusiness,
  },
  {
    href: "/dashboard",
    label: "Workforce overview",
    mobileLabel: "Overview",
    icon: LayoutDashboard,
  },
  {
    href: "/kpi",
    label: "Performance & KPI",
    mobileLabel: "KPI",
    icon: Gauge,
  },
  {
    href: "/upload",
    label: "Data import",
    mobileLabel: "Import",
    icon: FileSpreadsheet,
  },
  {
    href: "/admin",
    label: "User administration",
    mobileLabel: "Admin",
    icon: ShieldCheck,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [profileRole, setProfileRole] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadRole = async () => {
      setProfileRole(null);
      if (pathname === "/login" || pathname.startsWith("/apply/")) return;
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return;
      const { data: profile, error: profileError } = await supabase
        .from("user_profiles")
        .select("role,is_active")
        .eq("id", authData.user.id)
        .maybeSingle();
      let role = profile?.is_active === true ? profile.role : null;
      const missingProfileSchema =
        profileError?.code === "42P01" ||
        profileError?.code === "PGRST205" ||
        profileError?.code === "42703" ||
        profileError?.code === "PGRST204";

      if ((!profile && !profileError) || missingProfileSchema) {
        const { data: legacyRole, error: legacyRoleError } = await supabase
          .from("ats_user_roles")
          .select("role")
          .eq("user_id", authData.user.id)
          .maybeSingle();

        if (legacyRoleError) {
          console.error("Navigation role lookup failed", {
            code: legacyRoleError.code,
            message: legacyRoleError.message,
          });
        } else if (legacyRole?.role === "admin") {
          role = "admin";
        } else if (legacyRole?.role === "recruiter") {
          role = "hr";
        }
      } else if (profileError) {
        console.error("Navigation profile lookup failed", {
          code: profileError.code,
          message: profileError.message,
        });
      }

      if (!cancelled) setProfileRole(role);
    };
    void loadRole();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const visibleNavigation = navigation.filter((item) => {
    if (item.href === "/admin") return profileRole === "admin";
    if (item.href === "/recruitment" || item.href === "/upload")
      return profileRole === "admin" || profileRole === "hr";
    return profileRole !== null;
  });

  if (pathname === "/login") {
    return (
      <>
        <ThemeToggle className="fixed right-4 top-4 z-50" />
        {children}
      </>
    );
  }

  if (pathname.startsWith("/apply/")) return <>{children}</>;

  return (
    <div className="api-app-shell min-h-screen bg-[#172235] text-slate-200 md:flex md:h-screen md:overflow-hidden">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#334155] bg-[#1d2a3d] md:flex print:hidden">
        <div className="flex items-center border-b border-[#334155] px-6 py-5">
          <Link href="/dashboard" className="flex items-center gap-3">
            <ApiDistributionLogo />
          </Link>
        </div>

        <nav aria-label="Main navigation" className="space-y-1 p-4">
          {visibleNavigation.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  isActive
                    ? "border border-emerald-500/20 bg-emerald-500/10 font-semibold text-emerald-300"
                    : "text-slate-400 hover:bg-white/4 hover:text-white"
                }`}
              >
                <Icon size={17} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-[#334155] px-4 py-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Appearance</span>
            <ThemeToggle />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Recruitment & workforce operations
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col md:min-h-0">
        <header className="sticky top-0 z-40 border-b border-[#334155] bg-[#1d2a3d] md:hidden print:hidden">
          <div className="flex items-center justify-between px-4 py-2">
            <Link
              href="/dashboard"
              className="flex min-w-0 flex-1 items-center gap-2 py-1"
            >
              <ApiDistributionLogo compact />
            </Link>
            <ThemeToggle />
          </div>
          <nav
            aria-label="Main navigation"
            className="flex border-t border-[#334155] px-1"
          >
            {visibleNavigation.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-2.5 text-xs ${
                    isActive
                      ? "border-emerald-400 font-semibold text-emerald-300"
                      : "border-transparent text-slate-400"
                  }`}
                >
                  <Icon size={15} />
                  {item.mobileLabel}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto print:overflow-visible print:w-full print:h-auto">
          {children}
        </main>
        <ApiDistributionFooter />
      </div>
    </div>
  );
}
