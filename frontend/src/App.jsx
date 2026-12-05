
import { useEffect, useState } from "react";
import axios from "axios";
import {
  LayoutDashboard, FolderKanban, Plus, Database, FileText,
  GitCompare, BrainCircuit, Settings, CircleHelp, Leaf,
  Bell, Search, ArrowUpRight, Upload, Activity, Menu, X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import "./App.css";

const rawApiUrl = (import.meta.env.VITE_API_URL || "http://localhost:8000/api").replace(/\/+$/, "");
const apiBaseUrl = rawApiUrl.endsWith("/api") ? rawApiUrl : `${rawApiUrl}/api`;
const api = axios.create({ baseURL: apiBaseUrl });

const navigation = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Projects", icon: FolderKanban },
  { label: "New LCA", icon: Plus },
  { label: "Inventory Database", icon: Database },
  { label: "Inventory Input", icon: Database },
  { label: "Reports", icon: FileText },
  { label: "Comparisons", icon: GitCompare },
  { label: "AI Insights", icon: BrainCircuit },
  { label: "Settings", icon: Settings },
  { label: "Help & Support", icon: CircleHelp },
];

const initialForm = {
  name: "",
  description: "",
  material: "Aluminium",
  functional_unit: "1 kg of material",
  geography: "India",
  study_year: 2024,
  boundary: "Cradle to Gate",
  technology: "",
};

function App() {
  const [page, setPage] = useState("Dashboard");
  const [projects, setProjects] = useState([]);
  const [datasets, setDatasets] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedDataset, setSelectedDataset] = useState(null);
  const [datasetPreview, setDatasetPreview] = useState(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [inventory, setInventory] = useState([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState("");
  const [inventoryTab, setInventoryTab] = useState("Materials / Inputs");
  const [savingInventory, setSavingInventory] = useState(false);
  const [impactResult, setImpactResult] = useState(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impactError, setImpactError] = useState("");
  const [aluminiumBenchmark, setAluminiumBenchmark] = useState(null);
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);
  const [aluminiumTemplateRows, setAluminiumTemplateRows] = useState([]);
  const [aluminiumCompleteness, setAluminiumCompleteness] = useState([]);


  const [newItem, setNewItem] = useState({
    stage: "Raw Material Extraction",
    item: "",
    amount: "",
    unit: "kg",
    category: "material",
    source: "User input",
  });

  async function loadProjects() {
    try {
      const response = await api.get("/projects");
      setProjects(response.data);
      setError("");
    } catch {
      setError("Cannot connect to EcoMines API. Check that the backend is running on port 8000.");
    }
  }

  async function loadDatasets() {
    try {
      const response = await api.get("/datasets/summary");
      setDatasets(response.data.datasets || []);
    } catch {
      setError("Could not load the dataset summary.");
    }
  }

  useEffect(() => {
    loadProjects();
    loadDatasets();
  }, []);

  async function createProject(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await api.post("/projects", {
        ...form,
        study_year: Number(form.study_year),
      });

      await loadProjects();
      setForm(initialForm);
      setPage("Projects");
      setSelectedDataset(null);
      alert(`Project created successfully: ${response.data.name}`);
    } catch (err) {
      setError(err.response?.data?.detail || "Project creation failed.");
    } finally {
      setLoading(false);
    }
  }

  async function openDataset(dataset) {
    setSelectedDataset(dataset);
    setDatasetPreview(null);

    try {
      const response = await api.get("/datasets/preview", {
        params: { path: dataset.path },
      });
      setDatasetPreview(response.data);
    } catch {
      setError(`Unable to preview ${dataset.name}.`);
    }
  }

  const filteredDatasets = datasets.filter((dataset) =>
    dataset.name.toLowerCase().includes(search.toLowerCase())
  );

  const completedReports = projects.filter(
    (project) => project.status === "Completed"
  ).length;

  
const activeProjectId = localStorage.getItem("ecomines_project_id");

const activeProject = projects.find(
  (project) => project.id === activeProjectId
);

const isAluminiumProject =
  activeProject?.material?.toLowerCase() === "aluminium";

const hasCompatibleUnit =
  /1\s*(tonne|metric ton|ton)\s*(of\s*)?(primary\s*)?aluminium/i.test(
    activeProject?.functional_unit || ""
  );

const hasCompatibleBoundary =
  (activeProject?.boundary || "").toLowerCase() === "cradle to gate";

const benchmarkReady =
  isAluminiumProject &&
  hasCompatibleUnit &&
  hasCompatibleBoundary;


  function navigate(label) {
  setPage(label);
  setError("");
  setMobileMenu(false);

  if (label === "Inventory Input") {
    loadInventory();
  }
}
  
 
async function loadInventory() {
  const projectId = localStorage.getItem("ecomines_project_id");

  if (!projectId) {
    setInventoryError("Open a project before managing its inventory.");
    setInventoryLoading(false);
    return;
  }

  setInventoryLoading(true);
  setInventoryError("");

  try {
    const response = await api.get(
      `/projects/${projectId}/inventory`
    );

    const data = response.data;

    const rows = Array.isArray(data)
      ? data
      : data.items || data.inventory || data.rows || [];

    setInventory(rows);
  } catch (err) {
    setInventoryError(
      err.response?.data?.detail ||
      "Could not load inventory records."
    );
  } finally {
    setInventoryLoading(false);
  }
} 

async function addInventoryItem(event) {
  event.preventDefault();

  const projectId = localStorage.getItem("ecomines_project_id");

  if (!projectId) {
    setInventoryError("Select a project first.");
    return;
  }

  if (!newItem.item.trim()) {
    setInventoryError("Enter a material or input name.");
    return;
  }

  setSavingInventory(true);
  setInventoryError("");

  try {
    await api.post("/inventory", {
      project_id: projectId,
      stage: newItem.stage,
      item: newItem.item.trim(),
      amount:
        newItem.amount === "" ? null : Number(newItem.amount),
      unit: newItem.unit,
      category: newItem.category,
      source: newItem.source,
    });

    setNewItem({
      stage: "Raw Material Extraction",
      item: "",
      amount: "",
      unit: "kg",
      category: "material",
      source: "User input",
    });

    await loadInventory();
  } catch (err) {
    setInventoryError(
      err.response?.data?.detail || "Could not save inventory item."
    );
  } finally {
    setSavingInventory(false);
  }
}

async function requestInventorySuggestions() {
  const projectId = localStorage.getItem("ecomines_project_id");

  if (!projectId) return;

  try {
    setInventoryError("");

    const response = await api.post(
      `/projects/${projectId}/impute`
    );

    const suggestions =
      response.data.suggestions || [];

    alert(
      suggestions.length
        ? JSON.stringify(suggestions, null, 2)
        : "No missing values need suggestions."
    );
  } catch (err) {
    setInventoryError(
      err.response?.data?.detail ||
        "Could not generate inventory suggestions."
    );
  }
}


const [editingInventoryId, setEditingInventoryId] = useState(null);

async function deleteInventoryItem(id) {
  if (!window.confirm("Delete this inventory record?")) return;

  try {
    await api.delete(`/inventory/${id}`);
    await loadInventory();
  } catch (err) {
    setInventoryError(
      err.response?.data?.detail || "Could not delete inventory record."
    );
  }
}

async function updateInventoryItem(row) {
  const amount = window.prompt("Enter the updated quantity:", row.amount ?? "");

  if (amount === null) return;

  if (amount.trim() === "" || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
    setInventoryError("Enter a valid non-negative quantity.");
    return;
  }

  try {
    await api.put(`/inventory/${row.id}`, {
      project_id: row.project_id,
      stage: row.stage,
      item: row.item,
      amount: Number(amount),
      unit: row.unit,
      category: row.category,
      source: row.source || "User input",
    });

    setEditingInventoryId(null);
    await loadInventory();
  } catch (err) {
    setInventoryError(
      err.response?.data?.detail || "Could not update inventory record."
    );
  }
}


async function runImpactAssessment() {
  const projectId = localStorage.getItem("ecomines_project_id");

  if (!projectId) {
    setImpactError("Open a project before running an assessment.");
    return;
  }

  setImpactLoading(true);
  setImpactError("");
  setImpactResult(null);

  try {
    const response = await api.post(
      `/projects/${projectId}/impact`
    );

    setImpactResult(response.data.results);
  } catch (err) {
    setImpactError(
      err.response?.data?.detail ||
      "Impact assessment failed. Check that the backend is running."
    );
  } finally {
    setImpactLoading(false);
  }
}


async function downloadLcaReport() {
  const projectId = localStorage.getItem("ecomines_project_id");

  if (!projectId) {
    setImpactError("Open a project first.");
    return;
  }

  try {
    setImpactError("");

    const response = await api.get(
      `/projects/${projectId}/report/pdf`,
      { responseType: "blob" }
    );

    const url = window.URL.createObjectURL(
      new Blob([response.data], { type: "application/pdf" })
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = "LCAi_Assessment_Report.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch {
    setImpactError("Could not download the PDF report.");
  }
}

async function loadAluminiumBenchmark() {
  setBenchmarkLoading(true);

  try {
    const response = await api.get("/benchmarks/aluminium");
    setAluminiumBenchmark(response.data);
  } catch (err) {
    setImpactError(
      err.response?.data?.detail ||
      "Could not load the aluminium industry benchmark."
    );
  } finally {
    setBenchmarkLoading(false);
  }
}


async function saveAluminiumTemplate() {
  const projectId = localStorage.getItem("ecomines_project_id");

  if (!projectId) {
    setInventoryError("Select a project first.");
    return;
  }

  const completedRows = aluminiumTemplateRows.filter(
    (row) => row.amount !== "" && row.amount != null
  );

  if (completedRows.length === 0) {
    setInventoryError("Enter at least one quantity before saving.");
    return;
  }

  const invalidRow = completedRows.find(
    (row) =>
      !Number.isFinite(Number(row.amount)) ||
      Number(row.amount) < 0
  );

  if (invalidRow) {
    setInventoryError("All quantities must be valid non-negative numbers.");
    return;
  }

  setSavingInventory(true);
  setInventoryError("");

  try {
    for (const row of completedRows) {
      await api.post("/inventory", {
        project_id: projectId,
        stage: row.stage,
        item: row.item,
        amount: Number(row.amount),
        unit: row.unit,
        category: row.category,
        source: row.source,
      });
    }

    setAluminiumTemplateRows([]);
    await loadInventory();
    alert(`${completedRows.length} inventory row(s) saved successfully.`);
  } catch (err) {
    setInventoryError(
      err.response?.data?.detail ||
      "A row could not be saved. Refresh inventory before retrying to avoid duplicates."
    );
    await loadInventory();
  } finally {
    setSavingInventory(false);
  }
}
async function checkAluminiumCompleteness() {
  const projectId = localStorage.getItem("ecomines_project_id");

  if (!projectId) {
    setInventoryError("Select a project first.");
    return;
  }

  try {
    setInventoryError("");

    const response = await api.get(
      `/projects/${projectId}/inventory`
    );

    const records = response.data;
    const requiredInputs = [
      {
        stage: "Raw Material Extraction",
        item: "Bauxite",
        unit: "kg",
      },
      {
        stage: "Refining",
        item: "Alumina (Al₂O₃)",
        unit: "kg",
      },
      {
        stage: "Smelting",
        item: "Electricity Consumption",
        unit: "kWh",
      },
      {
        stage: "Smelting",
        item: "Fuel Consumption",
        unit: "L",
      },
      {
        stage: "Casting",
        item: "Casting Energy",
        unit: "kWh",
      },
      {
        stage: "Transportation",
        item: "Freight Transport",
        unit: "tkm",
      },
    ];

    const checks = requiredInputs.map((required) => {
      const matches = records.filter(
        (record) =>
          record.item?.trim().toLowerCase() ===
            required.item.toLowerCase() &&
          record.stage?.trim().toLowerCase() ===
            required.stage.toLowerCase() &&
          record.unit?.trim().toLowerCase() ===
            required.unit.toLowerCase() &&
          record.amount !== null &&
          record.amount !== "" &&
          Number.isFinite(Number(record.amount)) &&
          Number(record.amount) >= 0
      );

      return {
        ...required,
        present: matches.length > 0,
        records: matches.length,
      };
    });

    setAluminiumCompleteness(checks);
  } catch (err) {
    setInventoryError(
      err.response?.data?.detail ||
        "Could not check inventory completeness."
    );
  }
}



  return (
    <div className="app-shell">
      {mobileMenu && (
        <button className="mobile-overlay" onClick={() => setMobileMenu(false)} aria-label="Close menu" />
      )}

      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-logo"><Leaf size={27} /></div>
          <span>LCAi</span>
          <p>AI-Powered LCA<br />Report Generator</p>
        </div>

        <nav className="nav-menu">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`nav-item ${page === label ? "active" : ""}`}
              onClick={() => navigate(label)}
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="profile">
          <div className="avatar">D</div>
          <div>
            <strong>Divya Savla</strong>
            <small>EcoMines workspace</small>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-toggle" onClick={() => setMobileMenu(true)} aria-label="Open menu">
            <Menu size={21} />
          </button>
          <div className="search-box">
            <Search size={17} />
            <input
              placeholder="Search projects and datasets..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <button className="icon-button" title="Notifications"><Bell size={20} /></button>
          <button className="user-button"><span className="avatar">D</span> Divya Savla</button>
        </header>

        {error && (
          <div className="alert-error">
            {error}
            <button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button>
          </div>
        )}

        {page === "Dashboard" && (
          <section className="page-content">
            <div className="page-heading">
              <div>
                <h1>Dashboard</h1>
                <p>Welcome back, Divya! Here's what's happening with your LCA projects.</p>
              </div>
              <button className="primary-button" onClick={() => navigate("New LCA")}>
                <Plus size={18} /> New LCA Project
              </button>
            </div>

            <div className="metrics-grid">
              <Metric icon={<FolderKanban />} label="Total Projects" value={projects.length} tone="green" />
              <Metric icon={<FileText />} label="Completed Reports" value={completedReports} tone="blue" />
              <Metric icon={<Activity />} label="Datasets Available" value={datasets.length} tone="purple" />
              <Metric icon={<Leaf />} label="CO₂-e Analysed" value="—" tone="amber" suffix="Run an assessment to calculate" />
            </div>

            <div className="panel">
              <div className="panel-heading">
                <div><h2>Your Projects</h2><p>Your saved life-cycle assessments</p></div>
                <button className="text-button" onClick={() => navigate("Projects")}>View all projects <ArrowUpRight size={16} /></button>
              </div>
              {projects.length ? (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Project Name</th><th>Material</th><th>Study Year</th><th>Boundary</th><th>Status</th></tr></thead>
                    <tbody>
                      {projects.map((project) => (
                        <tr key={project.id}>
                          <td><strong>{project.name}</strong><small>{project.functional_unit}</small></td>
                          <td>{project.material}</td>
                          <td>{project.study_year}</td>
                          <td>{project.boundary}</td>
                          <td><span className="status-badge">Created</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <FolderKanban size={36} />
                  <h3>No projects yet</h3>
                  <p>Create your first assessment to start exploring EcoMines.</p>
                  <button className="primary-button" onClick={() => navigate("New LCA")}>Create a project</button>
                </div>
              )}
            </div>

            <div className="panel">
              <div className="panel-heading">
                <div><h2>Source Datasets</h2><p>Files discovered in your DATA folder</p></div>
                <button className="text-button" onClick={() => navigate("Inventory Database")}>Browse datasets <ArrowUpRight size={16} /></button>
              </div>
              <div className="dataset-mini-grid">
                {datasets.slice(0, 4).map((dataset) => (
                  <button key={dataset.path} className="dataset-mini" onClick={() => { navigate("Inventory Database"); openDataset(dataset); }}>
                    <Database size={21} />
                    <strong>{dataset.name}</strong>
                    <small>{dataset.total_rows ?? "—"} rows · {dataset.type.toUpperCase()}</small>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {page === "Projects" && (
          <section className="page-content">
            <div className="page-heading">
              <div><h1>Projects</h1><p>Manage your saved LCA assessments.</p></div>
              <button className="primary-button" onClick={() => navigate("New LCA")}><Plus size={18} /> New Project</button>
            </div>
            <div className="project-grid">
              {projects.map((project) => (
                <article className="project-card" key={project.id}>
                  <div className="project-card-icon"><Leaf /></div>
                  <span className="status-badge">Project created</span>
                  <h3>{project.name}</h3>
                  <p>{project.description || "No project description provided."}</p>
                  <div className="project-card-meta"><span>{project.material}</span><span>{project.study_year}</span></div>
                  <button
  className="secondary-button"
  onClick={() => {
    localStorage.setItem("ecomines_project_id", project.id);
    setSelectedDataset(null);
    setDatasetPreview(null);
    navigate("Inventory Input");
    loadInventory();
  }}
>
  Open project →
</button>
                </article>
              ))}
              {!projects.length && <p>No saved projects yet. Create one to begin.</p>}
            </div>
          </section>
        )}

        {page === "New LCA" && (
          <section className="page-content">
            <div className="page-heading">
              <div><h1>Create New LCA Project</h1><p>Define the goal and scope of your Life Cycle Assessment.</p></div>
            </div>
            <div className="stepper"><span className="step-active">1</span><strong>Goal & Scope</strong><i /><span>2</span> Inventory <i /><span>3</span> Impact Assessment <i /><span>4</span> Results</div>
            <form className="project-form panel" onSubmit={createProject}>
              <div className="form-grid">
                <label>Project Name *<input required value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="e.g. Life Cycle Assessment of Aluminium" /></label>
                <label>Material / Product<select value={form.material} onChange={(e) => setForm({...form, material: e.target.value, functional_unit: e.target.value === "Coal" ? "1 kWh of electricity generated" : "1 kg of material"})}><option>Aluminium</option><option>Copper</option><option>Coal</option><option>Other</option></select></label>
                <label className="full-width">Project Description<textarea rows="3" value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="Describe the product system and purpose of the study." /></label>
                <label>Functional Unit *<input required value={form.functional_unit} onChange={(e) => setForm({...form, functional_unit: e.target.value})} /></label>
                <label>Application / Intended Use<select><option>Internal Decision Making</option><option>Research</option><option>Product Comparison</option><option>Environmental Reporting</option></select></label>
                <label>Geographical Scope<select value={form.geography} onChange={(e) => setForm({...form, geography: e.target.value})}><option>India</option><option>Global</option><option>Asia</option><option>Europe</option></select></label>
                <label>Study Period<input type="number" min="1900" max="2100" value={form.study_year} onChange={(e) => setForm({...form, study_year: e.target.value})} /></label>
                <label>Technology / Process<input value={form.technology} onChange={(e) => setForm({...form, technology: e.target.value})} placeholder="e.g. Primary smelting" /></label>
                <label>System Boundary<select value={form.boundary} onChange={(e) => setForm({...form, boundary: e.target.value})}><option>Cradle to Gate</option><option>Cradle to Grave</option><option>Gate to Gate</option><option>Well to Tank</option><option>Custom Boundary</option></select></label>
              </div>
              <div className="form-footer"><span>Fields marked * are required.</span><button className="primary-button" disabled={loading}>{loading ? "Saving..." : "Save Project & Continue →"}</button></div>
            </form>
          </section>
        )}

        {page === "Inventory Database" && (
          <section className="page-content">
            <div className="page-heading">
              <div><h1>Inventory Database</h1><p>Explore and inspect your actual source files.</p></div>
              <button className="secondary-button" onClick={loadDatasets}><Activity size={17} /> Refresh datasets</button>
            </div>
            <div className="metrics-grid compact-metrics">
              <Metric icon={<Database />} label="Datasets found" value={datasets.length} tone="green" />
              <Metric icon={<FileText />} label="CSV files" value={datasets.filter(d => d.type === "csv").length} tone="blue" />
              <Metric icon={<Database />} label="Excel files" value={datasets.filter(d => ["xlsx", "xls"].includes(d.type)).length} tone="purple" />
              <Metric icon={<Activity />} label="Unreadable files" value={datasets.filter(d => d.error).length} tone="amber" />
            </div>
            <div className="panel">
              <div className="panel-heading"><div><h2>Available Datasets</h2><p>Select a file to preview its columns and data quality.</p></div></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Dataset</th><th>Format</th><th>Rows</th><th>Columns</th><th>Action</th></tr></thead>
                  <tbody>
                    {filteredDatasets.map((dataset) => (
                      <tr key={dataset.path}>
                        <td><strong>{dataset.name}</strong><small>{(dataset.size_bytes / 1024).toFixed(1)} KB</small></td>
                        <td><span className="file-tag">{dataset.type.toUpperCase()}</span></td>
                        <td>{dataset.total_rows ?? "—"}</td>
                        <td>{dataset.columns?.length ?? "—"}</td>
                        <td><button className="secondary-button small-button" onClick={() => openDataset(dataset)}>Preview</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!filteredDatasets.length && <div className="empty-state"><Database size={32}/><p>No matching datasets found.</p></div>}
              </div>
            </div>
            {selectedDataset && (
              <div className="panel">
                <div className="panel-heading">
                  <div><h2>{selectedDataset.name}</h2><p>{selectedDataset.total_rows} total rows · {selectedDataset.columns?.length} columns</p></div>
                  <button className="icon-button" onClick={() => {setSelectedDataset(null);setDatasetPreview(null);}} aria-label="Close preview"><X/></button>
                </div>
                {datasetPreview ? (
                  <>
                    <div className="quality-grid">
                      {Object.entries(datasetPreview.missing_percent || {}).map(([column, percent]) => (
                        <div className="quality-item" key={column}><span>{column}</span><strong>{percent}% missing</strong></div>
                      ))}
                    </div>
                    <div className="table-wrap"><table><thead><tr>{datasetPreview.columns.map(col => <th key={col}>{col}</th>)}</tr></thead><tbody>{datasetPreview.rows.map((row, i) => <tr key={i}>{datasetPreview.columns.map(col => <td key={col}>{row[col] == null ? "—" : String(row[col])}</td>)}</tr>)}</tbody></table></div>
                  </>
                ) : <p className="loading-text">Loading preview…</p>}
              </div>
            )}
          </section>
        )}
        
{page === "Inventory Input" && (
  <section className="page-content">
    <div className="page-heading">
      <div>
        <h1>Inventory Data Input</h1>
        <p>
          Enter inventory data for each life-cycle stage.
          Your entries are saved to the selected project.
        </p>
      </div>
      <button
        className="secondary-button"
        onClick={() => navigate("Projects")}
      >
        ← Back to Projects
      </button>
      
      <button
        className="secondary-button"
        
onClick={() => {
  setAluminiumTemplateRows([
    {
      stage: "Raw Material Extraction",
      item: "Bauxite",
      amount: "",
      unit: "kg",
      category: "material",
      source: "User input",
    },
    {
      stage: "Refining",
      item: "Alumina (Al₂O₃)",
      amount: "",
      unit: "kg",
      category: "material",
      source: "User input",
    },
    {
      stage: "Smelting",
      item: "Electricity Consumption",
      amount: "",
      unit: "kWh",
      category: "electricity",
      source: "User input",
    },
    {
      stage: "Smelting",
      item: "Fuel Consumption",
      amount: "",
      unit: "L",
      category: "diesel",
      source: "User input",
    },
    {
      stage: "Casting",
      item: "Casting Energy",
      amount: "",
      unit: "kWh",
      category: "electricity",
      source: "User input",
    },
    {
      stage: "Transportation",
      item: "Freight Transport",
      amount: "",
      unit: "tkm",
      category: "transport",
      source: "User input",
    },
  ]);
  setInventoryTab("Materials / Inputs");
}}

      >
        Load Aluminium Template
      </button>


    </div>

    <div className="panel">
      <div className="panel-heading">
        <div>
          <h2>Selected LCA Project</h2>
          <p>
            Project ID:{" "}
            {localStorage.getItem("ecomines_project_id") || "Not selected"}
          </p>
        </div>
        <button className="secondary-button" onClick={loadInventory}>
          Refresh
        </button>
      </div>
    </div>
{aluminiumTemplateRows.length > 0 && (
  <div className="panel">
    <h2>Aluminium Production Template</h2>
    <p>
      Enter verified quantities for your chosen functional unit.
      These rows are drafts and have not been saved yet.
    </p>
    
<button
  type="button"
  className="primary-button"
  onClick={saveAluminiumTemplate}
  disabled={savingInventory}
>
  {savingInventory ? "Saving..." : "Save Completed Rows"}
</button>

    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Stage</th>
            <th>Input</th>
            <th>Quantity</th>
            <th>Unit</th>
            <th>Category</th>
          </tr>
        </thead>
        <tbody>
          {aluminiumTemplateRows.map((row, index) => (
            <tr key={`${row.stage}-${row.item}`}>
              <td>{row.stage}</td>
              <td>{row.item}</td>
              <td>
                <input
                  type="number"
                  min="0"
                  value={row.amount}
                  placeholder="Enter quantity"
                  onChange={(e) =>
                    setAluminiumTemplateRows((prev) =>
                      prev.map((item, i) =>
                        i === index
                          ? { ...item, amount: e.target.value }
                          : item
                      )
                    )
                  }
                />
              </td>
              <td>{row.unit}</td>
              <td>{row.category}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)}

<div className="panel">
  <div className="panel-heading">
    <div>
      <h2>Aluminium Inventory Completeness</h2>
      <p>Check the six required template inputs.</p>
    </div>

    <button
      className="secondary-button"
      onClick={checkAluminiumCompleteness}
    >
      Check Completeness
    </button>
  </div>

  {aluminiumCompleteness.length > 0 && (
    <>
      <h3>
        {aluminiumCompleteness.filter((row) => row.present).length}
        {" / "}
        {aluminiumCompleteness.length} input types recorded
        {" · "}
        {Math.round(
          (aluminiumCompleteness.filter((row) => row.present).length /
            aluminiumCompleteness.length) * 100
        )}
        %
      </h3>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Stage</th>
              <th>Required Input</th>
              <th>Unit</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {aluminiumCompleteness.map((row) => (
              <tr key={`${row.stage}-${row.item}`}>
                <td>{row.stage}</td>
                <td>{row.item}</td>
                <td>{row.unit}</td>
                <td>
                  {row.present ? (
                    <span style={{ color: "#238636" }}>
                      ✓ Present ({row.records} record(s))
                    </span>
                  ) : (
                    <span style={{ color: "#b45309" }}>
                      ! Missing
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p>
        <em>
          This is a template coverage check, not proof of a complete
          or scientifically valid LCA. Multiple records are counted
          as present if at least one matching quantity exists.
        </em>
      </p>
    </>
  )}
</div>

    {inventoryError && (
      <div className="alert-error">
        {inventoryError}
        <button onClick={() => setInventoryError("")}>×</button>
      </div>
    )}

    <div className="panel">
      <div className="panel-heading">
        <div>
          <h2>Inventory Inputs</h2>
          <p>
            {inventory.length} saved records for this project
          </p>
        </div>
        <button
          className="secondary-button"
          onClick={requestInventorySuggestions}
        >
          ✨ Suggest Missing Values
        </button>
      </div>

      <div className="inventory-tabs">
        {[
          "Materials / Inputs",
          "Energy",
          "Emissions to Air",
          "Water & Waste",
          "Transport",
        ].map((tab) => (
          <button
            key={tab}
            className={inventoryTab === tab ? "inventory-tab active" : "inventory-tab"}
            onClick={() => setInventoryTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      <form onSubmit={addInventoryItem} className="inventory-form">
        <label>
          Life Cycle Stage
          <select
            value={newItem.stage}
            onChange={(e) =>
              setNewItem({ ...newItem, stage: e.target.value })
            }
          >
            <option>Raw Material Extraction</option>
            <option>Transportation</option>
            <option>Processing</option>
            <option>Manufacturing</option>
            <option>Use Phase</option>
            <option>End of Life</option>
          </select>
        </label>

        <label>
          Material / Input *
          <input
            required
            value={newItem.item}
            onChange={(e) =>
              setNewItem({ ...newItem, item: e.target.value })
            }
            placeholder="e.g. Electricity consumption"
          />
        </label>

        <label>
          Quantity
          
          <input
            type="number"
            min="0"
            step="any"
            value={newItem.amount}
            onChange={(e) =>
              setNewItem({ ...newItem, amount: e.target.value })
            }
            
            placeholder="Enter quantity"
          />
        </label>

        <label>
          Unit
          <select
            value={newItem.unit}
            onChange={(e) =>
              setNewItem({ ...newItem, unit: e.target.value })
            }
          >
            <option>kg</option>
            <option>t</option>
            <option>kt</option>
            <option>g</option>
            <option>kWh</option>
            <option>MJ</option>
            <option>L</option>
            <option>m3</option>
            <option>tkm</option>
          </select>
        </label>

        <label>
          Category
          <select
            value={newItem.category}
            onChange={(e) =>
              setNewItem({ ...newItem, category: e.target.value })
            }
          >
            <option value="material">Material</option>
            <option value="electricity">Energy</option>
            <option value="transport">Transport</option>
            <option value="water">Water</option>
            <option value="emissions">Emissions</option>
            <option value="waste">Waste</option>
          </select>
        </label>

        <label>
          Data Source
          <select
            value={newItem.source}
            onChange={(e) =>
              setNewItem({ ...newItem, source: e.target.value })
            }
          >
            <option>User input</option>
            <option>Measured data</option>
            <option>Published study</option>
            <option>Dataset</option>
            <option>AI estimate - requires review</option>
          </select>
        </label>

        <button
          type="submit"
          className="primary-button inventory-submit"
          disabled={savingInventory}
        >
          {savingInventory ? "Saving..." : "+ Add Inventory Row"}
        </button>
      </form>

      <div className="table-wrap">
        {inventoryLoading ? (
          <p className="loading-text">Loading saved inventory…</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Life Cycle Stage</th>
                <th>Material / Input</th>
                <th>Amount</th>
                <th>Unit</th>
                <th>Category</th>
                <th>Data Source</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {inventory
            
                .map((row, index) => (
                  <tr key={row.id || index}>
                      <td>{row.stage}</td>
                      <td><strong>{row.item}</strong></td>
                      <td>{row.amount ?? "Missing"}</td>
                      <td>{row.unit}</td>
                      <td>{row.category}</td>
                      <td>{row.source || "Not specified"}</td>  
                      <td>
                        <div className="inventory-actions">
                          <button
                            type="button"
                            className="secondary-button inventory-edit-btn"
                            onClick={() => updateInventoryItem(row)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="inventory-delete-btn"
                            onClick={() => deleteInventoryItem(row.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}

        {!inventoryLoading && inventory.length === 0 && (
          <div className="empty-state">
            <Database size={32} />
            <h3>No inventory records yet</h3>
            <p>Add an input above to begin your assessment.</p>
          </div>
        )}
      </div>
    </div>
  </section>
)}

{page === "Reports" && (
  <section className="page-content">
    <div className="page-heading">
      <div>
        <h1>Impact Assessment Results</h1>
        <p>
          Calculate and inspect the environmental impacts
          of your selected LCA project.
        </p>
      </div>

      <button
        className="primary-button"
        onClick={runImpactAssessment}
        disabled={impactLoading}
      >
        {impactLoading
          ? "Calculating..."
          : "Run Impact Assessment"}
      </button>
      
      <button
        className="secondary-button"
        onClick={downloadLcaReport}
      >
        Download PDF Report
      </button>

    </div>

    {impactError && (
      <div className="alert-error">{impactError}</div>
    )}

    {impactResult && (
      <>
        <div className="metrics-grid">
          <Metric
            icon={<Leaf />}
            label="Total GWP"
            value={`${Number(
              impactResult.total_gwp_kg_co2e || 0
            ).toFixed(2)} kg CO₂-eq`}
            tone="green"
            suffix="Illustrative result; factors are unvalidated"
          />

          <Metric
            icon={<Activity />}
            label="Included records"
            value={impactResult.included_count ?? 0}
            tone="blue"
          />

          <Metric
            icon={<Database />}
            label="Excluded records"
            value={impactResult.excluded_count ?? 0}
            tone="amber"
          />
        </div>

        <div className="panel">
          <h2>Assessment Details</h2>
          <p>
            <strong>Functional unit:</strong>{" "}
            {impactResult.functional_unit || "Not specified"}
          </p>
          <p>
            <strong>Method:</strong>{" "}
            {impactResult.method || "Not specified"}
          </p>
          <p>
            <strong>Factor status:</strong>{" "}
            {impactResult.factor_status || "Not specified"}
          </p>
        </div>
        
<div className="panel">
  <div className="panel-heading">
    <div>
      <h2>Primary Aluminium Industry Benchmark</h2>
      <p>Historical cradle-to-gate reference value</p>
    </div>

    <button
      className="secondary-button"
      onClick={loadAluminiumBenchmark}
      disabled={benchmarkLoading}
    >
      {benchmarkLoading ? "Loading..." : "Load Benchmark"}
    </button>
  </div>

  {aluminiumBenchmark && (
    <>
      <div className="metrics-grid compact-metrics">
        <Metric
          icon={<Leaf />}
          label="Industry GWP"
          value={`${Number(aluminiumBenchmark.value).toFixed(2)} t CO₂-eq/t`}
          tone="green"
        />
      </div>

      <p><strong>Year:</strong> {aluminiumBenchmark.year}</p>
      <p><strong>Geography:</strong> {aluminiumBenchmark.geography}</p>
      <p><strong>Boundary:</strong> {aluminiumBenchmark.boundary}</p>
      <p><strong>Source:</strong> {aluminiumBenchmark.source}</p>
      <p><strong>Status:</strong> {aluminiumBenchmark.status}</p>

      <p>
        <em>
          This historical global industry benchmark is for comparison only.
          It is not automatically applied to the project's inventory
          calculation and is not an India-specific factor.
        </em>
      </p>
    </>
  )}
</div>

<div className="panel">
  <h2>Aluminium Benchmark Comparison</h2>

  {!activeProject ? (
    <p>Open an aluminium LCA project to check comparison readiness.</p>
  ) : (
    <>
      <p>
        <strong>Project:</strong> {activeProject.name}
      </p>

      <p>
        Material: {isAluminiumProject ? "Aluminium ✓" : "Not aluminium"}
      </p>

      <p>
        Functional unit:{" "}
        {activeProject.functional_unit || "Not specified"}
        {hasCompatibleUnit ? " ✓" : " — needs 1 tonne of primary aluminium"}
      </p>

      <p>
        System boundary: {activeProject.boundary || "Not specified"}
        {hasCompatibleBoundary ? " ✓" : " — needs cradle-to-gate scope"}
      </p>

      <p>
        Industry benchmark: 16.09 t CO₂-eq/t
        (historical global reference, 2018–2019)
      </p>

      {benchmarkReady ? (
        <p>
          <strong>Scope check passed.</strong> Verify inventory
          completeness and emission-factor validity before making
          a numerical comparison.
        </p>
      ) : (
        <p>
          <strong>Comparison not ready.</strong> Align the material,
          functional unit, and system boundary with the benchmark.
        </p>
      )}

      <p>
        <em>
          Matching the functional unit and boundary is necessary,
          but does not by itself establish that the assessment is
          complete or scientifically comparable.
        </em>
      </p>
    </>
  )}
</div>

        <div className="panel">
          <h2>Life-Cycle Stage Contributions</h2>
          {impactResult.stage_contributions?.length ? (
            <>
              <ContributionChart
                title="Life-Cycle Stage Contributions"
                data={impactResult.stage_contributions}
                nameKey="stage"
              />
              {impactResult.stage_contributions.map((item, index) => {
                const pct = item.contribution_percent ?? item.percent;
                return (
                  <div key={`${item.stage}-${index}`}>
                    <strong>{item.stage}</strong>
                    <p>
                      {Number(item.gwp_kg_co2e || 0).toFixed(3)}
                      {" kg CO₂-eq"}
                      {pct != null ? ` · ${Number(pct).toFixed(1)}%` : ""}
                    </p>
                  </div>
                );
              })}
            </>
          ) : (
            <p>No stage contributions available.</p>
          )}
        </div>

        <div className="panel">
          <h2>Category Contributions</h2>
          {impactResult.category_contributions?.length ? (
            <>
              <ContributionChart
                title="Category Contributions"
                data={impactResult.category_contributions}
                nameKey="category"
              />
              {impactResult.category_contributions.map((item, index) => {
                const pct = item.contribution_percent ?? item.percent;
                return (
                  <div key={`${item.category}-${index}`}>
                    <strong>{item.category}</strong>
                    <p>
                      {Number(item.gwp_kg_co2e || 0).toFixed(3)}
                      {" kg CO₂-eq"}
                      {pct != null ? ` · ${Number(pct).toFixed(1)}%` : ""}
                    </p>
                  </div>
                );
              })}
            </>
          ) : (
            <p>No category contributions available.</p>
          )}
        </div>

        <div className="panel">
          <h2>Excluded Inventory Records</h2>
          {impactResult.excluded_rows?.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Input</th>
                    <th>Category</th>
                    <th>Amount</th>
                    <th>Unit</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {impactResult.excluded_rows.map((row, index) => (
                    <tr key={index}>
                      <td>{row.item || "Unnamed input"}</td>
                      <td>{row.category || "—"}</td>
                      <td>{row.amount ?? "—"}</td>
                      <td>{row.unit || "—"}</td>
                      <td>{row.reason || "Not included in calculation"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No inventory records were excluded.</p>
          )}
        </div>

        <div className="panel">
          <h2>Warnings and Limitations</h2>
          {impactResult.warnings?.length ? (
            <ul>
              {impactResult.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          ) : (
            <p>
              Review the emission factors and system boundaries
              before using results for formal reporting.
            </p>
          )}
        </div>
      </>
    )}
  </section>
)}


        {![
  "Dashboard",
  "Projects",
  "New LCA",
  "Inventory Database",
  "Inventory Input",
  "Reports",
].includes(page) && (
          <section className="page-content">
            <div className="page-heading"><div><h1>{page}</h1><p>This module will be connected to the LCA workflow next.</p></div></div>
            <div className="panel empty-state"><BrainCircuit size={40}/><h3>{page} module</h3><p>The next implementation step will connect this screen to saved inventory and analysis results.</p></div>
          </section>
        )}
      </main>
    </div>
  );
}

function Metric({ icon, label, value, tone, suffix }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}>{icon}</div>
      <div><p>{label}</p><h2>{value}</h2>{suffix && <small>{suffix}</small>}</div>
    </article>
  );
}


function ContributionChart({ title, data, nameKey }) {
  const chartData = (data || []).map((item) => ({
    name: item[nameKey] || "Unspecified",
    emissions: Number(item.gwp_kg_co2e || 0),
    percent: item.percent != null
      ? Number(item.percent)
      : (Number(item.gwp_kg_co2e || 0) /
          Math.max(
            (data || []).reduce(
              (sum, row) => sum + Number(row.gwp_kg_co2e || 0),
              0
            ),
            0.000001
          )) * 100,
    }));

  return (
    <div className="panel">
      <h2>{title}</h2>

      {chartData.length === 0 ? (
        <p>No contribution data available yet.</p>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <BarChart
            data={chartData}
            margin={{ top: 12, right: 20, left: 10, bottom: 45 }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="name"
              angle={-20}
              textAnchor="end"
              interval={0}
              height={65}
            />
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e2" />

              <YAxis
                tick={{ fill: "#52635a", fontSize: 12 }}
                tickFormatter={(value) => `${value}`}
                label={{
                  value: "kg CO₂-eq",
                  angle: -90,
                  position: "insideLeft",
                }}
              />
            <Tooltip
              formatter={(value) => [
                `${Number(value).toFixed(3)} kg CO₂-eq`,
                "Emissions",
              ]}
            />
           <Bar
              dataKey="emissions"
              name="GWP (kg CO₂-eq)"
              fill="#238636"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}

      {chartData.length > 0 && (
        <div className="contribution-list">
          {chartData.map((item, index) => (
            <p key={`${item.name}-${index}`}>
              <strong>{item.name}</strong>
              {" — "}
              {item.percent.toFixed(1)}% of total GWP
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
