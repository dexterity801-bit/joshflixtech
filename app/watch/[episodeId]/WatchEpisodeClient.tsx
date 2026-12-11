
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useViewingProfile } from "@/app/components/ViewingProfileProvider";

type Episode = {
  id: string;
  season_id: string;
  episode_number: number;
  title: string;
  description: string | null;
  duration_minutes: number | null;
  still_url: string | null;
  trailer_url: string | null;
  video_url: string | null;
  video_path: string | null;
};

type Season = {
  id: string;
  tv_show_id: string;
  season_number: number;
  title: string | null;
};

type Show = {
  id: string;
  title: string;
  poster_url: string | null;
  backdrop_url: string | null;
};

const progressKey = (
  userId: string,
  profileId: string,
  episodeId: string
) => `joshflixtech-progress-${userId}-${profileId}-${episodeId}`;

const legacyProgressKey = (episodeId: string) =>
  `joshflixtech-progress-${episodeId}`;

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function WatchEpisodeContent({ episodeId }: { episodeId: string }) {
  const router = useRouter();

  const {
    activeProfile,
    loading: profileLoading,
  } = useViewingProfile();

  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const lastSavedSecondRef = useRef(-1);

  const [episode, setEpisode] = useState<Episode | null>(null);
  const [season, setSeason] = useState<Season | null>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [resumeMessage, setResumeMessage] = useState("");
  const [playbackUrl, setPlaybackUrl] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [progressReady, setProgressReady] = useState(false);

  const profileId =
    activeProfile && activeProfile.user_id === userId
      ? activeProfile.id
      : null;

  const profileUserId =
    activeProfile && activeProfile.user_id === userId
      ? activeProfile.user_id
      : null;

  const localKey =
    userId && profileId
      ? progressKey(userId, profileId, episodeId)
      : null;

  // Load the selected episode, season, show and playback URL.
  useEffect(() => {
    let active = true;

    async function loadEpisode() {
      setLoading(true);
      setError("");
      setEpisode(null);
      setPlaybackUrl("");
      setProgressReady(false);

      const { data: episodeData, error: episodeError } = await supabase
        .from("episodes")
        .select(
          "id, season_id, episode_number, title, description, duration_minutes, still_url, trailer_url, video_url, video_path"
        )
        .eq("id", episodeId)
        .eq("status", "published")
        .maybeSingle();

      if (!active) return;

      if (episodeError || !episodeData) {
        setError(
          episodeError?.message ||
            "This episode could not be found or is not published."
        );
        setLoading(false);
        return;
      }

      const currentEpisode = episodeData as Episode;
      setEpisode(currentEpisode);

      const { data: seasonData, error: seasonError } = await supabase
        .from("seasons")
        .select("id, tv_show_id, season_number, title")
        .eq("id", currentEpisode.season_id)
        .eq("status", "published")
        .maybeSingle();

      if (!active) return;

      if (seasonError || !seasonData) {
        setError(seasonError?.message || "The season could not be found.");
        setLoading(false);
        return;
      }

      const currentSeason = seasonData as Season;
      setSeason(currentSeason);

      const { data: showData, error: showError } = await supabase
        .from("catalogue")
        .select("id, title, poster_url, backdrop_url")
        .eq("id", currentSeason.tv_show_id)
        .eq("status", "published")
        .maybeSingle();

      if (!active) return;

      if (showError) {
        setError(showError.message);
        setLoading(false);
        return;
      }

      if (showData) setShow(showData as Show);

      const { data: episodeList, error: listError } = await supabase
        .from("episodes")
        .select(
          "id, season_id, episode_number, title, description, duration_minutes, still_url, trailer_url, video_url, video_path"
        )
        .eq("season_id", currentEpisode.season_id)
        .eq("status", "published")
        .order("episode_number", { ascending: true });

      if (!active) return;

      if (listError) setError(listError.message);
      else setEpisodes((episodeList ?? []) as Episode[]);

      if (currentEpisode.video_path) {
        const { data: signedData, error: signedError } =
          await supabase.storage
            .from("joshflixtech-videos")
            .createSignedUrl(currentEpisode.video_path, 3600);

        if (!active) return;

        if (signedError || !signedData?.signedUrl) {
          setError(
            signedError?.message ||
              "Could not create a secure video playback link."
          );
        } else {
          setPlaybackUrl(signedData.signedUrl);
        }
      } else if (currentEpisode.video_url) {
        setPlaybackUrl(currentEpisode.video_url);
      }

      setLoading(false);
    }

    void loadEpisode();

    return () => {
      active = false;
    };
  }, [episodeId]);

  // Keep track of the authenticated account.
  useEffect(() => {
    let active = true;

    async function loadAccount() {
      const { data } = await supabase.auth.getUser();

      if (active) setUserId(data.user?.id ?? null);
    }

    void loadAccount();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUserId(session?.user?.id ?? null);
      }
    );

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Restore progress belonging only to this viewing profile.
  useEffect(() => {
    if (!episode || profileLoading) return;

    const currentEpisode = episode;
    let active = true;

    async function restoreProgress() {
      setProgressReady(false);
      setResumeMessage("");
      setCurrentTime(0);
      setDuration(0);
      lastSavedSecondRef.current = -1;

      let savedTime = 0;

      if (userId && profileId && profileUserId === userId) {
        const { data, error: progressError } = await supabase
          .from("watch_progress")
          .select(
            "current_time_seconds, duration_seconds, is_completed"
          )
          .eq("user_id", userId)
          .eq("viewing_profile_id", profileId)
          .eq("episode_id", currentEpisode.id)
          .maybeSingle();

        if (!active) return;

        if (progressError) {
          console.error(
            "Could not load cloud watch progress:",
            progressError.message
          );
        } else if (data && !data.is_completed) {
          savedTime = Number(data.current_time_seconds) || 0;
        }

        const scopedKey = progressKey(
          userId,
          profileId,
          currentEpisode.id
        );

        // Use the profile-specific browser copy if cloud progress is absent.
        const localValue = Number(localStorage.getItem(scopedKey) || 0);

        if (
          savedTime <= 0 &&
          Number.isFinite(localValue) &&
          localValue > 0
        ) {
          savedTime = localValue;
        }

        // Older browser progress is migrated only to the default profile.
        if (savedTime <= 0 && activeProfile?.is_default) {
          const legacyValue = Number(
            localStorage.getItem(legacyProgressKey(currentEpisode.id)) || 0
          );

          if (Number.isFinite(legacyValue) && legacyValue > 0) {
            savedTime = legacyValue;
            localStorage.setItem(scopedKey, String(legacyValue));
          }
        }

        // Migrate browser-only progress into the profile's cloud record.
        if (savedTime > 0 && !data) {
          const { error: migrationError } = await supabase
            .from("watch_progress")
            .upsert(
              {
                user_id: userId,
                viewing_profile_id: profileId,
                episode_id: currentEpisode.id,
                current_time_seconds: Math.floor(savedTime),
                duration_seconds: Math.floor(
                  (currentEpisode.duration_minutes || 0) * 60
                ),
                is_completed: false,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "viewing_profile_id,episode_id" }
            );

          if (migrationError) {
            console.error(
              "Could not migrate local watch progress:",
              migrationError.message
            );
          }
        }
      }

      if (!active) return;

      if (savedTime > 0) {
        setResumeMessage(`Resume available at ${formatTime(savedTime)}`);
      }

      setProgressReady(true);
    }

    void restoreProgress();

    return () => {
      active = false;
    };
  }, [
    episode,
    userId,
    profileId,
    profileUserId,
    profileLoading,
    activeProfile,
  ]);

  // Save progress to the active viewing profile.
  const saveProgress = useCallback(async () => {
    const video = videoRef.current;
    const currentEpisode = episode;

    if (
      !video ||
      !currentEpisode ||
      !Number.isFinite(video.currentTime) ||
      video.currentTime <= 0 ||
      !userId ||
      !profileId ||
      profileUserId !== userId
    ) {
      return;
    }

    const isCompleted =
      Number.isFinite(video.duration) &&
      video.duration > 0 &&
      video.currentTime / video.duration >= 0.95;

    const seconds = Math.floor(video.currentTime);

    const totalSeconds = Math.floor(
      Number.isFinite(video.duration)
        ? video.duration
        : (currentEpisode.duration_minutes || 0) * 60
    );

    const key = progressKey(userId, profileId, currentEpisode.id);

    if (isCompleted) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(video.currentTime));
    }

    const { error: saveError } = await supabase
      .from("watch_progress")
      .upsert(
        {
          user_id: userId,
          viewing_profile_id: profileId,
          episode_id: currentEpisode.id,
          current_time_seconds: seconds,
          duration_seconds: totalSeconds,
          is_completed: isCompleted,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "viewing_profile_id,episode_id" }
      );

    if (saveError) {
      console.error(
        "Could not save cloud watch progress:",
        saveError.message
      );
    }
  }, [episode, userId, profileId, profileUserId]);

  // Restore the profile-specific browser position when video metadata loads.
  useEffect(() => {
    if (!playbackUrl || !progressReady || !localKey) return;

    const localValue = Number(localStorage.getItem(localKey) || 0);

    if (localValue > 0 && Number.isFinite(localValue)) {
      setResumeMessage(
        (current) => current || `Resume available at ${formatTime(localValue)}`
      );
    }
  }, [playbackUrl, progressReady, localKey]);

  const togglePlay = () => {
    const video = videoRef.current;

    if (!video) return;

    if (video.paused) {
      void video.play().catch(() => {
        setError(
          "Playback failed. Please check the video URL or storage permissions."
        );
      });
    } else {
      video.pause();
    }
  };

  const seek = (amount: number) => {
    const video = videoRef.current;

    if (!video) return;

    video.currentTime = Math.max(
      0,
      Math.min(video.duration || 0, video.currentTime + amount)
    );
  };

  const changeVolume = (value: number) => {
    const video = videoRef.current;

    setVolume(value);
    setMuted(value === 0);

    if (video) {
      video.volume = value;
      video.muted = value === 0;
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;

    if (!video) return;

    video.muted = !video.muted;
    setMuted(video.muted);
  };

  const changeSpeed = (value: number) => {
    setSpeed(value);

    if (videoRef.current) {
      videoRef.current.playbackRate = value;
    }
  };

  const toggleFullscreen = async () => {
    const player = playerRef.current;

    if (!player) return;

    try {
      if (!document.fullscreenElement) {
        await player.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setError("Fullscreen is not supported by this browser.");
    }
  };

  const resumeEpisode = async () => {
    const video = videoRef.current;
    const currentEpisode = episode;

    if (!video || !currentEpisode || !userId || !profileId) return;

    const key = progressKey(userId, profileId, currentEpisode.id);
    let saved = Number(localStorage.getItem(key) || 0);

    if (!saved) {
      const { data } = await supabase
        .from("watch_progress")
        .select("current_time_seconds")
        .eq("user_id", userId)
        .eq("viewing_profile_id", profileId)
        .eq("episode_id", currentEpisode.id)
        .maybeSingle();

      saved = Number(data?.current_time_seconds || 0);
    }

    if (saved > 0 && Number.isFinite(saved) && videoRef.current) {
      video.currentTime = saved;
      setCurrentTime(saved);
      setResumeMessage("");
    }
  };

  const navigateEpisode = (id: string) => {
    void saveProgress();
    router.push(`/watch/${id}`);
  };

  const currentIndex = episodes.findIndex(
    (item) => item.id === episodeId
  );

  const previousEpisode =
    currentIndex > 0 ? episodes[currentIndex - 1] : null;

  const nextEpisode =
    currentIndex >= 0 && currentIndex < episodes.length - 1
      ? episodes[currentIndex + 1]
      : null;

  if (loading || profileLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#08090d] text-white">
        <p className="animate-pulse text-[#d6aa55]">
          Preparing your cinema experience...
        </p>
      </main>
    );
  }

  if (!episode) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#08090d] p-6 text-white">
        <div className="max-w-lg text-center">
          <h1 className="text-3xl font-black">Episode unavailable</h1>
          <p className="mt-4 text-gray-400">
            {error || "We could not find this episode."}
          </p>
          <button
            onClick={() => router.push("/")}
            className="mt-6 rounded-full bg-[#d6aa55] px-6 py-3 font-bold text-black"
          >
            Back to home
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#08090d] text-white">
      <header className="flex items-center justify-between gap-4 px-5 py-5 md:px-10">
        <button
          onClick={() => router.push("/")}
          className="text-xl font-black tracking-tight text-[#d6aa55]"
        >
          JOSHFLIXTECH
        </button>

        <button
          onClick={() => router.push("/")}
          className="rounded-full border border-white/20 px-5 py-2 text-sm transition hover:border-[#d6aa55]"
        >
          ← Browse catalogue
        </button>
      </header>

      <div className="mx-auto max-w-7xl px-4 pb-16 md:px-8">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#d6aa55]">
            Now watching
          </p>

          <h1 className="mt-2 text-2xl font-black md:text-4xl">
            {show?.title || "Joshflixtech"}
          </h1>

          <p className="mt-2 text-sm text-gray-400">
            Season {season?.season_number} · Episode{" "}
            {episode.episode_number} · {episode.title}
          </p>
        </div>

        <div
          ref={playerRef}
          className="overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
        >
          {playbackUrl ? (
            <div>
            <div className="relative bg-black"> 
              <video
                ref={videoRef}
                src={playbackUrl}
                poster={episode.still_url || show?.backdrop_url || undefined}
                playsInline
                preload="metadata"
                className="aspect-video w-full bg-black object-contain"
                onPlay={() => setPlaying(true)}
                onPause={() => {
                  setPlaying(false);
                  void saveProgress();
                }}
                onTimeUpdate={() => {
                  const video = videoRef.current;

                  if (!video) return;

                  setCurrentTime(video.currentTime);

                  if (Number.isFinite(video.duration)) {
                    setDuration(video.duration);
                  }

                  const wholeSecond = Math.floor(video.currentTime);

                  if (
                    wholeSecond > 0 &&
                    wholeSecond % 5 === 0 &&
                    wholeSecond !== lastSavedSecondRef.current
                  ) {
                    lastSavedSecondRef.current = wholeSecond;
                    void saveProgress();
                  }
                }}
                onLoadedMetadata={() => {
                  const video = videoRef.current;

                  if (!video) return;

                  setDuration(video.duration || 0);

                  if (localKey) {
                    const localSaved = Number(
                      localStorage.getItem(localKey) || 0
                    );

                    if (localSaved > 0 && Number.isFinite(localSaved)) {
                      video.currentTime = Math.min(
                        localSaved,
                        Math.max(0, video.duration - 1)
                      );
                    }
                  }
                }}
                onEnded={() => {
                  if (localKey) {
                    localStorage.removeItem(localKey);
                  }

                  const video = videoRef.current;

                  if (video && userId && profileId) {
                    void supabase
                      .from("watch_progress")
                      .upsert(
                        {
                          user_id: userId,
                          viewing_profile_id: profileId,
                          episode_id: episode.id,
                          current_time_seconds: Math.floor(
                            video.duration || currentTime
                          ),
                          duration_seconds: Math.floor(video.duration || 0),
                          is_completed: true,
                          updated_at: new Date().toISOString(),
                        },
                        { onConflict: "viewing_profile_id,episode_id" }
                      )
                      .then(({ error: saveError }) => {
                        if (saveError) {
                          console.error(
                            "Could not save completed episode:",
                            saveError.message
                          );
                        }
                      });
                  }

                  setPlaying(false);
                }}
                onError={() =>
                  setError(
                    "The video could not be loaded. Check its URL, file format and storage permissions."
                  )
                }
              />
              <div className="pointer-events-none absolute bottom-5 right-5 z-10 select-none">
                <span className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-xs font-black tracking-[0.2em] text-white/75 shadow-lg backdrop-blur-sm md:text-sm">
                  JOSHFLIXTECH
                </span>
              </div>
            </div>
              <div className="bg-gradient-to-t from-black to-[#111318] p-4 md:p-6">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={Math.min(currentTime, duration || 100)}
                  onChange={(event) => {
                    const value = Number(event.target.value);

                    if (videoRef.current) {
                      videoRef.current.currentTime = value;
                    }

                    setCurrentTime(value);
                  }}
                  className="w-full cursor-pointer accent-[#d6aa55]"
                  aria-label="Video progress"
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={togglePlay}
                      className="rounded-full bg-[#d6aa55] px-5 py-3 font-bold text-black"
                    >
                      {playing ? "Ⅱ Pause" : "▶ Play"}
                    </button>

                    <button
                      onClick={() => seek(-10)}
                      className="rounded-full border border-white/20 px-4 py-3 text-sm"
                    >
                      ↶ 10s
                    </button>

                    <button
                      onClick={() => seek(10)}
                      className="rounded-full border border-white/20 px-4 py-3 text-sm"
                    >
                      10s ↷
                    </button>

                    <button
                      onClick={toggleMute}
                      className="rounded-full border border-white/20 px-4 py-3 text-sm"
                    >
                      {muted ? "Unmute" : "Mute"}
                    </button>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      onChange={(event) =>
                        changeVolume(Number(event.target.value))
                      }
                      className="w-20 accent-[#d6aa55]"
                      aria-label="Volume"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs tabular-nums text-gray-300">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </span>

                    <select
                      value={speed}
                      onChange={(event) =>
                        changeSpeed(Number(event.target.value))
                      }
                      className="rounded-lg border border-white/20 bg-[#171717] px-3 py-2 text-sm"
                      aria-label="Playback speed"
                    >
                      {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(
                        (value) => (
                          <option key={value} value={value}>
                            {value}x
                          </option>
                        )
                      )}
                    </select>

                    <button
                      onClick={toggleFullscreen}
                      className="rounded-lg border border-white/20 px-3 py-2 text-sm"
                    >
                      Fullscreen
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid aspect-video place-items-center bg-[#111318] p-8 text-center">
              <div>
                <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full border border-[#d6aa55]/50 text-2xl text-[#d6aa55]">
                  ▶
                </div>

                <h2 className="text-xl font-bold">
                  Episode playback coming soon
                </h2>

                <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-gray-400">
                  Add a licensed MP4 URL or select a private video from the
                  Episode Manager to enable playback.
                </p>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {resumeMessage && playbackUrl && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d6aa55]/30 bg-[#d6aa55]/10 p-4">
            <p className="text-sm text-[#edcf98]">{resumeMessage}</p>

            <button
              onClick={resumeEpisode}
              className="rounded-full bg-[#d6aa55] px-4 py-2 text-sm font-bold text-black"
            >
              Resume episode
            </button>
          </div>
        )}

        <section className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
          <div>
            <h2 className="text-2xl font-black">{episode.title}</h2>

            <p className="mt-3 leading-7 text-gray-400">
              {episode.description || "No episode description available."}
            </p>

            <div className="mt-5 flex flex-wrap gap-3 text-sm text-gray-400">
              <span className="rounded-full border border-white/10 px-4 py-2">
                Season {season?.season_number}
              </span>

              <span className="rounded-full border border-white/10 px-4 py-2">
                Episode {episode.episode_number}
              </span>

              {episode.duration_minutes && (
                <span className="rounded-full border border-white/10 px-4 py-2">
                  {episode.duration_minutes} minutes
                </span>
              )}
            </div>
          </div>

          <aside className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h3 className="font-bold text-[#d6aa55]">
              Episode navigation
            </h3>

            <button
              disabled={!previousEpisode}
              onClick={() =>
                previousEpisode && navigateEpisode(previousEpisode.id)
              }
              className="mt-4 w-full rounded-xl border border-white/15 p-3 text-left text-sm disabled:opacity-30"
            >
              ← Previous episode
              <span className="mt-1 block font-bold">
                {previousEpisode?.title || "No previous episode"}
              </span>
            </button>

            <button
              disabled={!nextEpisode}
              onClick={() =>
                nextEpisode && navigateEpisode(nextEpisode.id)
              }
              className="mt-3 w-full rounded-xl bg-[#d6aa55] p-3 text-left text-sm font-bold text-black disabled:opacity-30"
            >
              Next episode →
              <span className="mt-1 block">
                {nextEpisode?.title || "No next episode"}
              </span>
            </button>
          </aside>
        </section>
      </div>
    </main>
  );
}

export default function WatchEpisodeClient({
  episodeId,
}: {
  episodeId: string;
}) {
  return <WatchEpisodeContent episodeId={episodeId} />;
}
