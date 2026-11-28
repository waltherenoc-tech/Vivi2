import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { PRIVACY_EN, PRIVACY_ES } from "@/components/legal/docs";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Page() {
  return <LegalPage en={PRIVACY_EN} es={PRIVACY_ES} />;
}
