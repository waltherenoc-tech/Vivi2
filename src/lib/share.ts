/** Native share sheet where available, otherwise copy to clipboard. */
export async function shareLink(path: string, title: string): Promise<"shared" | "copied" | "failed"> {
  const url = new URL(path, window.location.origin).toString();
  try {
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title, url });
      return "shared";
    }
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return "shared";
    return "failed";
  }
}
