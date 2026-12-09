
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type ViewingProfile = {
  id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  is_kids: boolean;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

type ViewingProfileContextType = {
  profiles: ViewingProfile[];
  activeProfile: ViewingProfile | null;
  loading: boolean;
  error: string;
  selectProfile: (profileId: string) => void;
  refreshProfiles: () => Promise<void>;
};

const ViewingProfileContext =
  createContext<ViewingProfileContextType | undefined>(undefined);

const STORAGE_PREFIX = "joshflixtech-active-profile-";

export function ViewingProfileProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [profiles, setProfiles] = useState<ViewingProfile[]>([]);
  const [activeProfile, setActiveProfile] =
    useState<ViewingProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProfiles = useCallback(async (currentUser: User) => {
    setLoading(true);
    setError("");

    const storageKey = `${STORAGE_PREFIX}${currentUser.id}`;

    const { data, error: fetchError } = await supabase
      .from("viewing_profiles")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: true });

    if (fetchError) {
      setProfiles([]);
      setActiveProfile(null);
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    let availableProfiles = (data ?? []) as ViewingProfile[];

    if (availableProfiles.length === 0) {
      const fallbackName =
        currentUser.user_metadata?.display_name ||
        currentUser.email?.split("@")[0] ||
        "My Profile";

      const { data: createdProfile, error: createError } =
        await supabase
          .from("viewing_profiles")
          .insert({
            user_id: currentUser.id,
            display_name:
              String(fallbackName).trim().slice(0, 60) || "My Profile",
            is_default: true,
            is_kids: false,
          })
          .select("*")
          .single();

      if (createError) {
        const { data: retryProfiles, error: retryError } =
          await supabase
            .from("viewing_profiles")
            .select("*")
            .eq("user_id", currentUser.id)
            .order("created_at", { ascending: true });

        if (retryError || !retryProfiles?.length) {
          setProfiles([]);
          setActiveProfile(null);
          setError(
            retryError?.message ||
              createError.message ||
              "Your viewing profile could not be created."
          );
          setLoading(false);
          return;
        }

        availableProfiles = retryProfiles as ViewingProfile[];
      } else {
        availableProfiles = [createdProfile as ViewingProfile];
      }
    }

    setProfiles(availableProfiles);

    let savedProfileId: string | null = null;

    try {
      savedProfileId = window.localStorage.getItem(storageKey);
    } catch {
      savedProfileId = null;
    }

    const selectedProfile =
      availableProfiles.find((profile) => profile.id === savedProfileId) ||
      availableProfiles.find((profile) => profile.is_default) ||
      availableProfiles[0];

    setActiveProfile(selectedProfile);

    if (selectedProfile) {
      try {
        window.localStorage.setItem(storageKey, selectedProfile.id);
      } catch {
        // Browser storage may be unavailable.
      }
    }

    setLoading(false);
  }, []);

  const refreshProfiles = useCallback(async () => {
    if (!user) return;
    await loadProfiles(user);
  }, [user, loadProfiles]);

  const selectProfile = useCallback(
    (profileId: string) => {
      const selected = profiles.find(
        (profile) => profile.id === profileId
      );

      if (!selected || !user) return;

      setActiveProfile(selected);

      try {
        window.localStorage.setItem(
          `${STORAGE_PREFIX}${user.id}`,
          selected.id
        );
      } catch {
        // Selection remains available in memory.
      }
    },
    [profiles, user]
  );

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const { data, error: authError } =
        await supabase.auth.getUser();

      if (!mounted) return;

      if (authError || !data.user) {
        setUser(null);
        setProfiles([]);
        setActiveProfile(null);
        setLoading(false);
        return;
      }

      setUser(data.user);
      await loadProfiles(data.user);
    }

    void initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (event === "SIGNED_OUT" || !session?.user) {
        setUser(null);
        setProfiles([]);
        setActiveProfile(null);
        setError("");
        setLoading(false);
        return;
      }

      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        const currentUser = session.user;
        setUser(currentUser);

        window.setTimeout(() => {
          if (mounted) {
            void loadProfiles(currentUser);
          }
        }, 0);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfiles]);

  return (
    <ViewingProfileContext.Provider
      value={{
        profiles,
        activeProfile,
        loading,
        error,
        selectProfile,
        refreshProfiles,
      }}
    >
      {children}
    </ViewingProfileContext.Provider>
  );
}

export function useViewingProfile() {
  const context = useContext(ViewingProfileContext);

  if (!context) {
    throw new Error(
      "useViewingProfile must be used inside ViewingProfileProvider."
    );
  }

  return context;
}
