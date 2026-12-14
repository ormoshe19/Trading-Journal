
import React, { useEffect, useState } from "react";
import "./App.css";
import Dashboard from "./components/Dashboard";
import Trades from "./components/Trades";
import Calendar from "./components/Calendar";
import AIDashboard from "./components/AIDashboard";
import Analytics from "./components/Analytics";

import { auth } from "./firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "firebase/auth";

import { db } from "./firebase";
import { doc, setDoc, getDoc } from "firebase/firestore";

import Welcome from "./components/Welcome";

function App() {
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem("activeTab") || "dashboard";
  });

const [showWelcome, setShowWelcome] = useState(true);

  const [journals, setJournals] = useState(() => {
    const saved = localStorage.getItem("journals");
    return saved
      ? JSON.parse(saved)
      : [{ id: "main", name: "Main Journal", startingBalance: 50000 }];
  });

  const [activeJournal, setActiveJournal] = useState(() => {
    return localStorage.getItem("activeJournal") || "main";
  });

  const [trades, setTrades] = useState(() => {
    const saved = localStorage.getItem("trades");
    return saved ? JSON.parse(saved) : [];
  });

const currentJournal = journals.find(j => j.id === activeJournal);
const startingBalance = currentJournal?.startingBalance ?? 50000;

const [email, setEmail] = useState("");
const [password, setPassword] = useState("");
const [user, setUser] = useState(null);

const [authMode, setAuthMode] = useState("login");
const [confirmPassword, setConfirmPassword] = useState("");

const [cloudLoaded, setCloudLoaded] = useState(false);

useEffect(() => {
  if (!user) return;

  const loadCloudData = async () => {
    const snap = await getDoc(doc(db, "users", user.uid));

    if (snap.exists()) {
      const data = snap.data();

      setTrades(data.trades || []);
      setJournals(data.journals || [{ id: "main", name: "Main Journal" }]);
      setActiveJournal(data.activeJournal || "main");
      setActiveTab(data.activeTab || "dashboard");
      setJournals(prev =>
  prev.map(j =>
    j.id === (data.activeJournal || activeJournal)
      ? { ...j, startingBalance: Number(data.startingBalance || j.startingBalance || 50000) }
      : j
  )
);

      localStorage.setItem("trades", JSON.stringify(data.trades || []));
    }

    setCloudLoaded(true);
  };

  loadCloudData();
}, [user]);

useEffect(() => {
  localStorage.setItem("trades", JSON.stringify(trades));

  if (!user || !cloudLoaded) return;

  const tradesForCloud = trades.map((trade) => ({
    ...trade,
    imageData: [],
  }));

  setDoc(
    doc(db, "users", user.uid),
    {
      trades: tradesForCloud,
      journals,
      activeJournal,
      activeTab,
      startingBalance,
    },
    { merge: true }
  );
}, [trades, journals, activeJournal, activeTab, startingBalance, user]);

  useEffect(() => {
    localStorage.setItem("startingBalance", String(startingBalance || 0));
  }, [startingBalance]);

  useEffect(() => {
    localStorage.setItem("activeTab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem("journals", JSON.stringify(journals));
  }, [journals]);

  useEffect(() => {
    localStorage.setItem("activeJournal", activeJournal);
  }, [activeJournal]);

useEffect(() => {
  const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
    setUser(currentUser);

    if (!currentUser) {
      setCloudLoaded(false);
      return;
    }

    const userDocRef = doc(db, "users", currentUser.uid);
    const userSnap = await getDoc(userDocRef);

    if (userSnap.exists()) {
      const data = userSnap.data();

      setTrades(Array.isArray(data.trades) ? data.trades : []);
      setJournals(
        Array.isArray(data.journals) && data.journals.length > 0
          ? data.journals
          : [{ id: "main", name: "Main Journal" }]
      );
      setActiveJournal(data.activeJournal || "main");
      setActiveTab(data.activeTab || "dashboard");
      setJournals((prev) =>
  prev.map((j) =>
    j.id === (data.activeJournal || activeJournal)
      ? {
          ...j,
          startingBalance: Number(data.startingBalance || j.startingBalance || 50000),
        }
      : j
  )
);
    }

    setCloudLoaded(true);
  });

  return () => unsubscribe();
}, []);

  const filteredTrades = trades.filter((trade) => {
    return (trade.journalId || "main") === activeJournal;
  });

  const activeJournalName =
    journals.find((j) => j.id === activeJournal)?.name || "Main Journal";

const handleRegister = async () => {
  try {
    await createUserWithEmailAndPassword(auth, email, password);

    alert("User created!");
  } catch (err) {
    alert(err.message);
  }
};

const handleLogin = async () => {
  try {
    await signInWithEmailAndPassword(auth, email, password);
    alert("Logged in!");
  } catch (err) {
    alert(err.message);
  }
};

const handleLogout = async () => {
  try {
    await signOut(auth);
  } catch (err) {
    alert(err.message);
  }
};

  const handleExportBackup = () => {
    const backupData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      trades,
      journals,
      activeJournal,
      activeTab,
      startingBalance,
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], {
      type: "application/json",
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trading-journal-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);

        if (!parsed || typeof parsed !== "object") {
          alert("Backup file is invalid.");
          return;
        }

        setTrades(Array.isArray(parsed.trades) ? parsed.trades : []);
        setJournals(
          Array.isArray(parsed.journals) && parsed.journals.length > 0
            ? parsed.journals
            : [{ id: "main", name: "Main Journal" }]
        );
        setActiveJournal(parsed.activeJournal || "main");
        setActiveTab(parsed.activeTab || "dashboard");
        setJournals(prev =>
  prev.map(j =>
    j.id === (parsed.activeJournal || activeJournal)
      ? { ...j, startingBalance: Number(parsed.startingBalance || j.startingBalance || 50000) }
      : j
  )
);

        alert("Backup imported successfully.");
      } catch (error) {
        alert("Import failed. Please choose a valid backup JSON file.");
      }
    };

    reader.readAsText(file);
    event.target.value = "";
  };

  const handleRenameJournal = (journalId) => {
    const journal = journals.find((j) => j.id === journalId);
    if (!journal) return;

    const nextName = prompt("New journal name:", journal.name);
    if (!nextName || !nextName.trim()) return;

    setJournals((prev) =>
      prev.map((j) =>
        j.id === journalId ? { ...j, name: nextName.trim() } : j
      )
    );
  };

  const handleDeleteJournal = (journalId) => {
    if (journalId === "main") {
      alert("Main Journal cannot be deleted.");
      return;
    }

    const journal = journals.find((j) => j.id === journalId);
    if (!journal) return;

    const journalTradesCount = trades.filter(
      (t) => (t.journalId || "main") === journalId
    ).length;

    const confirmDelete = window.confirm(
      `Delete "${journal.name}"?\n\nThis journal has ${journalTradesCount} trades.\nThe trades will move to Main Journal.`
    );

    if (!confirmDelete) return;

    setJournals((prev) => prev.filter((j) => j.id !== journalId));

    setTrades((prev) =>
      prev.map((trade) =>
        (trade.journalId || "main") === journalId
          ? { ...trade, journalId: "main" }
          : trade
      )
    );

    if (activeJournal === journalId) {
      setActiveJournal("main");
    }
  };

  const handleDuplicateJournal = (journalId) => {
    const journal = journals.find((j) => j.id === journalId);
    if (!journal) return;

    const newJournal = {
      id: Date.now().toString(),
      name: `${journal.name} Copy`,
    };

    const tradesToDuplicate = trades
      .filter((t) => (t.journalId || "main") === journalId)
      .map((trade) => ({
        ...trade,
        id: `${Date.now()}-${Math.random()}`,
        journalId: newJournal.id,
        createdAt: new Date().toISOString(),
      }));

    setJournals((prev) => [...prev, newJournal]);
    setTrades((prev) => [...tradesToDuplicate, ...prev]);
    setActiveJournal(newJournal.id);
  };

if (showWelcome && !user) {
  return <Welcome onStart={() => setShowWelcome(false)} />;
}

if (!user) {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background:
          "radial-gradient(circle at 20% 10%, rgba(34,197,94,0.22), transparent 32%), linear-gradient(135deg, #020617, #0f172a)",
        color: "white",
        fontFamily: "Inter, Arial, sans-serif",
        padding: "24px",
        position: "relative",
      }}
    >
      <div
        onClick={() => setShowWelcome(true)}
        style={{
          position: "absolute",
          top: "24px",
          left: "24px",
          width: "42px",
          height: "42px",
          borderRadius: "50%",
          background: "rgba(15,23,42,0.7)",
          border: "1px solid rgba(148,163,184,0.2)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          backdropFilter: "blur(10px)",
          transition: "0.2s ease",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(30,41,59,0.9)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(15,23,42,0.7)";
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M15 18L9 12L15 6"
            stroke="#e2e8f0"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div
        style={{
          width: "100%",
          maxWidth: "430px",
          padding: "34px",
          borderRadius: "26px",
          background: "rgba(15,23,42,0.82)",
          border: "1px solid rgba(148,163,184,0.18)",
          boxShadow: "0 30px 90px rgba(0,0,0,0.45)",
        }}
      >
        <div
  style={{
    fontWeight: 900,
    fontSize: "20px",
    letterSpacing: "-0.04em",
    background: "linear-gradient(90deg, #ffffff, #a7f3d0, #22c55e)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    textShadow: "0 0 12px rgba(167,243,208,0.25)",
    marginBottom: "8px",
  }}
>
  EdgeJournal
</div>

        <h1 style={{ margin: "10px 0 8px", fontSize: "34px" }}>
  {authMode === "login" ? "Build Your Edge" : "Create Your Account"}
</h1>

        <p style={{ color: "#94a3b8", marginBottom: "26px" }}>
          Login or create an account to continue.
        </p>

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "15px 16px",
            borderRadius: "14px",
            border: "1px solid rgba(148,163,184,0.22)",
            background: "rgba(2,6,23,0.7)",
            color: "white",
            outline: "none",
            marginBottom: "12px",
            fontSize: "15px",
          }}
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "15px 16px",
            borderRadius: "14px",
            border: "1px solid rgba(148,163,184,0.22)",
            background: "rgba(2,6,23,0.7)",
            color: "white",
            outline: "none",
            marginBottom: "18px",
            fontSize: "15px",
          }}
        />

{authMode === "register" && (
  <input
    type="password"
    placeholder="Confirm Password"
    value={confirmPassword}
    onChange={(e) => setConfirmPassword(e.target.value)}
    style={{
      width: "100%",
      boxSizing: "border-box",
      padding: "15px 16px",
      borderRadius: "14px",
      border: "1px solid rgba(148,163,184,0.22)",
      background: "rgba(2,6,23,0.7)",
      color: "white",
      outline: "none",
      marginBottom: "18px",
      fontSize: "15px",
    }}
  />
)}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <button
            onClick={() => {
  if (authMode === "register") {
    setAuthMode("login");
    return;
  }

  handleLogin();
}}
            style={{
              padding: "14px",
              borderRadius: "14px",
              border: "none",
              background: "linear-gradient(135deg, #22c55e, #16a34a)",
              color: "#03140a",
              fontWeight: 1000,
              cursor: "pointer",
            }}
          >
            {authMode === "login" ? "Login" : "Back to Login"}
          </button>

          <button
  onClick={() => {
    if (authMode === "login") {
      setAuthMode("register");
      return;
    }

    if (password !== confirmPassword) {
      alert("Passwords do not match");
      return;
    }

    handleRegister();
  }}

  onMouseEnter={(e) => {
    e.target.style.background = "rgba(30,41,59,0.95)";
    e.target.style.transform = "translateY(-1px)";
    e.target.style.boxShadow = "0 8px 25px rgba(0,0,0,0.35)";
  }}

  onMouseLeave={(e) => {
    e.target.style.background = "rgba(15,23,42,0.75)";
    e.target.style.transform = "translateY(0)";
    e.target.style.boxShadow = "none";
  }}

  style={{
    padding: "14px",
    borderRadius: "14px",
    border: "1px solid rgba(148,163,184,0.3)",
    background: "rgba(15,23,42,0.75)",
    color: "#e2e8f0",
    fontWeight: 1000,
    cursor: "pointer",
    transition: "all 0.2s ease",
  }}
>
  {authMode === "login" ? "Register" : "Create Account"}
</button>
        </div>
      </div>
    </div>
  );
}

  return (
<div className="ej-shell">
      <aside className="ej-sidebar">
        <div className="ej-brand"><span aria-hidden="true">↗</span>EdgeJournal</div>
        <nav aria-label="Main navigation" className="ej-nav">
          {[
            ["dashboard", "Dashboard", "⌁"],
            ["trades", "Trades", "↗"],
            ["analytics", "Analytics", "◈"],
            ["calendar", "Calendar", "◷"],
            ["ai", "AI Analytics", "✦"],
          ].map(([tab, label, icon]) => (
            <button key={tab} type="button" aria-current={activeTab === tab ? "page" : undefined} onClick={() => setActiveTab(tab)}>
              <span aria-hidden="true">{icon}</span>{label}
            </button>
          ))}
        </nav>
        <section className="ej-journals" aria-label="Journals">
          <h2>Journals</h2>
          {journals.map((journal) => (
            <div className="ej-journal-row" key={journal.id}>
              <button type="button" className="ej-journal-name" onClick={() => setActiveJournal(journal.id)} title={journal.name}
                aria-pressed={journal.id === activeJournal}>{journal.name}</button>
              <button type="button" onClick={() => handleRenameJournal(journal.id)} aria-label="Rename journal" title="Rename journal">✎</button>
              <button type="button" onClick={() => handleDuplicateJournal(journal.id)} aria-label="Duplicate journal" title="Duplicate journal">⧉</button>
              <button type="button" onClick={() => handleDeleteJournal(journal.id)} disabled={journal.id === "main"} aria-label="Delete journal" title="Delete journal">×</button>
            </div>
          ))}
          <button type="button" className="ej-add-journal" onClick={() => {
            const name = prompt("Journal name?");
            if (!name?.trim()) return;
            const journal = { id: Date.now().toString(), name: name.trim() };
            setJournals((previous) => [...previous, journal]);
            setActiveJournal(journal.id);
          }}>+ Add journal</button>
        </section>
        <details className="ej-backups">
          <summary>Backup</summary>
          <button type="button" onClick={handleExportBackup}>Export backup</button>
          <label>Import backup <input type="file" accept="application/json" onChange={handleImportBackup} /></label>
        </details>
      </aside>
      <main className="ej-main">
        <header className="ej-account-bar">
          <span className="ej-current-journal" title={activeJournalName}>{activeJournalName}</span>
          <div><span className="ej-account-email" title={user?.email}>{user?.email}</span>
            <button type="button" onClick={handleLogout}>Logout</button></div>
        </header>

        {activeTab === "dashboard" && (
          <>
            <Dashboard
  key={activeJournal}
  trades={filteredTrades}
  startingBalance={startingBalance}
  setJournals={setJournals}
  activeJournal={activeJournal}
  onLogTrade={() => setActiveTab("trades")}
/>
            <div style={{ marginTop: "24px" }}>
              <AIDashboard trades={filteredTrades} />
            </div>
          </>
        )}

        {activeTab === "trades" && (
          <Trades
            trades={filteredTrades}
            setTrades={setTrades}
            startingBalance={startingBalance}
            activeJournal={activeJournal}
          />
        )}

        {activeTab === "analytics" && (
  <Analytics key={activeJournal} trades={filteredTrades} startingBalance={startingBalance} />
)}

        {activeTab === "calendar" && <Calendar trades={filteredTrades} />}

        {activeTab === "ai" && <AIDashboard trades={filteredTrades} />}
      </main>
    </div>
  );
}

export default App;
