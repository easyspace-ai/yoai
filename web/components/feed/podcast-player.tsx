"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { useFeedStore } from "@/stores/feed-store";
import {
  IconPlayerPlay,
  IconPlayerPause,
  IconPlayerSkipBack,
  IconPlayerSkipForward,
  IconX,
  IconVolume,
} from "@tabler/icons-react";

export function PodcastPlayer() {
  const { currentAudio, stopAudio } = useFeedStore();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    if (!currentAudio?.url) return;

    const audio = new Audio(currentAudio.url);
    audioRef.current = audio;

    const onLoaded = () => setDuration(audio.duration || 0);
    const onTime = () => setCurrentTime(audio.currentTime);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => setPlaying(false);

    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnd);

    audio.play().catch(() => {});

    return () => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnd);
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, [currentAudio?.url]);

  const togglePlay = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) a.play();
    else a.pause();
  }, []);

  const skipBack = useCallback(() => {
    const a = audioRef.current;
    if (a) a.currentTime = Math.max(0, a.currentTime - 15);
  }, []);

  const skipForward = useCallback(() => {
    const a = audioRef.current;
    if (a) a.currentTime = Math.min(a.duration || 0, a.currentTime + 15);
  }, []);

  const cycleRate = useCallback(() => {
    const rates = [1, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }, [playbackRate]);

  if (!currentAudio) return null;

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <div className="border-t border-border bg-popover px-4 py-2">
      <div className="flex items-center gap-3">
        {/* Close */}
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0"
          onClick={stopAudio}
        >
          <IconX className="h-3 w-3" />
        </Button>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium truncate">{currentAudio.title}</p>
          <p className="text-[10px] text-muted-foreground truncate">
            {currentAudio.feedTitle}
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={skipBack}
          >
            <IconPlayerSkipBack className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={togglePlay}
          >
            {playing ? (
              <IconPlayerPause className="h-4 w-4" />
            ) : (
              <IconPlayerPlay className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={skipForward}
          >
            <IconPlayerSkipForward className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[10px]"
            onClick={cycleRate}
          >
            {playbackRate}x
          </Button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-1 flex items-center gap-2">
        <span className="text-[10px] text-muted-foreground w-8 text-right">
          {formatTime(currentTime)}
        </span>
        <div
          className="flex-1 h-1 bg-muted rounded-full cursor-pointer"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            if (audioRef.current) {
              audioRef.current.currentTime = ratio * (duration || 0);
            }
          }}
        >
          <div
            className="h-full bg-primary rounded-full transition-all"
            style={{
              width: duration > 0 ? `${(currentTime / duration) * 100}%` : "0%",
            }}
          />
        </div>
        <span className="text-[10px] text-muted-foreground w-8">
          {formatTime(duration)}
        </span>
      </div>
    </div>
  );
}
