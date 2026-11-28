import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { GUIDELINES_EN, GUIDELINES_ES } from "@/components/legal/docs";

export const metadata: Metadata = { title: "Community guidelines" };

export default function Page() {
  return <LegalPage en={GUIDELINES_EN} es={GUIDELINES_ES} />;
}
