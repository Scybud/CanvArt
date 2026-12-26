import { toastMsg } from "../components/toast.js";
import { supabase } from "../supabase.js";
import { fetchBlockedIds } from "../create/contentActions.js";

export async function fetchAllArtists() {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      `
      *,
      artworks (*),
      collections(*)
    `,
    )
    .eq("is_private", false);

  if (error) {
    toastMsg("Error loading artists", "error");
    console.log(error);
    return [];
  }

  const blocked = await fetchBlockedIds();
  return data.filter((artist) => !blocked.includes(artist.id));
}

export async function fetchArtistProfile(artistUsername) {
  const { data: artists, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("username", artistUsername)
    .maybeSingle();

  if (error) {
    toastMsg("Error loading artists", "error");
    console.log("error");
    return;
  }

  return artists;
}

export async function fetchFeaturedArtists(limit) {
  const { data: featuredArtists, error } = await supabase
    .from("profiles")
    .select("name, username, avatar_url")
    .eq("featured", true)
    .eq("is_private", false)
    .limit(limit);

  if (error) {
    toastMsg("Error loading artists", "error");
    console.log("error");
    return;
  }

  return featuredArtists;
}
