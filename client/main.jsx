import LoginGate from "./LoginGate.jsx";
﻿import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const basis = "Employment on the grounds of an employment contract or another contract exercising workplace rights";
const tabs = {
  home: "Home page",
  submission: "Submission of request / Update request",
  requests: "My requests",
  delivery: "eDelivery"
};

function currentPage() {
  const key = location.hash.slice(1);
  return Object.hasOwn(tabs, key) ? key : "home";
}

async function api(options = {}) {
  const response = await fetch("/api/requests", options);
  if (response.status === 401) window.dispatchEvent(new Event("visa-session-expired"));
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function Field({ label, children }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function DeleteRequestButton({ id, name, onDeleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (busy || !window.confirm("Permanently delete the request for " + name + "?")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/requests/" + encodeURIComponent(id), {
        method: "DELETE"
      });
      if (!response.ok) {
        if (response.status === 401) window.dispatchEvent(new Event("visa-session-expired"));
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not delete this request. Please try again.");
      }
      onDeleted(id);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return <>
    <button type="button" disabled={busy} onClick={remove}
      aria-label={"Delete request for " + name}
      style={{ marginLeft: 10, background: "#a32d35" }}>
      {busy ? "Deleting..." : "Delete"}
    </button>
    {error && <p role="alert">{error}</p>}
  </>;
}

function RequestCard({ record, onDeleted }) {
  const [expanded, setExpanded] = useState(true);
  return <section>
    <dl className="summary">
      <Field label="Submitted ID">{record.id}</Field>
      <Field label="Closer request basis">{basis}</Field>
      <Field label="Total number of individual request">{record.total}</Field>
      <Field label="Date and time">{record.date}</Field>
      <Field label="Submitted by">{record.company}</Field>
    </dl>
    <button type="button" className="insight" aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}>Insight into the request</button>
    {onDeleted && <DeleteRequestButton id={record.id} name={record.people[0][2]} onDeleted={onDeleted}/>} 
    {expanded && record.people.map(([id, visa, name, status]) =>
      <dl className="person" key={id}>
        <Field label="Submitted request ID">{id}</Field>
        <Field label="Visa request ID">{visa}</Field>
        <Field label="First and last name">{name}</Field>
        <Field label="Status"><span className={status === "Request approved" ? "approved" : "saved"}>{status}</span></Field>
      </dl>
    )}
  </section>;
}

function MyRequests() {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api({ signal: controller.signal }).then(setRecords).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [attempt]);

  if (error) return <section role="alert">{error} <button onClick={() => setAttempt(attempt + 1)}>Retry</button></section>;
  if (!records) return <section>Loading requests…</section>;
  if (!records.length) return <section>You have no submitted request for residence</section>;
  function removeFromList(id) {
    setRecords(previous => previous.filter(row => row._id !== id));
  }
  return records.map(row => <RequestCard key={row._id} onDeleted={removeFromList} record={{
    id: row._id, company: row.company, total: 1,
    date: new Date(row.createdAt).toLocaleString(),
    people: [[row._id, "—", row.applicant, "Saved"]]
  }}/>);
}

function CompanyForm() {
  const dialog = useRef(null);
  const [company, setCompany] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function start(event) {
    event.preventDefault();
    setCompany(Object.fromEntries(new FormData(event.currentTarget)));
    setError("");
    dialog.current.showModal();
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const applicant = new FormData(event.currentTarget).get("applicant").trim();
    if (!applicant) { setError("Enter the applicant's name."); return; }
    setBusy(true);
    setError("");
    try {
      await api({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...company, applicant })
      });
      dialog.current.close();
      location.hash = "requests";
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section>
      <form className="company" onSubmit={start}>
        <label>Company Name<input name="company" required maxLength={200}/></label>
        <label>Registration number<input name="registration" required maxLength={200}/></label>
        <label>TIN<input name="tin" required maxLength={200}/></label>
        <div><span className="label">New Visa D Application</span><button>Start</button></div>
      </form>
    </section>
    <dialog ref={dialog} onCancel={event => { if (busy) event.preventDefault(); }}>
      <form onSubmit={save}>
        <h2>New Visa D Application</h2>
        <p>{company.company}</p>
        <label>First and last name<input name="applicant" autoFocus required maxLength={200}/></label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button disabled={busy}>{busy ? "Saving…" : "Save request"}</button>
          <button type="button" disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
        </div>
      </form>
    </dialog>
  </>;
}

function App({ logoutButton }) {
  const [page, setPage] = useState(currentPage);
  useEffect(() => {
    function navigate() { setPage(currentPage()); }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  return <>
    <header><strong><b>CC</b> Computer Corner</strong>{logoutButton}</header>
    <nav aria-label="Main navigation">{Object.entries(tabs).map(([key, label]) =>
      <a key={key} href={"#" + key} aria-current={page === key ? "page" : undefined}>{label}</a>
    )}</nav>
    <main>
      <h1>{page === "requests" ? "List of requests sent to date" : page === "delivery" ? "eDelivery" : tabs.submission}</h1>
      {page === "requests" ? <MyRequests/> : page === "delivery" ? <section>No deliveries</section> :
        <CompanyForm/>}
    </main>
    <footer><strong>Computer Corner</strong><button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Top of the page ↑</button></footer>
  </>;
}

createRoot(document.getElementById("root")).render(<LoginGate><App/></LoginGate>);
