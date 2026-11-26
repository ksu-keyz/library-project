(function () {
  "use strict";

  const config = window.SUPABASE_CONFIG || {};
  if (typeof supabase === "undefined" || !config.url || !config.key) {
    throw new Error("Supabase client or config is missing. Check config.js and the CDN script.");
  }

  const db = supabase.createClient(config.url, config.key);
  window.libraryDb = db;

  async function getProfile(userId) {
    const { data, error } = await db
      .from("profiles")
      .select("id,email,name,role,create_date")
      .eq("id", userId)
      .maybeSingle();
    return { profile: data, error: error };
  }

  // If the profile is missing, create it as a regular user.
  // The auth trigger normally does this first; this is the app-level safety net.
  async function ensureProfile(user) {
    const existing = await getProfile(user.id);
    if (existing.error) return { profile: null, error: existing.error };
    if (existing.profile) return { profile: existing.profile, error: null };

    const { data, error } = await db
      .from("profiles")
      .insert({
        id: user.id,
        email: user.email,
        name: (user.user_metadata && user.user_metadata.name) || user.email.split("@")[0],
        role: "user"
      })
      .select("id,email,name,role,create_date")
      .maybeSingle();

    return { profile: data, error: error };
  }

  window.LibraryAuth = {
    getSession: async function () {
      const { data } = await db.auth.getSession();
      return data.session;
    },

    getUser: function () {
      return db.auth.getUser();
    },

    signIn: function (email, password) {
      return db.auth.signInWithPassword({ email: email, password: password });
    },

    signUp: function (email, password) {
      return db.auth.signUp({
        email: email,
        password: password,
        options: { data: { name: email.split("@")[0] } }
      });
    },

    signOut: function () {
      return db.auth.signOut();
    },

    getProfile: getProfile,
    ensureProfile: ensureProfile,

    onChange: function (callback) {
      return db.auth.onAuthStateChange(callback);
    }
  };
})();
