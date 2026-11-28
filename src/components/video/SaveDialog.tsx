"use client";


import { tr } from "@/lib/i18n";
import { useState } from "react";
import { Check, Clock, Plus } from "lucide-react";
import { useLibrary } from "@/lib/store/library";
import { cn } from "@/lib/format";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { useToast } from "../ui/Toast";

function Row({ checked, label, icon, onClick }: { checked: boolean; label: string; icon?: React.ReactNode; onClick: () => void }) {
  return (
    <button role="menuitemcheckbox" aria-checked={checked} onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm hover:bg-graphite">
      <span className={cn("grid h-5 w-5 place-items-center rounded-md border", checked ? "border-volt bg-volt text-volt-ink" : "border-fog")}>
        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
      <span className="flex-1 truncate">{label}</span>
      {icon}
    </button>
  );
}

export function SaveDialog({ videoId, open, onClose }: { videoId: string; open: boolean; onClose: () => void }) {
  const lib = useLibrary();
  const toast = useToast();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <Dialog open={open} onClose={onClose} title={tr("Save video to")}>
      <div className="thin-scrollbar max-h-64 overflow-y-auto">
        <Row
          checked={lib.watchLater.includes(videoId)}
          label={tr("Watch Later")}
          icon={<Clock className="h-4 w-4 text-mist" />}
          onClick={() => {
            const on = lib.watchLater.includes(videoId);
            lib.toggleWatchLater(videoId);
            toast(on ? tr("Removed from Watch Later") : tr("Saved to Watch Later"));
          }}
        />
        {lib.playlists.map((p) => (
          <Row
            key={p.id}
            checked={p.videoIds.includes(videoId)}
            label={p.name}
            onClick={() => {
              const on = p.videoIds.includes(videoId);
              lib.togglePlaylistItem(p.id, videoId);
              toast(on ? tr("Removed from {name}", { name: p.name }) : tr("Saved to {name}", { name: p.name }));
            }}
          />
        ))}
      </div>
      <form
        className="mt-4 border-t border-steel pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return setError(tr("Give the playlist a name."));
          if (lib.playlists.some((p) => p.name.toLowerCase() === n.toLowerCase())) return setError(tr("You already have a playlist with that name."));
          lib.createPlaylist(n, videoId);
          setName("");
          setError("");
          toast(tr("Saved to {name}", { name: n }));
        }}
      >
        <label htmlFor="new-playlist" className="text-xs font-medium text-fog">{tr("New playlist")}</label>
        <div className="mt-1.5 flex gap-2">
          <input id="new-playlist" value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder={tr("Playlist name")} className="h-10 flex-1 rounded-lg border border-steel bg-ink px-3 text-sm placeholder:text-mist focus:border-volt/70 focus:outline-none" />
          <Button type="submit" variant="primary"><Plus className="h-4 w-4" />{tr("Create")}</Button>
        </div>
        {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
        <p className="mt-3 text-xs text-mist">{tr("Saved on this device until accounts are connected.")}</p>
      </form>
    </Dialog>
  );
}
