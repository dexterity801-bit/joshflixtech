import WatchEpisodeClient from "./WatchEpisodeClient";

type WatchPageProps = {
  params: Promise<{ episodeId: string }>;
};

export default async function WatchEpisodePage({ params }: WatchPageProps) {
  const { episodeId } = await params;
  return <WatchEpisodeClient episodeId={episodeId} />;
}
