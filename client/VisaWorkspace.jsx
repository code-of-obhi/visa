import React, { useEffect, useRef, useState } from "react";

const basis = "Employment on the grounds of an employment contract or another contract exercising workplace rights";

async function requestApi(path = "", options = {}) {
  const response = await fetch("/api/requests" + path, {
    cache: "no-store",
    ...options
  });

  if (response.status === 401) {
    window.dispatchEvent(new Event("visa-session-expired"));
    throw new Error("Please log in again.");
  }

  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || "The request could not be completed.");
  }

  return response.status === 204 ? null : response.json();
}

function Detail({ label, children }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

function ApplicantRow({ row, onUpdate, onDelete }) {
  const [name, setName] = useState(row.applicant || "");
  const [submittedId, setSubmittedId] = useState(row.submittedRequestId || "");
  const [visaId, setVisaId] = useState(row.visaRequestId || "");
  const formId = "applicant-edit-" + row._id;
  const changed = name.trim() !== (row.applicant || "") ||
    submittedId.trim() !== (row.submittedRequestId || "") ||
    visaId.trim() !== (row.visaRequestId || "");
  const [editing, setEditing] = useState(!row.applicant);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    const applicant = name.trim();
    if (!changed || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await requestApi("/" + row._id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(applicant !== (row.applicant || "") && { applicant }),
          ...(submittedId.trim() !== (row.submittedRequestId || "") && { submittedRequestId: submittedId.trim() }),
          ...(visaId.trim() !== (row.visaRequestId || "") && { visaRequestId: visaId.trim() })
        })
      });
      onUpdate(updated);
      setName(updated.applicant || "");
      setSubmittedId(updated.submittedRequestId || "");
      setVisaId(updated.visaRequestId || "");
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !window.confirm("Delete this request?")) return;
    setBusy(true);
    setError("");
    try {
      await requestApi("/" + row._id, { method: "DELETE" });
      onDelete(row._id);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return <div className="visa-applicant">
    <dl className="person">
      <Detail label="Submitted request ID">
        {editing ? <input form={formId} aria-label="Submitted request ID"
          type="text" value={submittedId} maxLength={100} disabled={busy}
          onChange={event => setSubmittedId(event.target.value)} />
          : (row.submittedRequestId || "—")}
      </Detail>
      <Detail label="Visa request ID">
        {editing ? <input form={formId} aria-label="Visa request ID"
          type="text" value={visaId} maxLength={100} disabled={busy}
          onChange={event => setVisaId(event.target.value)} />
          : (row.visaRequestId || "—")}
      </Detail>
      <Detail label="First and last name">
        {editing ? <form id={formId} onSubmit={save} className="visa-name-form">
          <input aria-label="First and last name" value={name} maxLength={200}
            onChange={event => setName(event.target.value)} disabled={busy} />
          <button disabled={busy || !changed}>Save</button>
        </form> : <button type="button" className="visa-name"
          title="Edit name and request IDs" onClick={() => setEditing(true)}>
          {row.applicant || "Edit"}
        </button>}
      </Detail>
      <Detail label="Status">
        <span className="visa-draft">{row.isDraft ? "Draft request" : "Saved"}</span>
      </Detail>
    </dl>
    <button type="button" className="visa-delete" disabled={busy} onClick={remove}>Delete</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}

function CompanyGroup({ rows, openSignal, onUpdate, onDelete }) {
  const [expanded, setExpanded] = useState(true);
  useEffect(() => { if (openSignal) setExpanded(true); }, [openSignal]);
  const first = rows[0];

  return <section>
    <dl className="summary">
      <Detail label="Submitted ID">{first._id}</Detail>
      <Detail label="Closer request basis">{basis}</Detail>
      <Detail label="Total number of individual request">{rows.length}</Detail>
      <Detail label="Date and time">{new Date(first.createdAt).toLocaleString()}</Detail>
      <Detail label="Submitted by">{first.company}</Detail>
    </dl>
    <button type="button" className="insight" aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}>Insight into the request</button>
    {expanded && rows.map(row => <ApplicantRow key={row._id} row={row}
      onUpdate={onUpdate} onDelete={onDelete}/>)}
  </section>;
}

export default function VisaWorkspace({ showForm = true }) {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [generation, setGeneration] = useState({});
  const starting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoaded(false);
    setError("");
    requestApi("", { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) {
          setRows(data);
          setLoaded(true);
        }
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [attempt]);

  function groupKey(row) {
    return JSON.stringify([row.registration.trim(), row.tin.trim()]);
  }

  async function start(event) {
    event.preventDefault();
    if (!loaded || starting.current) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    starting.current = true;
    setBusy(true);
    setError("");

    try {
      const created = await requestApi("/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      setRows(previous => [created, ...previous]);
      // Open the target company's details even if they were collapsed.
      const key = groupKey(created);
      setGeneration(previous => ({ ...previous, [key]: (previous[key] || 0) + 1 }));
    } catch (err) {
      setError(err.message);
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }

  const groups = new Map();
  for (const row of rows) {
    const key = groupKey(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  function updateRow(updated) {
    setRows(previous => previous.map(row => row._id === updated._id ? updated : row));
  }

  function deleteRow(id) {
    setRows(previous => previous.filter(row => row._id !== id));
  }

  return <>
    {showForm && <section>
      <form className="company visa-company" onSubmit={start}>
        <label>Company Name<input name="company" required maxLength={200}/></label>
        <label>Registration number<input name="registration" required maxLength={200}/></label>
        <label>TIN<input name="tin" required maxLength={200}/></label>
        <div><span className="label">New Visa D Application</span>
          <button disabled={!loaded || busy}>{busy ? "Adding..." : "Start"}</button>
        </div>
      </form>
    </section>}

    {error && <section role="alert">{error} {!loaded &&
      <button onClick={() => setAttempt(value => value + 1)}>Retry</button>}
    </section>}

    {!loaded && !error && <section>Loading requests…</section>}
    {loaded && !showForm && !rows.length && <section>You have no submitted request for residence</section>}

    {[...groups.entries()].map(([key, items]) => {
      const ordered = [...items].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a._id.localeCompare(b._id));
      return <CompanyGroup key={key} rows={ordered} openSignal={generation[key] || 0}
        onUpdate={updateRow} onDelete={deleteRow}/>;
    })}
  </>;
}
