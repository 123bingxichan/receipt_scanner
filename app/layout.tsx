import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AppShellEffects } from "@/components/install/app-shell-effects";
import { Nav } from "@/components/nav";
import "./globals.css";
import "./account.css";

const display = localFont({
  src: "../node_modules/@fontsource-variable/red-hat-display/files/red-hat-display-latin-wght-normal.woff2",
  weight: "300 900",
  variable: "--font-display"
});
const text = localFont({
  src: "../node_modules/@fontsource-variable/red-hat-text/files/red-hat-text-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-text"
});

export const metadata: Metadata = {
  title: "Receipt Scan",
  description: "Scan grocery receipts, track what you spend, and cost out recipes.",
  applicationName: "Receipts",
  // The name and look on an iPhone's Home Screen.
  appleWebApp: { capable: true, title: "Receipts", statusBarStyle: "default" },
  // Next.js writes only the newer name of this one; older iPhones look for Apple's.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  // Prices and dates aren't phone numbers.
  formatDetection: { telephone: false, date: false, address: false, email: false },
  robots: { index: false, follow: false }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the page reach the screen's edges, so the CSS safe-area insets work in the installed app.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f5" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" }
  ]
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>
        <div className="shell">
          <AppShellEffects />
          <Nav />
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
