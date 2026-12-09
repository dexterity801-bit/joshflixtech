
import { Suspense } from "react";
import WatchEpisodeClient from "./WatchEpisodeClient";

type WatchPageProps = {
  params: Promise<{ episodeId: string }>;
};

async function WatchEpisodeContent({ params }: WatchPageProps) {
  const { episodeId } = await params;

  return <WatchEpisodeClient episodeId={episodeId} />;
}

export default function WatchEpisodePage({ params }: WatchPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#08090d] flex items-center justify-center">
          <div className="text-center">
            <div className="w-10 h-10 border-4 border-[#d6aa55] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-white/70">Loading episode...</p>
          </div>
        </main>
      }
    >
      <WatchEpisodeContent params={params} />
    </Suspense>
  );
}
