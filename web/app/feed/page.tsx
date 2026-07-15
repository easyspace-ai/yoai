"use client";

import { SourceList } from "@/components/feed/source-list";
import { ArticleList } from "@/components/feed/article-list";
import { ArticleReader } from "@/components/feed/article-reader";
import { SubscribeDialog } from "@/components/feed/subscribe-dialog";
import { SettingsModal } from "@/components/feed/settings-modal";
import { PodcastPlayer } from "@/components/feed/podcast-player";
import { useFeedStore } from "@/stores/feed-store";

export default function FeedPage() {
  const currentAudio = useFeedStore((s) => s.currentAudio);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Main content area */}
      <div className="flex flex-1 min-h-0">
        {/* Source list (left) */}
        <div className="w-52 shrink-0 h-full min-h-0">
          <SourceList />
        </div>

        {/* Article list (center) */}
        <div className="w-72 shrink-0 h-full min-h-0">
          <ArticleList />
        </div>

        {/* Article reader (right) */}
        <div className="flex-1 min-w-0 min-h-0">
          <ArticleReader />
        </div>
      </div>

      {/* Podcast player (bottom bar) */}
      {currentAudio && <PodcastPlayer />}

      {/* Dialogs */}
      <SubscribeDialog />
      <SettingsModal />
    </div>
  );
}