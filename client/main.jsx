import VisaWorkspace from "./VisaWorkspace.jsx";
import LoginGate from "./LoginGate.jsx";
﻿import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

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
      {page === "requests" ? <VisaWorkspace showForm={false}/> : page === "delivery" ? <section>No deliveries</section> :
        <VisaWorkspace/>}
    </main>
    <footer><strong>Computer Corner</strong><button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Top of the page ↑</button></footer>
  </>;
}

createRoot(document.getElementById("root")).render(<LoginGate><App/></LoginGate>);
