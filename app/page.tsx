"use client";

/**
 * LendLoop — neighborhood tool-lending board.
 *
 * Two modes:
 *  - Real mode: Clerk auth + Convex backend (convex/*.ts). Role-based access
 *    is enforced inside Convex functions; this UI only mirrors those rules.
 *  - Demo mode (no keys): seeded in-memory data + demo users, clearly
 *    labelled, so the app runs with zero accounts for review.
 */
import { useMemo, useState } from "react";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { clerkEnabled, convexEnabled } from "@/components/ConvexClientProvider";
import { DEMO_USERS, SEED_REQUESTS, SEED_TOOLS } from "@/lib/seed";
import {
  CATEGORIES,
  type BorrowRequest,
  type Category,
  type Condition,
  type DemoUser,
  type Tool,
} from "@/lib/types";

type View = "public" | "browse" | "mine" | "my-requests" | "incoming" | "admin";

const uid = () => Math.random().toString(36).slice(2, 10);

export default function Home() {
  const demoMode = !clerkEnabled || !convexEnabled;
  const [tools, setTools] = useState<Tool[]>(SEED_TOOLS);
  const [requests, setRequests] = useState<BorrowRequest[]>(SEED_REQUESTS);
  const [users, setUsers] = useState<DemoUser[]>(DEMO_USERS);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [view, setView] = useState<View>("public");
  const [category, setCategory] = useState<Category | "all">("all");

  const me = users.find((u) => u.id === currentUserId) ?? null;
  const userName = (id: string) => users.find((u) => u.id === id)?.name ?? "Neighbour";
  const toolById = (id: string) => tools.find((t) => t.id === id);

  const visibleTools = useMemo(
    () => tools.filter((t) => category === "all" || t.category === category),
    [tools, category],
  );

  // --- actions (each mirrors a Convex mutation + its server-side rule) ---
  function addTool(form: FormData) {
    if (!me) return;
    setTools((prev) => [
      ...prev,
      {
        id: uid(), ownerId: me.id,
        name: String(form.get("name")),
        category: String(form.get("category")) as Category,
        condition: String(form.get("condition")) as Condition,
        description: String(form.get("description")),
        available: true,
      },
    ]);
    setView("mine");
  }

  function deleteTool(tool: Tool) {
    // Convex rule: owner or admin only.
    if (!me || (me.role !== "admin" && tool.ownerId !== me.id)) return;
    setTools((prev) => prev.filter((t) => t.id !== tool.id));
    setRequests((prev) => prev.filter((r) => r.toolId !== tool.id));
  }

  function requestBorrow(tool: Tool, form: FormData) {
    if (!me || tool.ownerId === me.id) return;
    setRequests((prev) => [
      ...prev,
      {
        id: uid(), toolId: tool.id, borrowerId: me.id,
        startDate: String(form.get("startDate")),
        endDate: String(form.get("endDate")),
        status: "pending",
        lastAutomationEvent: "Owner notified via n8n (demo: logged mock)",
      },
    ]);
    setView("my-requests");
  }

  function decide(req: BorrowRequest, approve: boolean) {
    const tool = toolById(req.toolId);
    // Convex rule: only the tool owner may approve/decline.
    if (!me || !tool || tool.ownerId !== me.id) return;
    setRequests((prev) =>
      prev.map((r) =>
        r.id === req.id
          ? { ...r, status: approve ? "approved" : "declined",
              lastAutomationEvent: `Borrower notified via n8n (demo: logged mock)` }
          : r,
      ),
    );
    if (approve) {
      setTools((prev) => prev.map((t) => (t.id === tool.id ? { ...t, available: false } : t)));
    }
  }

  function markReturned(req: BorrowRequest) {
    const tool = toolById(req.toolId);
    if (!me || !tool || (tool.ownerId !== me.id && req.borrowerId !== me.id)) return;
    setRequests((prev) =>
      prev.map((r) => (r.id === req.id ? { ...r, status: "returned" } : r)),
    );
    setTools((prev) => prev.map((t) => (t.id === tool.id ? { ...t, available: true } : t)));
  }

  function toggleTrusted(userId: string) {
    if (me?.role !== "admin") return;
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, trustedLender: !u.trustedLender } : u)),
    );
  }

  const incoming = requests.filter((r) => toolById(r.toolId)?.ownerId === me?.id);
  const myRequests = requests.filter((r) => r.borrowerId === me?.id);
  const myListings = tools.filter((t) => t.ownerId === me?.id);

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <div className="logo">Lend<span>Loop</span></div>
          <div className="tagline">Borrow what you need. Lend what you don&apos;t.</div>
        </div>
        <div className="row">
          {clerkEnabled ? (
            <ClerkAuthControls />
          ) : me ? (
            <>
              <span className="meta">
                {me.name} · {me.role}
                {me.trustedLender && <> · <span className="badge trusted">Trusted Lender</span></>}
              </span>
              <button className="btn secondary" onClick={() => { setCurrentUserId(null); setView("public"); }}>
                Sign out (demo)
              </button>
            </>
          ) : (
            <div className="row">
              <span className="meta">Sign in to lend or borrow (demo):</span>
              {users.map((u) => (
                <button key={u.id} className="btn secondary"
                  onClick={() => { setCurrentUserId(u.id); setView("browse"); }}>
                  {u.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {demoMode && (
        <div className="demo-banner">
          <strong>Demo mode:</strong> no Clerk/Convex keys configured, so this is
          seeded demo data with demo users. Add keys (see README) for real
          Clerk auth + Convex backend. The public list below still shows
          name + category only — no owner details, by design.
        </div>
      )}

      {!me && (
        <section>
          <h2>Available in the neighbourhood</h2>
          <p className="meta">Read-only public list. Sign in to lend or borrow.</p>
          <div className="grid">
            {tools.filter((t) => t.available).map((t) => (
              <div className="card" key={t.id}>
                <h3>{t.name}</h3>
                <span className="badge">{t.category}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {me && (
        <>
          <nav className="tabs">
            {(
              [
                ["browse", "Browse tools"],
                ["mine", "My listings"],
                ["my-requests", "My requests"],
                ["incoming", `Incoming requests${incoming.filter((r) => r.status === "pending").length ? ` (${incoming.filter((r) => r.status === "pending").length})` : ""}`],
                ...(me.role === "admin" ? [["admin", "Admin"] as const] : []),
              ] as [View, string][]
            ).map(([v, label]) => (
              <button key={v} className={`tab ${view === v ? "active" : ""}`} onClick={() => setView(v)}>
                {label}
              </button>
            ))}
          </nav>

          {view === "browse" && (
            <section>
              <div className="row" style={{ marginBottom: 14 }}>
                <label htmlFor="cat" style={{ margin: 0 }}>Category</label>
                <select id="cat" style={{ width: 200 }} value={category}
                  onChange={(e) => setCategory(e.target.value as Category | "all")}>
                  <option value="all">All categories</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="grid">
                {visibleTools.map((t) => {
                  const owner = users.find((u) => u.id === t.ownerId);
                  return (
                    <div className="card" key={t.id}>
                      <h3>{t.name}</h3>
                      <div className="row">
                        <span className="badge">{t.category}</span>
                        <span className={`badge ${t.available ? "" : "off"}`}>
                          {t.available ? "Available" : "On loan"}
                        </span>
                        {owner?.trustedLender && <span className="badge trusted">Trusted Lender</span>}
                      </div>
                      <p className="meta">Condition: {t.condition}</p>
                      <p>{t.description}</p>
                      {t.ownerId !== me.id && t.available && (
                        <form action={(fd) => requestBorrow(t, fd)}>
                          <div className="row">
                            <input type="date" name="startDate" required aria-label="Start date" />
                            <input type="date" name="endDate" required aria-label="End date" />
                          </div>
                          <button className="btn" style={{ marginTop: 10 }}>Request to borrow</button>
                        </form>
                      )}
                      {t.ownerId === me.id && <p className="meta">Your listing</p>}
                    </div>
                  );
                })}
              </div>
              {visibleTools.length === 0 && <p className="empty">No tools in this category yet.</p>}
            </section>
          )}

          {view === "mine" && (
            <section>
              <h2>My listings</h2>
              <div className="grid">
                {myListings.map((t) => (
                  <div className="card" key={t.id}>
                    <h3>{t.name}</h3>
                    <p className="meta">{t.category} · {t.condition} · {t.available ? "Available" : "On loan"}</p>
                    <p>{t.description}</p>
                    <button className="btn danger" onClick={() => deleteTool(t)}>Remove listing</button>
                  </div>
                ))}
              </div>
              {myListings.length === 0 && <p className="empty">You haven&apos;t listed anything yet.</p>}
              <h3 style={{ marginTop: 28 }}>List a tool</h3>
              <form className="panel" action={addTool}>
                <label>Name</label>
                <input name="name" required placeholder="e.g. Cordless drill" />
                <label>Category</label>
                <select name="category">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                <label>Condition</label>
                <select name="condition">
                  {["like new", "good", "fair", "well used"].map((c) => <option key={c}>{c}</option>)}
                </select>
                <label>Short description</label>
                <textarea name="description" required rows={3} />
                <button className="btn" style={{ marginTop: 14 }}>List tool</button>
              </form>
            </section>
          )}

          {view === "my-requests" && (
            <RequestList title="My requests" requests={myRequests} empty="No borrow requests yet."
              toolById={toolById} userName={userName} me={me}
              onReturned={markReturned} />
          )}

          {view === "incoming" && (
            <RequestList title="Incoming requests" requests={incoming}
              empty="No one has requested your tools yet."
              toolById={toolById} userName={userName} me={me}
              onDecide={decide} onReturned={markReturned} showBorrower />
          )}

          {view === "admin" && me.role === "admin" && (
            <section>
              <h2>Admin — all listings &amp; loans</h2>
              <div className="grid">
                {tools.map((t) => (
                  <div className="card" key={t.id}>
                    <h3>{t.name}</h3>
                    <p className="meta">{t.category} · owner: {userName(t.ownerId)} · {t.available ? "Available" : "On loan"}</p>
                    <div className="row">
                      <button className="btn danger" onClick={() => deleteTool(t)}>Remove listing</button>
                      <button className="btn secondary" onClick={() => toggleTrusted(t.ownerId)}>
                        {users.find((u) => u.id === t.ownerId)?.trustedLender
                          ? "Unmark Trusted Lender" : "Mark Trusted Lender"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <h3 style={{ marginTop: 28 }}>All loans / requests</h3>
              <RequestList title="" requests={requests} empty="No requests."
                toolById={toolById} userName={userName} me={me} showBorrower />
            </section>
          )}
        </>
      )}
    </main>
  );
}

function ClerkAuthControls() {
  const { isSignedIn } = useUser();
  if (!isSignedIn) {
    return (
      <SignInButton mode="modal">
        <button className="btn">Sign in to lend or borrow</button>
      </SignInButton>
    );
  }
  return <UserButton />;
}

function RequestList(props: {
  title: string;
  requests: BorrowRequest[];
  empty: string;
  toolById: (id: string) => Tool | undefined;
  userName: (id: string) => string;
  me: DemoUser;
  showBorrower?: boolean;
  onDecide?: (r: BorrowRequest, approve: boolean) => void;
  onReturned?: (r: BorrowRequest) => void;
}) {
  const { title, requests, empty, toolById, userName, onDecide, onReturned, showBorrower } = props;
  return (
    <section>
      {title && <h2>{title}</h2>}
      <div className="grid">
        {requests.map((r) => {
          const tool = toolById(r.toolId);
          return (
            <div className="card" key={r.id}>
              <h3>{tool?.name ?? "Tool"}</h3>
              <p className="meta">
                {r.startDate} → {r.endDate}
                {showBorrower && <> · borrower: {userName(r.borrowerId)}</>}
              </p>
              <p className={`status ${r.status}`}>{r.status}</p>
              {r.lastAutomationEvent && (
                <p className="automation">🤖 {r.lastAutomationEvent}</p>
              )}
              <div className="row">
                {onDecide && r.status === "pending" && (
                  <>
                    <button className="btn" onClick={() => onDecide(r, true)}>Approve</button>
                    <button className="btn secondary" onClick={() => onDecide(r, false)}>Decline</button>
                  </>
                )}
                {onReturned && (r.status === "approved" || r.status === "overdue") && (
                  <button className="btn secondary" onClick={() => onReturned(r)}>Mark returned</button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {requests.length === 0 && <p className="empty">{empty}</p>}
    </section>
  );
}
