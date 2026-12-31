import type { Metadata } from "next";
import { AccountPage } from "@/components/account/account-page";
import { MIN_PASSWORD } from "@/lib/auth/config";
import { scansPerDay } from "@/lib/auth/limits";
import { requirePageUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Account · Receipt Scan" };

export default async function Account() {
  const { email, local } = await requirePageUser("/account");
  return <AccountPage email={email} local={local} minPassword={MIN_PASSWORD} scansPerDay={scansPerDay()} />;
}
