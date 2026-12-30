"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountLink } from "@/components/account/account-link";
import { BasketIcon, BookIcon, HomeIcon, ReceiptIcon, ScanIcon } from "@/components/icons";

const LINKS = [
  { href: "/", label: "Dashboard", Icon: HomeIcon },
  { href: "/pantry", label: "Pantry", Icon: BasketIcon },
  { href: "/scan", label: "Scan", Icon: ScanIcon, scan: true },
  { href: "/recipes", label: "Recipes", Icon: BookIcon },
  { href: "/receipts", label: "Receipts", Icon: ReceiptIcon }
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Nav() {
  const pathname = usePathname() ?? "/";
  // Signed-out pages have nothing to navigate to.
  if (/^\/(sign-in|sign-up|forgot-password|set-password)$/.test(pathname)) return null;
  return (
    <>
      <AccountLink current={pathname === "/account"} />
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <ReceiptIcon size={17} />
          </span>
          Receipt Scan
        </Link>
        <nav className="nav" aria-label="Main">
          {LINKS.filter((l) => !l.scan).map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={isActive(pathname, href) ? "page" : undefined}>
              <Icon />
              {label}
            </Link>
          ))}
          <Link href="/scan" className="nav-scan" aria-current={isActive(pathname, "/scan") ? "page" : undefined}>
            <ScanIcon />
            Scan a receipt
          </Link>
        </nav>
      </aside>
      <nav className="tabbar" aria-label="Main">
        {LINKS.map(({ href, label, Icon, scan }) => (
          <Link
            key={href}
            href={href}
            className={scan ? "tab-scan" : undefined}
            aria-current={isActive(pathname, href) ? "page" : undefined}
          >
            {scan ? (
              <span className="tab-scan-btn">
                <Icon size={22} />
              </span>
            ) : (
              <Icon size={22} />
            )}
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
