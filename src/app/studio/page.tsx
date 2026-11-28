import type { Metadata } from "next";
import { Studio } from "@/components/studio/Studio";

export const metadata: Metadata = { title: "Vivi2 Studio" };

export default function StudioPage() {
  return <Studio />;
}
