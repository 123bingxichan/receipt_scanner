"use client";

import { useEffect, useState } from "react";

type Place = "installed" | "iphone" | "other";

/** How to add the app to an iPhone's Home Screen, or a note that it already is. */
export function InstallHelp() {
  const [place, setPlace] = useState<Place>("other");
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setPlace(standalone ? "installed" : /iPhone|iPod/.test(navigator.userAgent) ? "iphone" : "other");
  }, []);

  if (place === "installed") return <p className="auth-note">You&rsquo;re using the installed app.</p>;
  return (
    <>
      <ol className="install-steps">
        {place === "other" ? <li>On your iPhone, open this page&rsquo;s address in Safari and sign in.</li> : null}
        <li>
          Tap the <strong>Share</strong> button <ShareGlyph /> (on newer iPhones it&rsquo;s inside the <strong>&middot;&middot;&middot;</strong> menu).
        </li>
        <li>
          Scroll down and tap <strong>Add to Home Screen</strong>. If it asks, keep <strong>Open as Web App</strong> on.
        </li>
        <li>
          Tap <strong>Add</strong>, then open <strong>Receipts</strong> from your Home Screen and sign in once more.
        </li>
      </ol>
    </>
  );
}

const ShareGlyph = () => (
  <svg className="share-glyph" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="a square with an arrow pointing up">
    <path d="M12 15V3M8 6.5 12 3l4 3.5M8 10H6v11h12V10h-2" />
  </svg>
);
