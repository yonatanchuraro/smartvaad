import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';
import { Button } from './ui';

/** Live camera preview that returns a downsized JPEG data URL. */
export default function CameraCapture({ onCapture, onCancel, onUnavailable }: {
  onCapture: (dataUrl: string) => void;
  onCancel: () => void;
  /** Called when the camera can't be opened (no device, denied, insecure origin). */
  onUnavailable: (reason: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return onUnavailable('המצלמה אינה נתמכת בדפדפן או בחיבור זה');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setReady(true);
        }
      } catch (e) {
        const name = (e as DOMException).name;
        onUnavailable(name === 'NotAllowedError' ? 'לא ניתנה הרשאה לשימוש במצלמה' : name === 'NotFoundError' ? 'לא נמצאה מצלמה במכשיר' : 'לא ניתן לפתוח את המצלמה');
      }
    }
    start();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  function snap() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const scale = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    onCapture(c.toDataURL('image/jpeg', 0.75));
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
      <div className="relative">
        <video ref={videoRef} playsInline muted className="max-h-72 w-full bg-black object-cover" />
        {!ready && <div className="absolute inset-0 grid place-items-center text-sm text-white/70">פותח מצלמה…</div>}
      </div>
      <div className="flex items-center justify-between gap-2 bg-white p-3">
        <Button type="button" variant="ghost" size="sm" icon={X} onClick={onCancel}>ביטול</Button>
        <Button type="button" icon={Camera} onClick={snap} disabled={!ready}>צלם תמונה</Button>
        <Button type="button" variant="ghost" size="sm" icon={RefreshCw} onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')}>החלף מצלמה</Button>
      </div>
    </div>
  );
}
