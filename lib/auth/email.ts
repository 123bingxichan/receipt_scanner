/** Sends the one kind of email the app needs, through Resend (https://resend.com), when it is set up. */

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export async function sendEmail({ to, subject, text }: Email): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM?.trim(), to: [to], subject, text }),
    signal: AbortSignal.timeout(10_000)
  });
  // Never log the address or the text, which holds the link.
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
}

/** Where a person's unused password links are kept. Delete them whenever the password changes, or an old link could undo that. */
export const passwordLinksOf = (userId: string) => ({ value: userId, identifier: { startsWith: "reset-password:" } });

/** The same link sets a first password and replaces a forgotten one; opening it proves the address is theirs. */
export function passwordLinkEmail(to: string, url: string, isNew: boolean): Email {
  return {
    to,
    subject: isNew ? "Finish creating your Receipt Scan account" : "Choose a new Receipt Scan password",
    text: [
      isNew ? "Open this link to choose a password and finish creating your account:" : "Open this link to choose a new password:",
      "",
      url,
      "",
      "It works once, for one hour. If you didn't ask for this, ignore this email: nothing changes unless the link is used."
    ].join("\n")
  };
}
