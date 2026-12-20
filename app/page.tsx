"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Company = {
  id: string;
  name_ko: string;
  name_en: string | null;
  address: string;
  phone: string | null;
  is_active: boolean;
};

type Profile = {
  id: string;
  display_name: string | null;
  role: "admin" | "driver";
  is_active: boolean;
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

function getSupabase(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseKey) return null;
  return createClient(supabaseUrl, supabaseKey);
}

export default function Home() {
  const supabase = useMemo(() => getSupabase(), []);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadWorkspace(client: SupabaseClient) {
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) {
      setUserEmail(null);
      setProfile(null);
      setCompanies([]);
      setLoading(false);
      return;
    }

    setUserEmail(userData.user.email ?? null);

    const [{ data: profileData, error: profileError }, { data: companyData, error: companyError }] =
      await Promise.all([
        client.from("profiles").select("id, display_name, role, is_active").eq("id", userData.user.id).maybeSingle(),
        client.from("companies").select("id, name_ko, name_en, address, phone, is_active").eq("is_active", true).order("name_ko")
      ]);

    if (profileError) setError(profileError.message);
    else setProfile(profileData as Profile | null);

    if (companyError) setError(companyError.message);
    else setCompanies((companyData ?? []) as Company[]);

    setLoading(false);
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    void loadWorkspace(supabase);
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
      if (session?.user) {
        window.setTimeout(() => void loadWorkspace(supabase), 0);
      } else {
        setProfile(null);
        setCompanies([]);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  async function signIn() {
    if (!supabase) return;
    setError("");
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin }
    });
    if (authError) setError(authError.message);
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserEmail(null);
    setProfile(null);
    setCompanies([]);
  }

  const filteredCompanies = companies.filter((company) => {
    const term = query.trim().toLowerCase();
    if (!term) return true;
    return [company.name_ko, company.name_en ?? "", company.address, company.phone ?? ""]
      .some((value) => value.toLowerCase().includes(term));
  });

  if (!supabase) {
    return (
      <main className="setup-screen">
        <section className="setup-card">
          <div className="brand-mark">C</div>
          <p className="eyebrow">COLLECTION OPERATIONS</p>
          <h1>COLLECTA</h1>
          <p className="muted">The web application is deployed. Connect its environment variables to Supabase to activate sign-in and live company data.</p>
          <div className="notice">
            <strong>Configuration required</strong>
            <span>Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in Vercel → Project Settings → Environment Variables, then redeploy.</span>
          </div>
          <p className="small">Supabase project: iwfgtthjrppkagaopxtv</p>
        </section>
      </main>
    );
  }

  if (loading) {
    return <main className="center-screen"><div className="loader" /><p>Loading COLLECTA…</p></main>;
  }

  if (!userEmail) {
    return (
      <main className="setup-screen">
        <section className="setup-card">
          <div className="brand-mark">C</div>
          <p className="eyebrow">FOOD COLLECTION MANAGEMENT</p>
          <h1>COLLECTA</h1>
          <p className="muted">One shared workspace for your collection team.</p>
          <button className="primary-button full-button" onClick={signIn}>Continue with Google</button>
          {error && <p className="error">{error}</p>}
          <p className="small">Secure sign-in · Korean / English</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark small-mark">C</div><span>COLLECTA</span></div>
        <div className="account"><span className="account-email">{userEmail}</span><button className="text-button" onClick={signOut}>Sign out</button></div>
      </header>

      <section className="content">
        <div className="welcome-row">
          <div><p className="eyebrow">COLLECTION WORKSPACE</p><h1>Company list</h1><p className="muted">공통 거래처 목록 · Shared company directory</p></div>
          <span className="role-pill">{profile?.role ?? "pending"} {profile?.is_active === false ? "· inactive" : ""}</span>
        </div>

        {profile?.is_active === false && <div className="notice warning"><strong>Account inactive</strong><span>Please contact the COLLECTA administrator to activate your account.</span></div>}
        {error && <div className="notice warning">{error}</div>}

        <div className="stats-grid">
          <article className="stat-card"><span>Active companies</span><strong>{companies.length}</strong></article>
          <article className="stat-card"><span>Signed-in account</span><strong className="stat-status">Connected</strong></article>
        </div>

        <section className="panel">
          <div className="panel-heading"><div><h2>Companies</h2><p className="muted">Search by name, address or phone number.</p></div><span className="count">{filteredCompanies.length}</span></div>
          <input className="search-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search companies / 업체 검색…" />
          {filteredCompanies.length === 0 ? (
            <div className="empty-state"><div className="empty-icon">⌕</div><strong>{companies.length === 0 ? "No companies yet" : "No matching companies"}</strong><p>{companies.length === 0 ? "Companies added by the administrator will appear here." : "Try another search term."}</p></div>
          ) : (
            <div className="company-list">
              {filteredCompanies.map((company) => (
                <article className="company-row" key={company.id}>
                  <div className="company-avatar">{company.name_ko.slice(0, 1)}</div>
                  <div className="company-info"><strong>{company.name_ko}</strong>{company.name_en && <span>{company.name_en}</span>}<small>{company.address}</small>{company.phone && <small>{company.phone}</small>}</div>
                  <span className="active-dot" title="Active" />
                </article>
              ))}
            </div>
          )}
        </section>
        <footer>COLLECTA · Food collection operations · v0.1.0</footer>
      </section>
    </main>
  );
}
