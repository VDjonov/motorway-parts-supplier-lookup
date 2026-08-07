import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import motorwayLogo from "./assets/motorway-logo.png";

const baseSuppliers = {
  BRA01: "Component Distributors",
  QUA00: "Qualvecom",
  SOM00: "Somora",
  SER00: "Serfac",
  STR00: "Stronglines",
};

const commonGroups = ["BRAKE DISC", "BRAKE PADS", "WHEEL BEARING/HUB", "AXLE BUSH", "WINDOW REGULATOR", "WIPER MOTOR", "EUROPEAN OIL FILTER", "EUROPEAN AIR FILTER"];
const commonBrands = ["BLUEPRINT", "BOSCH", "FEBI", "GATES", "NGK", "SACHS", "VALEO", "METZGER"];
const PAGE_SIZE = 30;
const MAX_SUGGESTIONS = 8;

const readStored = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
};

function Icon({ name, size = 20 }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    reset: <><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v6h6"/></>,
    rows: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function FilterButton({ children, active, onClick, variant = "default" }) {
  return <button className={`filter-button ${active ? "active" : ""} ${variant}`} onClick={onClick}>{children}</button>;
}

function App() {
  const [catalogue, setCatalogue] = useState([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState(false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [brand, setBrand] = useState("");
  const [page, setPage] = useState(1);
  const [managerOpen, setManagerOpen] = useState(false);
  const [customSuppliers, setCustomSuppliers] = useState(() => readStored("motorway-custom-suppliers", []));
  const [customRecords, setCustomRecords] = useState(() => readStored("motorway-custom-records", []));
  const [supplierForm, setSupplierForm] = useState({ code: "", name: "" });
  const [recordForm, setRecordForm] = useState({ supplier: "", group: "", brand: "", partNumbers: "" });
  const [managerMessage, setManagerMessage] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const deferredQuery = useDeferredValue(query.trim().toUpperCase());
  const resultsRef = useRef(null);
  const searchWrapRef = useRef(null);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}catalogue.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => { setCatalogue(data); setCatalogueLoading(false); })
      .catch(() => { setCatalogueError(true); setCatalogueLoading(false); });
  }, []);

  const supplierMap = useMemo(() => ({ ...baseSuppliers, ...Object.fromEntries(customSuppliers.map((item) => [item.code, item.name])) }), [customSuppliers]);
  const allCatalogue = useMemo(() => {
    const rows = new Map(catalogue.map((item) => [`${item.group}\u0000${item.brand}`, { ...item, suppliers: [...item.suppliers], partNumbers: [...item.partNumbers] }]));
    customRecords.forEach((item) => {
      const key = `${item.group}\u0000${item.brand}`;
      const current = rows.get(key) || { group: item.group, brand: item.brand, suppliers: [], partNumbers: [] };
      if (!current.suppliers.includes(item.supplier)) current.suppliers.push(item.supplier);
      item.partNumbers.forEach((part) => { if (!current.partNumbers.includes(part)) current.partNumbers.push(part); });
      rows.set(key, current);
    });
    return [...rows.values()].sort((a, b) => a.group.localeCompare(b.group) || a.brand.localeCompare(b.brand));
  }, [catalogue, customRecords]);
  const groups = useMemo(() => [...new Set(allCatalogue.map((item) => item.group))].sort(), [allCatalogue]);
  const brands = useMemo(() => [...new Set(allCatalogue.map((item) => item.brand))].filter((item) => item !== "NOT SPECIFIED").sort(), [allCatalogue]);

  const suggestions = useMemo(() => {
    const trimmed = query.trim().toUpperCase();
    if (!trimmed) return [];
    const byRelevance = (a, b) => {
      const aStarts = a.value.startsWith(trimmed) ? 0 : 1;
      const bStarts = b.value.startsWith(trimmed) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.value.localeCompare(b.value);
    };
    const groupMatches = groups.filter((item) => item.includes(trimmed)).map((item) => ({ type: "Product group", value: item }));
    const brandMatches = brands.filter((item) => item.includes(trimmed)).map((item) => ({ type: "Brand", value: item }));
    return [...groupMatches, ...brandMatches].sort(byRelevance).slice(0, MAX_SUGGESTIONS);
  }, [query, groups, brands]);

  const results = useMemo(() => allCatalogue.filter((item) => {
    if (group && item.group !== group) return false;
    if (brand && item.brand !== brand) return false;
    if (!deferredQuery) return true;
    const supplierText = item.suppliers.flatMap((code) => [code, supplierMap[code]]).join(" ").toUpperCase();
    return item.group.includes(deferredQuery) || item.brand.includes(deferredQuery) || supplierText.includes(deferredQuery) || item.partNumbers.some((part) => part.toUpperCase().includes(deferredQuery));
  }), [allCatalogue, brand, deferredQuery, group, supplierMap]);

  useEffect(() => setPage(1), [brand, deferredQuery, group]);
  useEffect(() => setHighlightIndex(-1), [suggestions]);
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target)) setSuggestionsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const visibleRows = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const chooseGroup = (value) => { setGroup(value); resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const chooseBrand = (value) => { setBrand(value); resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const clear = () => { setQuery(""); setGroup(""); setBrand(""); setPage(1); setSuggestionsOpen(false); };

  const selectSuggestion = (value) => {
    setQuery(value);
    setSuggestionsOpen(false);
    setHighlightIndex(-1);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSearchKeyDown = (event) => {
    if (!suggestionsOpen || !suggestions.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightIndex((index) => (index - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter") {
      if (highlightIndex >= 0) {
        event.preventDefault();
        selectSuggestion(suggestions[highlightIndex].value);
      } else {
        setSuggestionsOpen(false);
      }
    } else if (event.key === "Escape") {
      setSuggestionsOpen(false);
    }
  };

  const addSupplier = (event) => {
    event.preventDefault();
    const code = supplierForm.code.trim().toUpperCase();
    const name = supplierForm.name.trim();
    if (!code || !name) return setManagerMessage("Enter both a supplier code and supplier name.");
    if (supplierMap[code]) return setManagerMessage(`${code} already exists in the supplier list.`);
    const next = [...customSuppliers, { code, name }];
    setCustomSuppliers(next);
    localStorage.setItem("motorway-custom-suppliers", JSON.stringify(next));
    setSupplierForm({ code: "", name: "" });
    setRecordForm((current) => ({ ...current, supplier: code }));
    setManagerMessage(`${code} — ${name} added. You can now add its product availability below.`);
  };

  const addRecord = (event) => {
    event.preventDefault();
    const supplier = recordForm.supplier;
    const newGroup = recordForm.group.trim().toUpperCase();
    const newBrand = recordForm.brand.trim().toUpperCase();
    const partNumbers = recordForm.partNumbers.split(/[,;\n]/).map((item) => item.trim().toUpperCase()).filter(Boolean);
    if (!supplier || !newGroup || !newBrand) return setManagerMessage("Select a supplier and enter a product group and brand.");
    const record = { supplier, group: newGroup, brand: newBrand, partNumbers };
    const next = [...customRecords.filter((item) => !(item.supplier === supplier && item.group === newGroup && item.brand === newBrand)), record];
    setCustomRecords(next);
    localStorage.setItem("motorway-custom-records", JSON.stringify(next));
    setRecordForm((current) => ({ ...current, group: "", brand: "", partNumbers: "" }));
    setManagerMessage(`${newGroup} — ${newBrand} is now available from ${supplier}.`);
  };

  return (
    <main>
      <header className="app-header"><div className="header-inner"><img className="brand-logo" src={motorwayLogo} alt="Motorway Auto Parts & Accessories"/><div className="header-copy"><h1>Parts &amp; Supplier Lookup</h1><p>Find the right brand and supplier in seconds.</p></div><button className="manage-button" onClick={() => setManagerOpen(true)}>Manage suppliers</button></div></header>

      <section className="lookup" aria-label="Catalogue filters">
        <div className="search-row">
          <div className="search-combo" ref={searchWrapRef}>
            <label className="search-box">
              <span className="sr-only">Search catalogue</span>
              <Icon name="search" size={22}/>
              <input
                value={query}
                onChange={(event) => { setQuery(event.target.value); setSuggestionsOpen(true); }}
                onFocus={() => setSuggestionsOpen(true)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search product group, brand or part number"
                role="combobox"
                aria-expanded={suggestionsOpen && suggestions.length > 0}
                aria-controls="search-suggestions"
                aria-autocomplete="list"
                autoComplete="off"
              />
            </label>
            {suggestionsOpen && suggestions.length > 0 && (
              <ul className="search-suggestions" id="search-suggestions" role="listbox">
                {suggestions.map((item, index) => (
                  <li
                    key={`${item.type}-${item.value}`}
                    role="option"
                    aria-selected={index === highlightIndex}
                    className={`suggestion-item ${index === highlightIndex ? "highlighted" : ""}`}
                    onMouseDown={(event) => { event.preventDefault(); selectSuggestion(item.value); }}
                    onMouseEnter={() => setHighlightIndex(index)}
                  >
                    <span className="suggestion-value">{item.value}</span>
                    <span className="suggestion-type">{item.type}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="select-field"><span>Product group</span><select value={group} onChange={(e) => setGroup(e.target.value)}><option value="">All product groups</option>{groups.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="select-field"><span>Brand</span><select value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">All brands</option>{brands.map((item) => <option key={item}>{item}</option>)}</select></label>
          <button className="primary-button" onClick={() => resultsRef.current?.scrollIntoView({ behavior: "smooth" })}><Icon name="search"/>Search</button><button className="clear-button" onClick={clear}><Icon name="reset"/>Clear</button>
        </div>
        <div className="shortcut-block"><div className="section-line"><h2>Common product groups</h2><span>{groups.length} groups available</span></div><div className="button-rail">{commonGroups.map((item) => <FilterButton key={item} active={group === item} onClick={() => chooseGroup(group === item ? "" : item)}>{item}</FilterButton>)}<FilterButton variant="all" active={!group} onClick={() => chooseGroup("")}>All groups</FilterButton></div></div>
        <div className="shortcut-block brands-block"><div className="section-line"><h2>Browse by brand</h2><span>{brands.length} named brands</span></div><div className="button-rail">{commonBrands.map((item) => <FilterButton key={item} active={brand === item} onClick={() => chooseBrand(brand === item ? "" : item)}>{item}</FilterButton>)}<FilterButton variant="all" active={!brand} onClick={() => chooseBrand("")}>All brands</FilterButton></div></div>
      </section>

      <section className="results" ref={resultsRef}>
        <div className="results-heading"><div><Icon name="rows" size={25}/><h2>Matching products</h2><span>{results.length.toLocaleString()} {results.length === 1 ? "result" : "results"} found</span></div>{(query || group || brand) && <div className="active-summary">{group || "All groups"}<Icon name="chevron" size={14}/>{brand || "All brands"}</div>}</div>
        {catalogueLoading && <div className="empty-state"><Icon name="rows" size={28}/><h3>Loading catalogue…</h3><p>Fetching the latest product and supplier data.</p></div>}
        {catalogueError && <div className="empty-state"><Icon name="info" size={28}/><h3>Couldn&rsquo;t load the catalogue</h3><p>The catalogue data failed to load. Try refreshing the page.</p></div>}
        {!catalogueLoading && !catalogueError && <div className="table-frame"><table><thead><tr><th>Product group</th><th>Brand</th><th>Available from</th></tr></thead><tbody>{visibleRows.map((item) => <tr key={`${item.group}-${item.brand}`}><td data-label="Product group">{item.group}</td><td data-label="Brand">{item.brand === "NOT SPECIFIED" ? <span className="unspecified">Not specified</span> : item.brand}</td><td data-label="Available from"><div className="supplier-list">{item.suppliers.map((code) => <span className={`supplier supplier-${code.toLowerCase()}`} title={supplierMap[code]} key={code}>{code}</span>)}</div></td></tr>)}</tbody></table>{!results.length && <div className="empty-state"><Icon name="search" size={28}/><h3>No matching products</h3><p>Check the spelling or try a broader group or brand.</p><button onClick={clear}>Clear all filters</button></div>}</div>}
        {results.length > PAGE_SIZE && <nav className="pagination" aria-label="Results pages"><button disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pages}</span><button disabled={page === pages} onClick={() => setPage((value) => value + 1)}>Next</button></nav>}
      </section>

      <footer className="supplier-key"><div className="key-inner"><div className="key-title"><Icon name="info"/><strong>Supplier key</strong></div>{Object.entries(supplierMap).map(([code, name]) => <div className="key-item" key={code}><strong>{code}</strong><span>{name}</span></div>)}</div></footer>

      {managerOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setManagerOpen(false); }}><section className="manager" role="dialog" aria-modal="true" aria-labelledby="manager-title">
        <div className="manager-header"><div><h2 id="manager-title">Manage suppliers</h2><p>Add a supplier, then record which product group and brand it carries.</p></div><button aria-label="Close supplier manager" onClick={() => setManagerOpen(false)}>×</button></div>
        {managerMessage && <div className="manager-message" role="status">{managerMessage}</div>}
        <form className="manager-section" onSubmit={addSupplier}><div className="manager-section-heading"><span>1</span><div><h3>Add a supplier</h3><p>Use the same code shown in MAM.</p></div></div><div className="manager-grid supplier-fields"><label>Supplier code<input maxLength="12" value={supplierForm.code} onChange={(e) => setSupplierForm({ ...supplierForm, code: e.target.value.toUpperCase() })} placeholder="e.g. NEW01"/></label><label>Supplier name<input value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} placeholder="Supplier trading name"/></label><button type="submit">Add supplier</button></div><div className="existing-suppliers">{Object.entries(supplierMap).map(([code, name]) => <span key={code}><strong>{code}</strong> {name}</span>)}</div></form>
        <form className="manager-section" onSubmit={addRecord}><div className="manager-section-heading"><span>2</span><div><h3>Add product availability</h3><p>One product group and brand combination at a time.</p></div></div><div className="manager-grid record-fields"><label>Supplier<select value={recordForm.supplier} onChange={(e) => setRecordForm({ ...recordForm, supplier: e.target.value })}><option value="">Select supplier</option>{Object.entries(supplierMap).map(([code, name]) => <option value={code} key={code}>{code} — {name}</option>)}</select></label><label>Product group<input list="manager-groups" value={recordForm.group} onChange={(e) => setRecordForm({ ...recordForm, group: e.target.value })} placeholder="e.g. AXLE BUSH"/><datalist id="manager-groups">{groups.map((item) => <option value={item} key={item}/>)}</datalist></label><label>Brand<input list="manager-brands" value={recordForm.brand} onChange={(e) => setRecordForm({ ...recordForm, brand: e.target.value })} placeholder="e.g. FEBI"/><datalist id="manager-brands">{brands.map((item) => <option value={item} key={item}/>)}</datalist></label><label>Part number <em>optional</em><input value={recordForm.partNumbers} onChange={(e) => setRecordForm({ ...recordForm, partNumbers: e.target.value })} placeholder="Separate multiples with commas"/></label><button type="submit">Add availability</button></div></form>
        <p className="storage-note"><Icon name="info" size={17}/>Added suppliers and records are saved in this browser on this computer.</p>
      </section></div>}
    </main>
  );
}

export default App;
