"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadApi(): Promise<any> {
  return new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    }
  });
}

/**
 * Embeds the video with YouTube's official player and unlocks the feedback form after `min` seconds of playback,
 * so reviewers have actually seen the video before writing. The seconds only unlock the form; they earn nothing.
 */
export default function ReviewPlayer({ videoId, min, children }: { videoId: string; min: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [secs, setSecs] = useState(0);
  const [failed, setFailed] = useState(false);
  const playing = useRef(false);

  useEffect(() => {
    let player: any;
    let alive = true;
    loadApi().then((YT) => {
      if (!alive || !box.current) return;
      player = new YT.Player(box.current, {
        videoId,
        host: "https://www.youtube-nocookie.com",
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onStateChange: (e: any) => (playing.current = e.data === YT.PlayerState.PLAYING),
          onError: () => setFailed(true),
        },
      });
    });
    const t = setInterval(() => {
      if (playing.current && document.visibilityState === "visible") setSecs((s) => s + 1);
    }, 1000);
    return () => {
      alive = false;
      clearInterval(t);
      try {
        player?.destroy();
      } catch {}
    };
  }, [videoId]);

  const unlocked = secs >= min;
  return (
    <>
      <div style={{ position: "relative", width: "100%", maxWidth: 860, aspectRatio: "16/9", borderRadius: 14, overflow: "hidden", background: "#000", marginBottom: 12 }}>
        <div ref={box} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      </div>
      {failed && <div className="banner bad small">This video cannot be played here (the owner may have turned off embedding). Skip it from the review queue.</div>}
      <p className="small" role="status" aria-live="polite">
        {unlocked ? "✓ The feedback form is unlocked. Keep watching as long as you like." : `Play the video to unlock the feedback form: ${Math.max(0, min - secs)} seconds to go.`}
      </p>
      <input type="hidden" name="watched" value={secs} />
      <fieldset disabled={!unlocked} style={{ border: 0, padding: 0, margin: 0, opacity: unlocked ? 1 : 0.55 }}>
        {children}
      </fieldset>
    </>
  );
}
