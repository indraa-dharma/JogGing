"use client";

import { useRef, useState, useTransition } from "react";
import {
  Camera,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createMoment,
  deleteMoment,
  toggleMomentLike,
  uploadMomentPhoto,
  type MomentFeedItem,
} from "@/actions/moments";
import { EmptyState } from "@/components/shared/EmptyState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatNumberId, getInitials } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database.types";

type SessionRow = Database["public"]["Tables"]["plogging_sessions"]["Row"];

interface MomentsGallerySectionProps {
  currentUserId: string;
  currentUserShortName: string;
  currentUserAvatarUrl: string | null;
  initialMoments: MomentFeedItem[];
  recentSessions: SessionRow[];
}

const MAX_CLIENT_BYTES = 480 * 1024; // stay safely under 512 KB bucket limit

async function compressImageToLimit(file: File): Promise<File> {
  if (file.size <= MAX_CLIENT_BYTES && ["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return file;
  }

  const bitmap = await createImageBitmap(file);
  const maxDim = 1080;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  for (const quality of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= MAX_CLIENT_BYTES) {
      return new File([blob], `moment-${Date.now()}.jpg`, { type: "image/jpeg" });
    }
  }

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.4),
  );
  if (!fallbackBlob) return file;
  return new File([fallbackBlob], `moment-${Date.now()}.jpg`, { type: "image/jpeg" });
}

export function MomentsGallerySection({
  currentUserId,
  currentUserShortName,
  currentUserAvatarUrl,
  initialMoments,
  recentSessions,
}: MomentsGallerySectionProps) {
  const [moments, setMoments] = useState<MomentFeedItem[]>(initialMoments);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [caption, setCaption] = useState("");
  const [linkedSessionId, setLinkedSessionId] = useState<string>("NONE");
  const [isSubmitting, startSubmit] = useTransition();
  const [likingIds, setLikingIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.files?.[0];
    if (!raw) return;
    try {
      const compressed = await compressImageToLimit(raw);
      if (compressed.size > 512 * 1024) {
        toast.error("Ukuran foto masih melebihi 512 KB. Pilih foto lain.");
        return;
      }
      setSelectedFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch {
      toast.error("Gagal memproses foto. Gunakan format JPEG, PNG, atau WebP.");
    }
  };

  const resetModal = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setLocationLabel("");
    setCaption("");
    setLinkedSessionId("NONE");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCreateMoment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error("Pilih foto momen plogging terlebih dahulu.");
      return;
    }

    const chosenSession =
      linkedSessionId !== "NONE"
        ? recentSessions.find((s) => s.id === linkedSessionId)
        : undefined;

    startSubmit(async () => {
      const fd = new FormData();
      fd.append("file", selectedFile);
      const upRes = await uploadMomentPhoto(fd);
      if (upRes.error || !upRes.data) {
        toast.error(upRes.error ?? "Gagal mengunggah foto momen.");
        return;
      }

      const createRes = await createMoment({
        photoUrl: upRes.data.publicUrl,
        locationLabel,
        caption,
        sessionId: chosenSession?.id,
        dropOffId: chosenSession?.drop_off_id,
        eventId: chosenSession?.event_id ?? undefined,
        distanceKm: chosenSession ? Number(chosenSession.distance_km) : undefined,
        weightKg: chosenSession ? Number(chosenSession.estimated_weight_kg) : undefined,
      });

      if (createRes.error || !createRes.data) {
        toast.error(createRes.error ?? "Gagal membagikan momen.");
        return;
      }

      const newFeedItem: MomentFeedItem = {
        ...createRes.data,
        author_short_name: currentUserShortName,
        author_avatar_url: currentUserAvatarUrl,
        liked_by_me: false,
      };
      setMoments((prev) => [newFeedItem, ...prev]);
      toast.success("Momen plogging berhasil dibagikan ke Galeri DIY.");
      resetModal();
      setUploadOpen(false);
    });
  };

  const handleToggleLike = async (momentId: string) => {
    if (likingIds.has(momentId)) return;
    setLikingIds((prev) => new Set(prev).add(momentId));

    // Optimistic toggle
    setMoments((prev) =>
      prev.map((m) =>
        m.id === momentId
          ? {
              ...m,
              liked_by_me: !m.liked_by_me,
              likes_count: Math.max(0, m.likes_count + (m.liked_by_me ? -1 : 1)),
            }
          : m,
      ),
    );

    const res = await toggleMomentLike(momentId);
    setLikingIds((prev) => {
      const next = new Set(prev);
      next.delete(momentId);
      return next;
    });

    if (res.error) {
      // Rollback on failure
      setMoments((prev) =>
        prev.map((m) =>
          m.id === momentId
            ? {
                ...m,
                liked_by_me: !m.liked_by_me,
                likes_count: Math.max(0, m.likes_count + (m.liked_by_me ? -1 : 1)),
              }
            : m,
        ),
      );
      toast.error(res.error);
    }
  };

  const handleDeleteMoment = async (momentId: string) => {
    const res = await deleteMoment(momentId);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setMoments((prev) => prev.filter((m) => m.id !== momentId));
    toast.info("Momen dihapus dari galeri.");
  };

  return (
    <section aria-label="Galeri Momen Plogging DIY" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">Galeri Momen</h2>
        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-600 transition-colors hover:bg-emerald-50"
        >
          <ImagePlus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          <span>Bagikan</span>
        </button>
      </div>

      {moments.length === 0 ? (
        <EmptyState
          icon={Camera}
          title="Belum ada momen dibagikan"
          description="Abadikan hasil lari bersihmu di Yogyakarta untuk menginspirasi pelari lain."
          actionLabel="Bagikan Momen"
          onAction={() => setUploadOpen(true)}
          className="py-6"
        />
      ) : (
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1">
          {moments.map((item) => {
            const isOwner = item.user_id === currentUserId;
            return (
              <Card
                key={item.id}
                className="w-[220px] shrink-0 snap-start overflow-hidden border-slate-200/90"
              >
                <div className="relative aspect-[4/3] w-full bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.photo_url}
                    alt={`Momen plogging oleh ${item.author_short_name} di ${item.location_label}`}
                    width={220}
                    height={165}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  {(item.distance_km !== null || item.weight_kg !== null) && (
                    <div className="absolute bottom-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-900 tabular-nums backdrop-blur-[2px]">
                      {item.distance_km !== null ? `${formatNumberId(Number(item.distance_km), 1)} km` : ""}
                      {item.distance_km !== null && item.weight_kg !== null ? " • " : ""}
                      {item.weight_kg !== null ? `${formatNumberId(Number(item.weight_kg), 2)} kg` : ""}
                    </div>
                  )}
                </div>

                <CardContent className="space-y-2 p-3">
                  <div className="flex items-center gap-2">
                    <Avatar className="h-6 w-6">
                      {item.author_avatar_url && (
                        <AvatarImage src={item.author_avatar_url} alt={item.author_short_name} />
                      )}
                      <AvatarFallback className="text-[10px]">
                        {getInitials(item.author_short_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold leading-tight text-slate-900">
                        {item.author_short_name}
                      </p>
                      <p className="flex items-center gap-0.5 truncate text-[10px] text-slate-500">
                        <MapPin className="h-2.5 w-2.5 shrink-0 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                        <span className="truncate">{item.location_label}</span>
                      </p>
                    </div>
                  </div>

                  <p className="line-clamp-2 text-xs leading-snug text-slate-600">
                    {item.caption}
                  </p>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-1.5">
                    <button
                      type="button"
                      aria-pressed={item.liked_by_me}
                      aria-label={`Sukai momen ${item.author_short_name}`}
                      onClick={() => void handleToggleLike(item.id)}
                      className={cn(
                        "inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-semibold transition-colors",
                        item.liked_by_me
                          ? "text-red-600"
                          : "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
                      )}
                    >
                      <Heart
                        className={cn("h-3.5 w-3.5", item.liked_by_me && "fill-current")}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">{item.likes_count}</span>
                    </button>

                    {isOwner && (
                      <button
                        type="button"
                        aria-label="Hapus momen saya"
                        onClick={() => void handleDeleteMoment(item.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Upload Moment Dialog */}
      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open);
          if (!open) resetModal();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Bagikan Momen Plogging</DialogTitle>
            <DialogDescription>
              Unggah foto kegiatan plogging Anda di DIY. Aktivitas galeri bersifat sosial dan tidak menambah EcoPoints.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateMoment} className="space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="moment-photo" className="text-xs font-bold text-slate-800">
                Foto Momen (otomatis dikompres ≤ 512 KB)
              </label>
              <input
                ref={fileInputRef}
                id="moment-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleFileChange(e)}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-500 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-emerald-600"
              />
              {previewUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Pratinjau foto momen"
                    width={360}
                    height={270}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              )}
            </div>

            {recentSessions.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-800">
                  Tautkan Metrik Sesi Terakhir (Opsional)
                </label>
                <Select value={linkedSessionId} onValueChange={setLinkedSessionId}>
                  <SelectTrigger aria-label="Pilih sesi plogging terakhir">
                    <SelectValue placeholder="Tanpa tautan sesi" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Tanpa tautan sesi</SelectItem>
                    {recentSessions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.created_at.slice(0, 10)} • {formatNumberId(Number(s.distance_km), 1)} km •{" "}
                        {formatNumberId(Number(s.estimated_weight_kg), 2)} kg
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="moment-loc" className="text-xs font-bold text-slate-800">
                Lokasi / Titik atau Event DIY
              </label>
              <Input
                id="moment-loc"
                required
                minLength={2}
                maxLength={120}
                placeholder="Contoh: Smart Drop-Box Tugu Jogja"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="moment-caption" className="text-xs font-bold text-slate-800">
                Caption Singkat
              </label>
              <Textarea
                id="moment-caption"
                required
                minLength={2}
                maxLength={280}
                placeholder="Ceritakan singkat aksi bersih-bersihmu hari ini..."
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setUploadOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isSubmitting || !selectedFile}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{isSubmitting ? "Mengunggah..." : "Bagikan Momen"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
