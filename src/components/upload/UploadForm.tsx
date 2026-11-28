"use client";


import { currentLang, tr } from "@/lib/i18n";
import { useMembershipOn } from "@/lib/useMembershipOn";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CloudUpload, Film, ImagePlus, Info, Loader2, X } from "lucide-react";
import { CATEGORIES, type Category, type Visibility } from "@/lib/types";
import { useSession } from "@/lib/store/session";
import { authedFetch } from "@/lib/services/remote";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/format";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";

const MAX_VIDEO_BYTES = 4 * 1024 ** 3; // 4 GB
const MAX_THUMB_BYTES = 2 * 1024 ** 2; // 2 MB
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "video/x-msvideo"];
const THUMB_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Provider = "loading" | "none" | "mux" | "cloudflare";
type Status =
  | { stage: "idle" }
  | { stage: "uploading"; pct: number }
  | { stage: "processing" }
  | { stage: "ready"; playbackId: string; videoId: string }
  | { stage: "demo"; intent: "publish" | "draft" }
  | { stage: "error"; message: string };

interface Errors { file?: string; title?: string; description?: string; thumb?: string; tags?: string }

const field = "w-full rounded-xl border border-steel bg-charcoal px-3.5 text-[15px] placeholder:text-mist focus:border-volt/70 focus:outline-none";

export function UploadForm() {
  const { user, ready } = useSession();
  const toast = useToast();
  const [provider, setProvider] = useState<Provider>("loading");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [thumb, setThumb] = useState<File | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("Entertainment");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [madeForKids, setMadeForKids] = useState<boolean | null>(null);
  const [isShort, setIsShort] = useState(false);
  const [membersOnly, setMembersOnly] = useState(false);
  const [captions, setCaptions] = useState<"" | "en" | "es">(() => (currentLang() === "es" ? "es" : "en"));
  const canMembersOnly = useMembershipOn();
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ stage: "idle" });
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    fetch("/api/uploads").then((r) => r.json()).then((d) => setProvider(d.provider ?? "none")).catch(() => setProvider("none"));
  }, []);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (thumbUrl) URL.revokeObjectURL(thumbUrl); }, [thumbUrl]);
  useEffect(() => () => xhr.current?.abort(), []);

  function pickFile(f: File | undefined) {
    if (!f) return;
    if (!VIDEO_TYPES.includes(f.type)) return setErrors((e) => ({ ...e, file: "Choose an MP4, MOV, WebM, MKV or AVI file." }));
    if (f.size > MAX_VIDEO_BYTES) return setErrors((e) => ({ ...e, file: "Videos can be up to 4 GB." }));
    setErrors((e) => ({ ...e, file: undefined }));
    setFile(f);
    setPreview(URL.createObjectURL(f));
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 100));
  }

  function pickThumb(f: File | undefined) {
    if (!f) return;
    if (!THUMB_TYPES.includes(f.type)) return setErrors((e) => ({ ...e, thumb: "Use a JPG, PNG or WebP image." }));
    if (f.size > MAX_THUMB_BYTES) return setErrors((e) => ({ ...e, thumb: "Thumbnails can be up to 2 MB." }));
    setErrors((e) => ({ ...e, thumb: undefined }));
    setThumb(f);
    setThumbUrl(URL.createObjectURL(f));
  }

  function addTag(raw: string) {
    const t = raw.trim().replace(/^#/, "").toLowerCase().slice(0, 30);
    if (!t) return;
    if (tags.length >= 15) return setErrors((e) => ({ ...e, tags: "Up to 15 tags." }));
    if (!tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
    setErrors((e) => ({ ...e, tags: undefined }));
  }

  function validate(): boolean {
    const e: Errors = {};
    if (!file) e.file = "Choose a video to upload.";
    if (!title.trim()) e.title = "Add a title.";
    else if (title.length > 100) e.title = "Titles can be up to 100 characters.";
    if (description.length > 5000) e.description = "Descriptions can be up to 5,000 characters.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(intent: "publish" | "draft") {
    if (!validate()) return;
    if (madeForKids === null) return toast(tr("Choose whether this video is made for kids"), { tone: "error" });
    if (provider === "none" || provider === "loading") {
      setStatus({ stage: "demo", intent });
      return;
    }
    try {
      const res = await authedFetch("/api/uploads", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), description, category, tags, visibility, madeForKids, isShort, membersOnly: canMembersOnly && membersOnly, captions: captions || null, draft: intent === "draft" }),
      });
      if (res.status === 401) throw new Error(tr("Your session expired. Sign in again, then retry."));
      if (res.status === 429) throw new Error(tr("You've started a lot of uploads in the last hour. Try again later."));
      if (res.status === 403) throw new Error(tr("Your account can't upload right now. It was restricted for breaking the community guidelines."));
      if (res.status === 402) throw new Error(tr("Free accounts can upload 5 videos every 30 days. Get Vivi2 Premium for unlimited uploads."));
      if (!res.ok) throw new Error(tr("Couldn't start the upload. Try again in a moment."));
      const { videoId, uploadUrl } = (await res.json()) as { videoId: string; uploadUrl: string };

      // Custom thumbnail → Supabase Storage (images/<user id>/<video id>.<ext>)
      const sb = getSupabase();
      if (thumb && sb && user) {
        const ext = thumb.type === "image/png" ? "png" : thumb.type === "image/webp" ? "webp" : "jpg";
        const path = `${user.id}/${videoId}.${ext}`;
        const up = await sb.storage.from("images").upload(path, thumb, { upsert: true, contentType: thumb.type });
        if (!up.error) {
          const url = sb.storage.from("images").getPublicUrl(path).data.publicUrl;
          await sb.from("videos").update({ thumbnail_url: url }).eq("id", videoId);
        }
      }

      setStatus({ stage: "uploading", pct: 0 });
      await new Promise<void>((resolve, reject) => {
        const req = new XMLHttpRequest();
        xhr.current = req;
        req.upload.onprogress = (ev) => ev.lengthComputable && setStatus({ stage: "uploading", pct: Math.round((ev.loaded / ev.total) * 100) });
        req.onload = () => (req.status < 300 ? resolve() : reject(new Error(tr("The upload was rejected by the video host."))));
        req.onerror = () => reject(new Error(tr("The connection dropped during upload. Try again.")));
        req.onabort = () => reject(new Error(tr("Upload cancelled.")));
        req.open("PUT", uploadUrl);
        req.send(file);
      });
      setStatus({ stage: "processing" });
      // Poll until encoding finishes. The Mux webhook also marks it ready if this tab closes.
      for (let i = 0; i < 150; i++) {
        await new Promise((r) => setTimeout(r, 4000));
        const s = await authedFetch(`/api/uploads/${videoId}`).then((r) => r.json());
        if (s.stage === "ready") {
          setStatus({ stage: "ready", playbackId: s.playbackId, videoId });
          toast(intent === "publish" ? tr("Published") : tr("Draft saved"));
          return;
        }
        if (s.stage === "errored") throw new Error(s.message ?? "Processing failed.");
      }
      throw new Error(tr("Processing is taking longer than usual. Check its status in Vivi2 Studio."));
    } catch (err) {
      setStatus({ stage: "error", message: (err as Error).message });
    }
  }

  const busy = status.stage === "uploading" || status.stage === "processing";

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
      <header className="mb-6">
        <h1 className="font-display text-[30px] font-extrabold leading-none tracking-[-0.035em] sm:text-4xl">{tr("Upload a video")}</h1>
        <p className="mt-2 text-sm text-fog">{tr("Upload a video or a Short from your device. It's ready to watch in a few minutes.")}</p>
      </header>

      {provider === "none" && (
        <div role="note" className="mb-6 flex gap-3 rounded-2xl border border-volt/30 bg-volt/[0.06] p-4 text-sm">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-volt" />
          <div>
            <p className="font-semibold">{tr("Demo mode: video hosting isn't connected")}</p>
            <p className="mt-1 text-fog">{tr("You can try the whole form. Your file stays in this browser and nothing is uploaded. Add Mux credentials to the server environment to turn on real uploads.")}</p>
          </div>
        </div>
      )}
      {ready && !user && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-steel bg-charcoal p-4 text-sm">
          <p className="flex-1 text-fog">{tr("Sign in to publish videos to your channel.")}</p>
          <Link href="/sign-in?next=/upload" className="rounded-full bg-paper px-4 py-2 font-semibold text-ink">{tr("Sign in")}</Link>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); submit("publish"); }} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]" noValidate>
        <div className="space-y-6">
          {/* File */}
          {!file ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files[0]); }}
              className={cn("flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors", dragging ? "border-volt bg-volt/[0.05]" : errors.file ? "border-danger/60" : "border-steel")}
            >
              <span className="grid h-16 w-16 place-items-center rounded-full bg-graphite"><CloudUpload className="h-7 w-7 text-volt" /></span>
              <p className="mt-4 font-semibold">{tr("Drag a video file here")}</p>
              <p className="mt-1 text-sm text-fog">{tr("MP4, MOV, WebM, MKV or AVI, up to 4 GB")}</p>
              <Button type="button" variant="primary" className="mt-5" onClick={() => fileInput.current?.click()}>{tr("Choose file")}</Button>
              <input ref={fileInput} type="file" accept={VIDEO_TYPES.join(",")} className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} aria-label={tr("Video file")} />
              {errors.file && <p className="mt-3 text-sm text-danger">{tr(errors.file)}</p>}
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-steel bg-charcoal p-3">
              <Film className="h-5 w-5 shrink-0 text-volt" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-fog">{(file.size / 1024 ** 2).toFixed(1)} {tr("MB")}</p>
              </div>
              {!busy && <button type="button" aria-label={tr("Remove file")} onClick={() => { setFile(null); setPreview(null); setStatus({ stage: "idle" }); }} className="rounded-full p-1.5 text-fog hover:bg-graphite hover:text-paper"><X className="h-4 w-4" /></button>}
            </div>
          )}

          <div>
            <label htmlFor="title" className="mb-1.5 flex justify-between text-sm font-medium">{tr("Title")}{" "}<span className="text-xs font-normal text-mist">{title.length}/100</span></label>
            <input id="title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} aria-invalid={Boolean(errors.title)} placeholder={tr("What's your video about?")} className={cn(field, "h-11", errors.title && "border-danger/70")} />
            {errors.title && <p className="mt-1.5 text-xs text-danger">{tr(errors.title)}</p>}
          </div>

          <div>
            <label htmlFor="desc" className="mb-1.5 flex justify-between text-sm font-medium">{tr("Description")}{" "}<span className="text-xs font-normal text-mist">{description.length}/5000</span></label>
            <textarea id="desc" value={description} maxLength={5000} rows={6} onChange={(e) => setDescription(e.target.value)} placeholder={tr("Tell viewers what to expect. Timestamps like 1:30 become chapters.")} className={cn(field, "resize-y py-3", errors.description && "border-danger/70")} />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium">{tr("Thumbnail")}</p>
            <div className="flex flex-wrap items-center gap-4">
              <label className="relative grid aspect-video w-48 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-steel bg-charcoal hover:border-fog">
                {thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbUrl} alt={tr("Thumbnail preview")} className="h-full w-full object-cover" />
                ) : (
                  <span className="flex flex-col items-center gap-1 text-xs text-fog"><ImagePlus className="h-5 w-5" />{tr("Upload image")}</span>
                )}
                <input type="file" accept={THUMB_TYPES.join(",")} className="sr-only" onChange={(e) => pickThumb(e.target.files?.[0])} />
              </label>
              <p className="max-w-56 text-xs leading-relaxed text-mist">{tr("1280 × 720 recommended. JPG, PNG or WebP up to 2 MB. If you skip this, a frame from the video is used.")}</p>
            </div>
            {errors.thumb && <p className="mt-1.5 text-xs text-danger">{tr(errors.thumb)}</p>}
            {thumb && <button type="button" onClick={() => { setThumb(null); setThumbUrl(null); }} className="mt-2 text-xs font-semibold text-fog hover:text-paper">{tr("Remove thumbnail")}</button>}
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="category" className="mb-1.5 block text-sm font-medium">{tr("Category")}</label>
              <select id="category" value={category} onChange={(e) => setCategory(e.target.value as Category)} className={cn(field, "h-11")}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="tags" className="mb-1.5 flex justify-between text-sm font-medium">{tr("Tags")}{" "}<span className="text-xs font-normal text-mist">{tags.length}/15</span></label>
              <div className={cn(field, "flex min-h-11 flex-wrap items-center gap-1.5 py-1.5")}>
                {tags.map((t) => (
                  <span key={t} className="flex items-center gap-1 rounded-md bg-graphite py-0.5 pl-2 pr-1 text-xs">
                    {t}
                    <button type="button" aria-label={tr("Remove tag {t}", { t })} onClick={() => setTags(tags.filter((x) => x !== t))} className="rounded p-0.5 hover:bg-steel"><X className="h-3 w-3" /></button>
                  </span>
                ))}
                <input id="tags" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagInput); } if (e.key === "Backspace" && !tagInput) setTags(tags.slice(0, -1)); }} onBlur={() => addTag(tagInput)} placeholder={tags.length ? "" : tr("Type and press Enter")} className="min-w-24 flex-1 bg-transparent text-sm focus:outline-none" />
              </div>
              {errors.tags && <p className="mt-1.5 text-xs text-danger">{tr(errors.tags)}</p>}
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">{tr("Audience")}</legend>
            <p className="mb-3 text-xs text-mist">{tr("You're required to say whether your video is made for kids, whatever your location.")}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              {[{ v: true, l: "Yes, it's made for kids" }, { v: false, l: "No, it's not made for kids" }].map((o) => (
                <label key={String(o.v)} className={cn("flex flex-1 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", madeForKids === o.v ? "border-volt bg-volt/[0.05]" : "border-steel hover:border-fog")}>
                  <input type="radio" name="kids" checked={madeForKids === o.v} onChange={() => setMadeForKids(o.v)} className="accent-[var(--color-volt)]" />
                  {o.l}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-steel p-3 text-sm hover:border-fog">
            <input type="checkbox" checked={isShort} onChange={(e) => setIsShort(e.target.checked)} className="mt-0.5 accent-[var(--color-volt)]" />
            <span>
              <span className="block font-medium">{tr("Post as a Vivi2 Short")}</span>
              <span className="text-xs text-fog">{tr("Vertical video, under 60 seconds. It appears in the Shorts feed.")}</span>
            </span>
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl border border-steel p-3 text-sm">
            <span>
              <span className="block font-medium">{tr("Automatic captions")}</span>
              <span className="text-xs text-fog">{tr("Subtitles are created from the video's audio.")}</span>
            </span>
            <select value={captions} onChange={(e) => setCaptions(e.target.value as "" | "en" | "es")} className="h-9 rounded-lg border border-steel bg-charcoal px-2">
              <option value="es">Español</option>
              <option value="en">English</option>
              <option value="">{tr("Off")}</option>
            </select>
          </label>
          {canMembersOnly && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-steel p-3 text-sm hover:border-fog">
              <input type="checkbox" checked={membersOnly} onChange={(e) => setMembersOnly(e.target.checked)} className="mt-0.5 accent-[var(--color-volt)]" />
              <span>
                <span className="block font-medium">{tr("Members only")}</span>
                <span className="text-xs text-fog">{tr("Only your paying members can watch it. Everyone else sees a locked preview.")}</span>
              </span>
            </label>
          )}
        </div>

        {/* Side column */}
        <aside className="space-y-6">
          <div className="overflow-hidden rounded-2xl border border-steel bg-charcoal">
            <div className="aspect-video bg-black">
              {preview ? <video src={preview} controls playsInline className="h-full w-full" /> : <div className="grid h-full place-items-center text-sm text-mist">{tr("Video preview")}</div>}
            </div>
            <div className="p-4">
              <p className="line-clamp-2 font-semibold">{title || tr("Untitled video")}</p>
              <p className="mt-1 text-xs text-fog">{category}{tags.length ? `, ${tags.slice(0, 3).map((t) => `#${t}`).join(" ")}` : ""}</p>
            </div>
          </div>

          <fieldset className="rounded-2xl border border-steel bg-charcoal p-4">
            <legend className="px-1 text-sm font-medium">{tr("Visibility")}</legend>
            {([
              ["public", tr("Public"), tr("Anyone can find and watch")],
              ["unlisted", tr("Unlisted"), tr("Only people with the link")],
              ["private", tr("Private"), tr("Only you")],
            ] as [Visibility, string, string][]).map(([v, l, d]) => (
              <label key={v} className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-graphite">
                <input type="radio" name="visibility" checked={visibility === v} onChange={() => setVisibility(v)} className="mt-1 accent-[var(--color-volt)]" />
                <span><span className="block text-sm font-medium">{l}</span><span className="text-xs text-fog">{d}</span></span>
              </label>
            ))}
          </fieldset>

          <StatusPanel status={status} onRetry={() => setStatus({ stage: "idle" })} onCancel={() => xhr.current?.abort()} />

          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1 justify-center" disabled={busy || !user} onClick={() => submit("draft")}>{tr("Save draft")}</Button>
            <Button type="submit" variant="primary" className="flex-1 justify-center" disabled={busy || !user}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Publish")}
            </Button>
          </div>
        </aside>
      </form>
    </div>
  );
}

function StatusPanel({ status, onRetry, onCancel }: { status: Status; onRetry: () => void; onCancel: () => void }) {
  if (status.stage === "idle") return null;
  if (status.stage === "demo")
    return (
      <div role="status" className="rounded-2xl border border-steel bg-charcoal p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold"><Info className="h-4 w-4 text-volt" />{tr("Not uploaded: demo mode")}</p>
        <p className="mt-1.5 text-fog">{tr("Your form checks out and would be")}{" "}{status.intent === "publish" ? "published" : tr("saved as a draft")}{tr(". Uploads turn on once Supabase (with SUPABASE_SECRET_KEY) and Mux are configured on the server.")}</p>
      </div>
    );
  if (status.stage === "error")
    return (
      <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/[0.06] p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 text-danger" />{tr("Upload failed")}</p>
        <p className="mt-1.5 text-fog">{tr(status.message)}</p>
        {status.message.includes("Premium") ? (
          <Link href="/premium" className="mt-3 inline-flex h-9 items-center rounded-full bg-volt px-4 text-sm font-semibold text-volt-ink">{tr("Get Premium")}</Link>
        ) : (
          <button type="button" onClick={onRetry} className="mt-2 font-semibold text-paper hover:text-volt">{tr("Try again")}</button>
        )}
      </div>
    );
  if (status.stage === "ready")
    return (
      <div role="status" className="rounded-2xl border border-volt/40 bg-volt/[0.06] p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4 text-volt" />{tr("Ready to stream")}</p>
        <p className="mt-1.5 text-fog">{tr("Your video is live on Vivi2.")}</p>
        <div className="mt-3 flex gap-2">
          <Link href={`/watch/${status.videoId}`} className="inline-flex h-9 items-center rounded-full bg-volt px-4 text-sm font-semibold text-volt-ink">{tr("Watch it")}</Link>
          <Link href="/studio" className="inline-flex h-9 items-center rounded-full border border-steel px-4 text-sm font-semibold hover:bg-graphite">{tr("Open Studio")}</Link>
        </div>
      </div>
    );
  return (
    <div role="status" className="rounded-2xl border border-steel bg-charcoal p-4 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-semibold">{status.stage === "uploading" ? `Uploading ${status.pct}%` : tr("Processing")}</p>
        {status.stage === "uploading" && <button type="button" onClick={onCancel} className="text-xs font-semibold text-fog hover:text-paper">{tr("Cancel")}</button>}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-steel">
        <div className={cn("h-full rounded-full bg-volt transition-[width]", status.stage === "processing" && "skeleton w-full")} style={status.stage === "uploading" ? { width: `${status.pct}%` } : undefined} />
      </div>
      <p className="mt-2 text-xs text-fog">{status.stage === "uploading" ? tr("Keep this tab open until the upload finishes.") : tr("Encoding for every screen size. This usually takes a minute or two.")}</p>
    </div>
  );
}
