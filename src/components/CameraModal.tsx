import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';
import { compressImageToDataUrl } from '../lib/api';

interface CameraModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
}

export function CameraModal({ open, title, onClose, onCapture }: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [error, setError] = useState<string>('');
  const [ready, setReady] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setReady(false);
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    let cancelled = false;
    setError('');

    async function startCamera() {
      stopStream();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('Live camera is unavailable in this browser. Please upload a photograph from your device.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 960 }, height: { ideal: 960 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setReady(true);
        }
      } catch {
        if (!cancelled) {
          setError('Camera permission was declined or unavailable. You can still upload a photograph below.');
        }
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode]);

  if (!open) return null;

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const raw = canvas.toDataURL('image/jpeg', 0.9);
    const compressed = await compressImageToDataUrl(raw, 960);
    stopStream();
    onCapture(compressed);
    onClose();
  };

  const handleFileFallback = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 960);
      stopStream();
      onCapture(compressed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load photo.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h3 className="font-display text-base font-bold uppercase tracking-wide text-slate-950">
            {title}
          </h3>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Close camera"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {error ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              {error}
            </div>
          ) : (
            <div className="relative aspect-square w-full bg-slate-950 rounded-2xl overflow-hidden">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!ready && (
                <div className="absolute inset-0 flex items-center justify-center text-white text-sm">
                  Starting camera...
                </div>
              )}
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                className="absolute top-3 right-3 min-h-[44px] min-w-[44px] rounded-xl bg-black/60 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer"
                aria-label="Switch camera"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Photo</span>
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={handleCapture}
              className="min-h-[48px] px-4 rounded-xl bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-emerald-800 disabled:opacity-40 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Capture</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFileFallback}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
}
