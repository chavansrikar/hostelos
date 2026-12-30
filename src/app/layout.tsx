import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Noto_Sans_Telugu, Noto_Sans_Devanagari, Poppins } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-telugu",
  display: "swap",
});

const notoHindi = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-hindi",
  display: "swap",
});

// Canonical origin: explicit env wins, then Vercel's production URL, then local dev.
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "HOSTELOS — Smart Hostel Operations Management System",
    template: "%s · HOSTELOS",
  },
  description:
    "HOSTELOS powers hostel operations for ACE Engineering College, Ankushapur, Ghatkesar — hostel exits, returns, approvals, student safety and audit trails with an accessibility-first warden mode in English, Telugu and Hindi.",
  applicationName: "HOSTELOS",
  icons: { icon: "/favicon.ico" },
  openGraph: {
    title: "HOSTELOS — Smart Hostel Operations Management System",
    description:
      "Verified hostel exits and returns for owners, wardens and students — accessible, multilingual and auditable.",
    type: "website",
    siteName: "HOSTELOS",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a47a9",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=window.localStorage.getItem("hostelos.theme.v1");document.documentElement.dataset.theme=t==="dark"?"dark":"light";}catch(e){document.documentElement.dataset.theme="light";}})();`,
          }}
        />
      </head>
      <body
        className={`${inter.variable} ${poppins.variable} ${jetbrainsMono.variable} ${notoTelugu.variable} ${notoHindi.variable} font-sans antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
