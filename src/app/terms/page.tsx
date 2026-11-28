import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { TERMS_EN, TERMS_ES } from "@/components/legal/docs";

export const metadata: Metadata = { title: "Terms of Service" };

export default function Page() {
  return <LegalPage en={TERMS_EN} es={TERMS_ES} />;
}
