// Leaderboard connection. Both values are public by design: the database only
// allows the functions granted in backend/promoted.sql. Never put a secret or service_role key here.
// While these are empty, the game hides the leaderboard and company features.
window.PROMOTED_API = {
  url: '',  // Supabase project URL, such as https://abcdefgh.supabase.co
  key: ''   // Supabase publishable (or legacy anon) key
};
