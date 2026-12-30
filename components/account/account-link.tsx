import Link from "next/link";

/** The way to the Account page: at the end of the sidebar on computers, a slim bar above the page on phones. */
export function AccountLink({ current }: { current: boolean }) {
  return (
    <Link href="/account" className="account-link" aria-current={current ? "page" : undefined} aria-label="Account">
      <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20.5c.8-3.7 3.8-5.5 7.5-5.5s6.7 1.8 7.5 5.5" />
      </svg>
      <span>Account</span>
    </Link>
  );
}
