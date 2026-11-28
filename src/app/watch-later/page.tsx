import type { Metadata } from "next";
import { ListView } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Watch Later" };

export default function Page() {
  return <ListView kind="later" />;
}
