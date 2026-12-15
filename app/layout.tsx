import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "API Distribution | Recruitment & Workforce",
  description: "ระบบสรรหาและบริหารกำลังคน บริษัท เอพีไอ ดิสทริบิวชั่น จำกัด",
  icons: {
    icon: "/api-distribution-mark.png",
    shortcut: "/api-distribution-mark.png",
    apple: "/api-distribution-mark.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th" data-theme="dark">
      <body className="min-h-screen bg-[#172235] print:bg-white">
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
