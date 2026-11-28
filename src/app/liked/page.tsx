import type { Metadata } from "next";
import { ListView } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Liked Videos" };

export default function Page() {
  return <ListView kind="liked" />;
}
