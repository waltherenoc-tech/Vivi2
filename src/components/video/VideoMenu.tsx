"use client";


import { tr } from "@/lib/i18n";
import { useState } from "react";
import { Ban, Clock, Flag, ListPlus, MoreVertical, Share2, UserRound } from "lucide-react";
import { isReal } from "@/lib/data/registry";
import { ReportDialog } from "../moderation/ReportDialog";
import type { Video } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { useLibrary } from "@/lib/store/library";
import { shareLink } from "@/lib/share";
import { MenuItem, Popover } from "../ui/Popover";
import { useToast } from "../ui/Toast";
import { SaveDialog } from "./SaveDialog";

export function VideoMenu({ video }: { video: Video }) {
  const lib = useLibrary();
  const toast = useToast();
  const [saveOpen, setSaveOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const creator = catalog.getCreator(video.creatorId);
  const inLater = lib.watchLater.includes(video.id);
  return (
    <>
      <Popover
        label={tr("Video options")}
        className="w-60"
        trigger={({ open, toggle }) => (
          <button onClick={(e) => { e.preventDefault(); toggle(); }} aria-label={tr("More options")} aria-expanded={open} className="-mr-2 grid h-8 w-8 place-items-center rounded-full text-fog opacity-100 hover:bg-graphite hover:text-paper lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 lg:aria-expanded:opacity-100">
            <MoreVertical className="h-[18px] w-[18px]" />
          </button>
        )}
      >
        {(close) => (
          <>
            <MenuItem icon={Clock} onClick={() => { lib.toggleWatchLater(video.id); toast(inLater ? tr("Removed from Watch Later") : tr("Saved to Watch Later")); close(); }}>
              {inLater ? tr("Remove from Watch Later") : tr("Save to Watch Later")}
            </MenuItem>
            <MenuItem icon={ListPlus} onClick={() => { close(); setSaveOpen(true); }}>{tr("Save to playlist")}</MenuItem>
            <MenuItem icon={Share2} onClick={async () => { close(); const r = await shareLink(`/watch/${video.id}`, video.title); if (r === "copied") toast(tr("Link copied")); else if (r === "failed") toast(tr("Couldn't copy the link"), { tone: "error" }); }}>{tr("Share")}</MenuItem>
            {creator && <MenuItem icon={UserRound} href={`/channel/${creator.handle}`} onClick={close}>{tr("Go to channel")}</MenuItem>}
            <div className="my-1 h-px bg-steel" />
            <MenuItem icon={Ban} onClick={() => { lib.hideVideo(video.id); close(); toast(tr("Video hidden. We'll show fewer like this."), { tone: "info", action: { label: tr("Undo"), onClick: () => lib.unhideVideo(video.id) } }); }}>{tr("Not interested")}</MenuItem>
            {isReal(video.id) && <MenuItem icon={Flag} onClick={() => { close(); setReportOpen(true); }}>{tr("Report")}</MenuItem>}
          </>
        )}
      </Popover>
      {reportOpen && <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} target={{ videoId: video.id }} />}
      {saveOpen && <SaveDialog videoId={video.id} open={saveOpen} onClose={() => setSaveOpen(false)} />}
    </>
  );
}
