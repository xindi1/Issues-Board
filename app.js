const STORAGE_KEY = "issuesBoardData_v1";
const THEME_KEY = "issuesBoardTheme_v1";

const DEFAULT_DATA = {
  buckets: [],
  issues: [],
  instances: [],
  ui: {
    selectedBucketId: null,
    selectedIssueId: null,
    recentCollapsed: false,
    issuesCollapsed: false,
    detailCollapsed: false
  }
};

const STATUS_OPTIONS = ["Active", "Improving", "Stable", "Escalating", "Resolved"];
const DIRECTION_OPTIONS = ["Improving", "Mixed", "Static", "Worsening"];
const PRIORITY_OPTIONS = ["Low", "Medium", "High", "Critical"];
const IMPACT_OPTIONS = ["Positive", "Neutral", "Negative"];
const SIGNIFICANCE_OPTIONS = ["Low", "Medium", "High", "Major"];
const SOURCE_OPTIONS = [
  "Observation",
  "Missions Debrief",
  "Voice Memo",
  "Handwriting",
  "AI Reflection",
  "Conversation",
  "Other"
];

let db = loadData();
let deferredPrompt = null;

const els = {
  bucketList: document.getElementById("bucketList"),
  issueList: document.getElementById("issueList"),
  issueDetail: document.getElementById("issueDetail"),
  filterText: document.getElementById("filterText"),
  filterBucket: document.getElementById("filterBucket"),
  filterStatus: document.getElementById("filterStatus"),
  filterDirection: document.getElementById("filterDirection"),
  filterPriority: document.getElementById("filterPriority"),
  filterImpact: document.getElementById("filterImpact"),
  filterSignificance: document.getElementById("filterSignificance"),
  sortIssues: document.getElementById("sortIssues"),
  sortInstances: document.getElementById("sortInstances"),
  clearFiltersBtn: document.getElementById("clearFiltersBtn"),
  addBucketBtn: document.getElementById("addBucketBtn"),
  addIssueBtn: document.getElementById("addIssueBtn"),
  addInstanceBtn: document.getElementById("addInstanceBtn"),
  openExportBtn: document.getElementById("openExportBtn"),
  importInput: document.getElementById("importInput"),
  toggleRecentBtn: document.getElementById("toggleRecentBtn"),
  collapseIssuesBtn: document.getElementById("collapseIssuesBtn"),
  collapseDetailBtn: document.getElementById("collapseDetailBtn"),
  recentDevelopments: document.getElementById("recentDevelopments"),
  attentionList: document.getElementById("attentionList"),
  modalOverlay: document.getElementById("modalOverlay"),
  modalTitle: document.getElementById("modalTitle"),
  modalForm: document.getElementById("modalForm"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  installBtn: document.getElementById("installBtn"),
  themeToggle: document.getElementById("themeToggle"),
  statBuckets: document.getElementById("statBuckets"),
  statIssues: document.getElementById("statIssues"),
  statActive: document.getElementById("statActive"),
  statImproving: document.getElementById("statImproving"),
  statWorsening: document.getElementById("statWorsening"),
  statHighPriority: document.getElementById("statHighPriority"),
  bucketTemplate: document.getElementById("bucketCardTemplate"),
  issueTemplate: document.getElementById("issueCardTemplate"),
  instanceTemplate: document.getElementById("instanceItemTemplate")
};

init();

function init() {
  seedIfEmpty();
  applyTheme(loadTheme());
  bindEvents();
  registerSW();
  render();
}

function bindEvents() {
  [
    els.filterText,
    els.filterBucket,
    els.filterStatus,
    els.filterDirection,
    els.filterPriority,
    els.filterImpact,
    els.filterSignificance,
    els.sortIssues,
    els.sortInstances
  ].forEach((el) => el.addEventListener("input", render));

  els.clearFiltersBtn.addEventListener("click", clearFilters);
  els.addBucketBtn.addEventListener("click", () => openBucketModal());
  els.addIssueBtn.addEventListener("click", () => openIssueModal());
  els.addInstanceBtn.addEventListener("click", () => openInstanceModal());
  els.openExportBtn.addEventListener("click", exportJSON);
  els.importInput.addEventListener("change", importJSON);
  els.closeModalBtn.addEventListener("click", closeModal);
  els.modalOverlay.addEventListener("click", (e) => {
    if (e.target === els.modalOverlay) closeModal();
  });

  els.toggleRecentBtn.addEventListener("click", () => {
    db.ui.recentCollapsed = !db.ui.recentCollapsed;
    persist();
    render();
  });

  els.collapseIssuesBtn.addEventListener("click", () => {
    db.ui.issuesCollapsed = !db.ui.issuesCollapsed;
    persist();
    render();
  });

  els.collapseDetailBtn.addEventListener("click", () => {
    db.ui.detailCollapsed = !db.ui.detailCollapsed;
    persist();
    render();
  });

  els.installBtn.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    els.installBtn.classList.add("hidden");
  });

  els.themeToggle.addEventListener("click", toggleTheme);

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    els.installBtn.classList.remove("hidden");
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
}

function render() {
  renderFilterBucketOptions();
  renderStats();
  renderRecentDevelopments();
  renderAttentionList();
  renderBuckets();
  renderIssues();
  renderIssueDetail();
  syncCollapsedSections();
}

function renderStats() {
  const issues = db.issues;
  const worseningCount = issues.filter((i) => i.direction === "Worsening" || i.status === "Escalating").length;
  const highPriorityCount = issues.filter((i) => ["High", "Critical"].includes(i.priority)).length;

  els.statBuckets.textContent = db.buckets.length;
  els.statIssues.textContent = issues.length;
  els.statActive.textContent = issues.filter((i) => i.status === "Active").length;
  els.statImproving.textContent = issues.filter((i) => i.status === "Improving" || i.direction === "Improving").length;
  els.statWorsening.textContent = worseningCount;
  els.statHighPriority.textContent = highPriorityCount;
}

function renderRecentDevelopments() {
  els.toggleRecentBtn.textContent = db.ui.recentCollapsed ? "Expand" : "Collapse";

  if (db.ui.recentCollapsed) {
    els.recentDevelopments.innerHTML = `<div class="notice">Recent developments are collapsed.</div>`;
    return;
  }

  const items = [...db.instances]
    .sort((a, b) => sortDateDesc(a.date, b.date))
    .slice(0, 6);

  if (!items.length) {
    els.recentDevelopments.innerHTML = `<div class="notice">No developments logged yet.</div>`;
    return;
  }

  els.recentDevelopments.innerHTML = "";
  items.forEach((inst) => {
    const issue = getIssue(inst.issueId);
    const bucket = issue ? getBucket(issue.bucketId) : null;
    const div = document.createElement("article");
    div.className = "stack-item";
    div.innerHTML = `
      <h4>${escapeHtml(inst.title || "Untitled development")}</h4>
      <p class="subtle">${formatDate(inst.date)} · ${escapeHtml(issue?.title || "Unknown Issue")} · ${escapeHtml(bucket?.name || "Unknown Bucket")}</p>
      <p>${escapeHtml(truncate(inst.whatHappened || "", 130))}</p>
      <div class="tag-row compact">
        <span class="pill impact-${sanitizeClass(inst.impact)}">${escapeHtml(inst.impact || "Neutral")}</span>
        <span class="pill significance-${sanitizeClass(inst.significance)}">${escapeHtml(inst.significance || "Medium")}</span>
      </div>
    `;
    div.addEventListener("click", () => {
      if (issue) {
        db.ui.selectedBucketId = issue.bucketId;
        db.ui.selectedIssueId = issue.id;
        persist();
        render();
      }
    });
    els.recentDevelopments.appendChild(div);
  });
}

function renderAttentionList() {
  const items = [...db.issues]
    .filter((issue) => issue.status === "Escalating" || issue.direction === "Worsening" || ["High", "Critical"].includes(issue.priority))
    .sort((a, b) => attentionScore(b) - attentionScore(a))
    .slice(0, 6);

  if (!items.length) {
    els.attentionList.innerHTML = `<div class="notice">Nothing urgent is surfacing right now.</div>`;
    return;
  }

  els.attentionList.innerHTML = "";
  items.forEach((issue) => {
    const bucket = getBucket(issue.bucketId);
    const latest = getLatestInstance(issue.id);
    const div = document.createElement("article");
    div.className = "stack-item";
    div.innerHTML = `
      <h4>${issue.pinned ? "📌 " : ""}${escapeHtml(issue.title)}</h4>
      <p class="subtle">${escapeHtml(bucket?.name || "Unknown Bucket")}</p>
      <div class="tag-row">
        <span class="pill status-${sanitizeClass(issue.status)}">${escapeHtml(issue.status)}</span>
        <span class="pill direction-${sanitizeClass(issue.direction)}">${escapeHtml(issue.direction)}</span>
        <span class="pill priority-${sanitizeClass(issue.priority)}">${escapeHtml(issue.priority)}</span>
      </div>
      <p>${latest ? `Latest: ${escapeHtml(latest.title)} (${formatDate(latest.date)})` : "No developments logged yet."}</p>
    `;
    div.addEventListener("click", () => {
      db.ui.selectedBucketId = issue.bucketId;
      db.ui.selectedIssueId = issue.id;
      persist();
      render();
    });
    els.attentionList.appendChild(div);
  });
}

function renderBuckets() {
  const list = db.buckets;
  els.bucketList.innerHTML = "";

  if (!list.length) {
    els.bucketList.innerHTML = `<div class="empty-inline">No buckets yet. Start by creating a life bucket.</div>`;
    return;
  }

  list.forEach((bucket) => {
    const node = els.bucketTemplate.content.firstElementChild.cloneNode(true);
    const issuesCount = db.issues.filter((i) => i.bucketId === bucket.id).length;

    node.querySelector(".bucket-name").textContent = bucket.name;
    node.querySelector(".bucket-count").textContent = `${issuesCount} issue${issuesCount === 1 ? "" : "s"}`;
    node.querySelector(".bucket-description").textContent = bucket.description || "No description added.";

    if (db.ui.selectedBucketId === bucket.id) {
      node.classList.add("selected-card");
    }

    node.querySelector(".bucket-main").addEventListener("click", () => {
      db.ui.selectedBucketId = bucket.id;
      const issuesInBucket = db.issues.filter((i) => i.bucketId === bucket.id);
      if (!issuesInBucket.find((i) => i.id === db.ui.selectedIssueId)) {
        db.ui.selectedIssueId = issuesInBucket[0]?.id || null;
      }
      persist();
      render();
    });

    node.querySelector(".edit-bucket-btn").addEventListener("click", () => openBucketModal(bucket.id));
    node.querySelector(".delete-bucket-btn").addEventListener("click", () => deleteBucket(bucket.id));

    els.bucketList.appendChild(node);
  });
}

function renderIssues() {
  els.issueList.innerHTML = "";

  const filteredIssues = getFilteredIssues();

  if (!db.buckets.length) {
    els.issueList.innerHTML = `<div class="empty-inline">Create a bucket to begin organizing issues.</div>`;
    return;
  }

  if (!filteredIssues.length) {
    els.issueList.innerHTML = `<div class="empty-inline">No issues match the current filters.</div>`;
    return;
  }

  filteredIssues.forEach((issue) => {
    const node = els.issueTemplate.content.firstElementChild.cloneNode(true);
    const bucket = getBucket(issue.bucketId);
    const instances = getInstancesForIssue(issue.id);
    const latest = getLatestInstance(issue.id);

    node.querySelector(".issue-title").textContent = issue.title;
    node.querySelector(".issue-description").textContent = issue.description || "No description added.";
    node.querySelector(".issue-status").textContent = issue.status;
    node.querySelector(".issue-status").classList.add(`status-${sanitizeClass(issue.status)}`);
    node.querySelector(".issue-direction").textContent = issue.direction;
    node.querySelector(".issue-direction").classList.add(`direction-${sanitizeClass(issue.direction)}`);
    node.querySelector(".issue-priority").textContent = issue.priority;
    node.querySelector(".issue-priority").classList.add(`priority-${sanitizeClass(issue.priority)}`);
    node.querySelector(".issue-bucket").textContent = bucket?.name || "Unknown";
    node.querySelector(".issue-instance-count").textContent = String(instances.length);
    node.querySelector(".issue-start-date").textContent = issue.startDate ? formatDate(issue.startDate) : "—";
    node.querySelector(".issue-latest").textContent = latest ? formatDate(latest.date) : "—";
    node.querySelector(".issue-latest-title").textContent = latest ? `Latest: ${latest.title}` : "No developments yet.";

    const pinBtn = node.querySelector(".pin-btn");
    pinBtn.textContent = issue.pinned ? "★" : "☆";
    if (issue.pinned) pinBtn.classList.add("pinned");
    pinBtn.addEventListener("click", () => {
      issue.pinned = !issue.pinned;
      persist();
      render();
    });

    if (db.ui.selectedIssueId === issue.id) {
      node.classList.add("selected-card");
    }

    node.querySelector(".issue-open-btn").addEventListener("click", () => {
      db.ui.selectedBucketId = issue.bucketId;
      db.ui.selectedIssueId = issue.id;
      persist();
      render();
    });

    node.querySelector(".quick-instance-btn").addEventListener("click", () => openInstanceModal(null, issue.id));
    node.querySelector(".edit-issue-btn").addEventListener("click", () => openIssueModal(issue.id));
    node.querySelector(".delete-issue-btn").addEventListener("click", () => deleteIssue(issue.id));

    els.issueList.appendChild(node);
  });
}

function renderIssueDetail() {
  const issue = getSelectedIssue();

  if (!issue) {
    els.issueDetail.className = "issue-detail empty-state";
    els.issueDetail.textContent = "Select an issue to view its full casebook.";
    return;
  }

  const bucket = getBucket(issue.bucketId);
  const instances = getSortedInstancesForIssue(issue.id);

  els.issueDetail.className = "issue-detail";
  els.issueDetail.innerHTML = `
    <div class="issue-detail__meta">
      <div class="section-head">
        <div>
          <p class="section-kicker">${escapeHtml(bucket?.name || "Bucket")}</p>
          <h2>${escapeHtml(issue.title)}</h2>
        </div>
        <div class="card-actions">
          <button class="mini-btn" type="button" id="detailAddInstanceBtn">Add Development</button>
          <button class="mini-btn" type="button" id="detailEditIssueBtn">Edit Issue</button>
        </div>
      </div>

      <p>${escapeHtml(issue.description || "No description added.")}</p>

      <div class="tag-row">
        <span class="pill status-${sanitizeClass(issue.status)}">${escapeHtml(issue.status)}</span>
        <span class="pill direction-${sanitizeClass(issue.direction)}">${escapeHtml(issue.direction)}</span>
        <span class="pill priority-${sanitizeClass(issue.priority)}">${escapeHtml(issue.priority)}</span>
        ${issue.pinned ? `<span class="pill">Pinned</span>` : ""}
      </div>

      <div class="issue-meta-grid">
        <div>
          <span class="meta-label">Start Date</span>
          <strong>${issue.startDate ? formatDate(issue.startDate) : "—"}</strong>
        </div>
        <div>
          <span class="meta-label">Tags</span>
          <strong>${escapeHtml(issue.tags || "—")}</strong>
        </div>
        <div>
          <span class="meta-label">Instances</span>
          <strong>${instances.length}</strong>
        </div>
        <div>
          <span class="meta-label">Latest Development</span>
          <strong>${getLatestInstance(issue.id) ? formatDate(getLatestInstance(issue.id).date) : "—"}</strong>
        </div>
      </div>
    </div>
    <div class="issue-detail__instances" id="detailInstancesWrap"></div>
  `;

  const listWrap = document.getElementById("detailInstancesWrap");

  if (!instances.length) {
    listWrap.innerHTML = `<div class="empty-inline">No developments logged yet for this issue.</div>`;
  } else {
    instances.forEach((inst) => {
      const node = els.instanceTemplate.content.firstElementChild.cloneNode(true);
      node.querySelector(".instance-title").textContent = inst.title || "Untitled development";
      node.querySelector(".instance-date").textContent = formatDate(inst.date);
      node.querySelector(".instance-impact").textContent = inst.impact || "Neutral";
      node.querySelector(".instance-impact").classList.add(`impact-${sanitizeClass(inst.impact || "Neutral")}`);
      node.querySelector(".instance-significance").textContent = inst.significance || "Medium";
      node.querySelector(".instance-significance").classList.add(`significance-${sanitizeClass(inst.significance || "Medium")}`);
      node.querySelector(".instance-body").textContent = inst.whatHappened || "No details added.";

      const metaBits = [];
      if (inst.notes) metaBits.push(`Notes: ${inst.notes}`);
      if (inst.linkReference) metaBits.push(`Link: ${inst.linkReference}`);
      if (inst.source) metaBits.push(`Source: ${inst.source}`);

      node.querySelector(".instance-meta").innerHTML = metaBits.length
        ? metaBits.map((bit) => `<span>${escapeHtml(bit)}</span>`).join("")
        : `<span>No extra notes.</span>`;

      node.querySelector(".edit-instance-btn").addEventListener("click", () => openInstanceModal(inst.id));
      node.querySelector(".delete-instance-btn").addEventListener("click", () => deleteInstance(inst.id));

      listWrap.appendChild(node);
    });
  }

  document.getElementById("detailAddInstanceBtn").addEventListener("click", () => openInstanceModal(null, issue.id));
  document.getElementById("detailEditIssueBtn").addEventListener("click", () => openIssueModal(issue.id));
}

function syncCollapsedSections() {
  els.issueList.classList.toggle("collapsed", db.ui.issuesCollapsed);
  els.issueDetail.classList.toggle("collapsed", db.ui.detailCollapsed);
  els.collapseIssuesBtn.textContent = db.ui.issuesCollapsed ? "Expand" : "Collapse";
  els.collapseDetailBtn.textContent = db.ui.detailCollapsed ? "Expand" : "Collapse";
}

function renderFilterBucketOptions() {
  const current = els.filterBucket.value;
  els.filterBucket.innerHTML = `<option value="">All Buckets</option>`;
  db.buckets.forEach((bucket) => {
    const option = document.createElement("option");
    option.value = bucket.id;
    option.textContent = bucket.name;
    els.filterBucket.appendChild(option);
  });
  els.filterBucket.value = current;
}

function getFilteredIssues() {
  const text = els.filterText.value.trim().toLowerCase();
  const bucketId = els.filterBucket.value;
  const status = els.filterStatus.value;
  const direction = els.filterDirection.value;
  const priority = els.filterPriority.value;
  const impact = els.filterImpact.value;
  const significance = els.filterSignificance.value;
  const sort = els.sortIssues.value;

  let issues = [...db.issues];

  if (bucketId) {
    issues = issues.filter((i) => i.bucketId === bucketId);
  } else if (db.ui.selectedBucketId) {
    issues = issues.filter((i) => i.bucketId === db.ui.selectedBucketId || true);
  }

  if (status) issues = issues.filter((i) => i.status === status);
  if (direction) issues = issues.filter((i) => i.direction === direction);
  if (priority) issues = issues.filter((i) => i.priority === priority);

  if (impact || significance || text) {
    issues = issues.filter((issue) => {
      const bucket = getBucket(issue.bucketId);
      const instances = getInstancesForIssue(issue.id);

      const textMatch = !text || [
        issue.title,
        issue.description,
        issue.tags,
        bucket?.name,
        bucket?.description,
        ...instances.flatMap((inst) => [
          inst.title,
          inst.whatHappened,
          inst.notes,
          inst.linkReference,
          inst.source
        ])
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(text));

      const impactMatch = !impact || instances.some((inst) => inst.impact === impact);
      const significanceMatch = !significance || instances.some((inst) => inst.significance === significance);

      return textMatch && impactMatch && significanceMatch;
    });
  }

  issues.sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;

    switch (sort) {
      case "priority-desc":
        return priorityWeight(b.priority) - priorityWeight(a.priority);
      case "priority-asc":
        return priorityWeight(a.priority) - priorityWeight(b.priority);
      case "title-asc":
        return a.title.localeCompare(b.title);
      case "title-desc":
        return b.title.localeCompare(a.title);
      case "recent-desc":
        return latestDateValue(b.id) - latestDateValue(a.id);
      case "start-desc":
        return new Date(b.startDate || 0).getTime() - new Date(a.startDate || 0).getTime();
      case "start-asc":
        return new Date(a.startDate || 0).getTime() - new Date(b.startDate || 0).getTime();
      default:
        return 0;
    }
  });

  return issues;
}

function getSortedInstancesForIssue(issueId) {
  const sort = els.sortInstances.value;
  const instances = getInstancesForIssue(issueId);
  instances.sort((a, b) => sort === "date-asc" ? sortDateAsc(a.date, b.date) : sortDateDesc(a.date, b.date));
  return instances;
}

function getSelectedIssue() {
  if (db.ui.selectedIssueId) {
    const found = getIssue(db.ui.selectedIssueId);
    if (found) return found;
  }
  return null;
}

function openBucketModal(bucketId = null) {
  const bucket = bucketId ? getBucket(bucketId) : null;
  els.modalTitle.textContent = bucket ? "Edit Bucket" : "New Bucket";

  els.modalForm.innerHTML = `
    <label>
      <span>Bucket Name</span>
      <input name="name" required maxlength="80" value="${escapeAttr(bucket?.name || "")}" placeholder="e.g. Health" />
    </label>

    <label>
      <span>Description</span>
      <textarea name="description" placeholder="Optional description of this life area">${escapeHtml(bucket?.description || "")}</textarea>
    </label>

    <div class="submit-row">
      <button type="button" class="ghost-btn" id="cancelModalBtn">Cancel</button>
      <button type="submit" class="primary-btn">${bucket ? "Save Bucket" : "Create Bucket"}</button>
    </div>
  `;

  openModal();

  document.getElementById("cancelModalBtn").addEventListener("click", closeModal);
  els.modalForm.onsubmit = (e) => {
    e.preventDefault();
    const form = new FormData(els.modalForm);
    const payload = {
      name: String(form.get("name")).trim(),
      description: String(form.get("description")).trim()
    };

    if (!payload.name) {
      toast("Bucket name is required.");
      return;
    }

    if (bucket) {
      bucket.name = payload.name;
      bucket.description = payload.description;
      toast("Bucket updated.");
    } else {
      const newBucket = {
        id: makeId("bucket"),
        name: payload.name,
        description: payload.description,
        createdAt: new Date().toISOString()
      };
      db.buckets.unshift(newBucket);
      db.ui.selectedBucketId = newBucket.id;
      toast("Bucket created.");
    }

    persist();
    closeModal();
    render();
  };
}

function openIssueModal(issueId = null) {
  if (!db.buckets.length) {
    toast("Create a bucket first.");
    return;
  }

  const issue = issueId ? getIssue(issueId) : null;
  const selectedBucketId = issue?.bucketId || db.ui.selectedBucketId || db.buckets[0]?.id || "";

  els.modalTitle.textContent = issue ? "Edit Issue" : "New Issue";

  els.modalForm.innerHTML = `
    <div class="form-row">
      <label>
        <span>Parent Bucket</span>
        <select name="bucketId" required>
          ${db.buckets.map((bucket) => `
            <option value="${bucket.id}" ${bucket.id === selectedBucketId ? "selected" : ""}>${escapeHtml(bucket.name)}</option>
          `).join("")}
        </select>
      </label>

      <label>
        <span>Issue Title</span>
        <input name="title" required maxlength="120" value="${escapeAttr(issue?.title || "")}" placeholder="e.g. Trading discipline" />
      </label>
    </div>

    <label>
      <span>Short Description</span>
      <textarea name="description" placeholder="What is this ongoing issue thread?">${escapeHtml(issue?.description || "")}</textarea>
    </label>

    <div class="form-row">
      <label>
        <span>Status</span>
        <select name="status">
          ${STATUS_OPTIONS.map((opt) => `<option ${opt === (issue?.status || "Active") ? "selected" : ""}>${opt}</option>`).join("")}
        </select>
      </label>

      <label>
        <span>Direction of Travel</span>
        <select name="direction">
          ${DIRECTION_OPTIONS.map((opt) => `<option ${opt === (issue?.direction || "Mixed") ? "selected" : ""}>${opt}</option>`).join("")}
        </select>
      </label>
    </div>

    <div class="form-row">
      <label>
        <span>Priority</span>
        <select name="priority">
          ${PRIORITY_OPTIONS.map((opt) => `<option ${opt === (issue?.priority || "Medium") ? "selected" : ""}>${opt}</option>`).join("")}
        </select>
      </label>

      <label>
        <span>Start Date</span>
        <input name="startDate" type="date" value="${escapeAttr(issue?.startDate || today())}" />
      </label>
    </div>

    <label>
      <span>Tags</span>
      <input name="tags" maxlength="180" value="${escapeAttr(issue?.tags || "")}" placeholder="Comma-separated tags" />
      <p class="help-text">Example: regulation, finance, relationship, health</p>
    </label>

    <label>
      <span>Pin Issue</span>
      <select name="pinned">
        <option value="false" ${issue?.pinned ? "" : "selected"}>No</option>
        <option value="true" ${issue?.pinned ? "selected" : ""}>Yes</option>
      </select>
    </label>

    <div class="submit-row">
      <button type="button" class="ghost-btn" id="cancelModalBtn">Cancel</button>
      <button type="submit" class="primary-btn">${issue ? "Save Issue" : "Create Issue"}</button>
    </div>
  `;

  openModal();

  document.getElementById("cancelModalBtn").addEventListener("click", closeModal);
  els.modalForm.onsubmit = (e) => {
    e.preventDefault();
    const form = new FormData(els.modalForm);

    const payload = {
      bucketId: String(form.get("bucketId")),
      title: String(form.get("title")).trim(),
      description: String(form.get("description")).trim(),
      status: String(form.get("status")),
      direction: String(form.get("direction")),
      priority: String(form.get("priority")),
      startDate: String(form.get("startDate")),
      tags: String(form.get("tags")).trim(),
      pinned: String(form.get("pinned")) === "true"
    };

    if (!payload.title) {
      toast("Issue title is required.");
      return;
    }

    if (issue) {
      Object.assign(issue, payload, { updatedAt: new Date().toISOString() });
      toast("Issue updated.");
    } else {
      const newIssue = {
        id: makeId("issue"),
        ...payload,
        createdAt: new Date().toISOString()
      };
      db.issues.unshift(newIssue);
      db.ui.selectedBucketId = newIssue.bucketId;
      db.ui.selectedIssueId = newIssue.id;
      toast("Issue created.");
    }

    persist();
    closeModal();
    render();
  };
}

function openInstanceModal(instanceId = null, presetIssueId = null) {
  if (!db.issues.length) {
    toast("Create an issue first.");
    return;
  }

  const inst = instanceId ? getInstance(instanceId) : null;
  const issueId = inst?.issueId || presetIssueId || db.ui.selectedIssueId || db.issues[0]?.id || "";

  els.modalTitle.textContent = inst ? "Edit Development" : "New Development";

  els.modalForm.innerHTML = `
    <div class="form-row">
      <label>
        <span>Parent Issue</span>
        <select name="issueId" required>
          ${db.issues.map((issue) => {
            const bucket = getBucket(issue.bucketId);
            return `<option value="${issue.id}" ${issue.id === issueId ? "selected" : ""}>${escapeHtml(bucket?.name || "Bucket")} → ${escapeHtml(issue.title)}</option>`;
          }).join("")}
        </select>
      </label>

      <label>
        <span>Date</span>
        <input name="date" type="date" value="${escapeAttr(inst?.date || today())}" required />
      </label>
    </div>

    <label>
      <span>Title</span>
      <input name="title" required maxlength="120" value="${escapeAttr(inst?.title || "")}" placeholder="e.g. Difficult conversation on March 17" />
    </label>

    <label>
      <span>What Happened</span>
      <textarea name="whatHappened" required placeholder="Record the development, flare-up, win, or movement in the issue.">${escapeHtml(inst?.whatHappened || "")}</textarea>
    </label>

    <div class="form-row">
      <label>
        <span>Impact</span>
        <select name="impact">
          ${IMPACT_OPTIONS.map((opt) => `<option ${opt === (inst?.impact || "Neutral") ? "selected" : ""}>${opt}</option>`).join("")}
        </select>
      </label>

      <label>
        <span>Significance</span>
        <select name="significance">
          ${SIGNIFICANCE_OPTIONS.map((opt) => `<option ${opt === (inst?.significance || "Medium") ? "selected" : ""}>${opt}</option>`).join("")}
        </select>
      </label>
    </div>

    <div class="form-row">
      <label>
        <span>Link Reference</span>
        <input name="linkReference" maxlength="180" value="${escapeAttr(inst?.linkReference || "")}" placeholder="Optional link to Episode Log / Insight / Artifact" />
      </label>

      <label>
        <span>Source</span>
        <select name="source">
          <option value="">None</option>
          ${SOURCE_OPTIONS.map((opt) => `<option ${opt === (inst?.source || "") ? "selected" : ""}>${opt}</option>`).join("")}
        </select>
      </label>
    </div>

    <label>
      <span>Notes</span>
      <textarea name="notes" placeholder="Optional supporting notes">${escapeHtml(inst?.notes || "")}</textarea>
    </label>

    <div class="submit-row">
      <button type="button" class="ghost-btn" id="cancelModalBtn">Cancel</button>
      <button type="submit" class="primary-btn">${inst ? "Save Development" : "Create Development"}</button>
    </div>
  `;

  openModal();

  document.getElementById("cancelModalBtn").addEventListener("click", closeModal);
  els.modalForm.onsubmit = (e) => {
    e.preventDefault();
    const form = new FormData(els.modalForm);

    const payload = {
      issueId: String(form.get("issueId")),
      date: String(form.get("date")),
      title: String(form.get("title")).trim(),
      whatHappened: String(form.get("whatHappened")).trim(),
      impact: String(form.get("impact")),
      significance: String(form.get("significance")),
      linkReference: String(form.get("linkReference")).trim(),
      source: String(form.get("source")).trim(),
      notes: String(form.get("notes")).trim()
    };

    if (!payload.title || !payload.whatHappened) {
      toast("Title and What Happened are required.");
      return;
    }

    if (inst) {
      Object.assign(inst, payload, { updatedAt: new Date().toISOString() });
      db.ui.selectedIssueId = inst.issueId;
      db.ui.selectedBucketId = getIssue(inst.issueId)?.bucketId || db.ui.selectedBucketId;
      toast("Development updated.");
    } else {
      const newInst = {
        id: makeId("instance"),
        ...payload,
        createdAt: new Date().toISOString()
      };
      db.instances.unshift(newInst);
      db.ui.selectedIssueId = newInst.issueId;
      db.ui.selectedBucketId = getIssue(newInst.issueId)?.bucketId || db.ui.selectedBucketId;
      toast("Development created.");
    }

    persist();
    closeModal();
    render();
  };
}

function openModal() {
  els.modalOverlay.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeModal() {
  els.modalOverlay.classList.add("hidden");
  els.modalForm.innerHTML = "";
  document.body.style.overflow = "";
}

function deleteBucket(bucketId) {
  const bucket = getBucket(bucketId);
  if (!bucket) return;

  const issuesInBucket = db.issues.filter((i) => i.bucketId === bucketId);
  const instancesCount = issuesInBucket.reduce((sum, issue) => sum + getInstancesForIssue(issue.id).length, 0);

  const ok = window.confirm(
    `Delete bucket "${bucket.name}"?\n\nThis will also delete ${issuesInBucket.length} issue(s) and ${instancesCount} development(s).`
  );
  if (!ok) return;

  const issueIds = issuesInBucket.map((i) => i.id);
  db.instances = db.instances.filter((inst) => !issueIds.includes(inst.issueId));
  db.issues = db.issues.filter((i) => i.bucketId !== bucketId);
  db.buckets = db.buckets.filter((b) => b.id !== bucketId);

  if (db.ui.selectedBucketId === bucketId) db.ui.selectedBucketId = db.buckets[0]?.id || null;
  if (!getIssue(db.ui.selectedIssueId)) db.ui.selectedIssueId = null;

  persist();
  render();
  toast("Bucket deleted.");
}

function deleteIssue(issueId) {
  const issue = getIssue(issueId);
  if (!issue) return;

  const count = getInstancesForIssue(issueId).length;
  const ok = window.confirm(
    `Delete issue "${issue.title}"?\n\nThis will also delete ${count} development(s).`
  );
  if (!ok) return;

  db.instances = db.instances.filter((inst) => inst.issueId !== issueId);
  db.issues = db.issues.filter((i) => i.id !== issueId);

  if (db.ui.selectedIssueId === issueId) {
    const remaining = db.issues.filter((i) => i.bucketId === issue.bucketId);
    db.ui.selectedIssueId = remaining[0]?.id || null;
  }

  persist();
  render();
  toast("Issue deleted.");
}

function deleteInstance(instanceId) {
  const inst = getInstance(instanceId);
  if (!inst) return;

  const ok = window.confirm(`Delete development "${inst.title}"?`);
  if (!ok) return;

  db.instances = db.instances.filter((i) => i.id !== instanceId);
  persist();
  render();
  toast("Development deleted.");
}

function clearFilters() {
  els.filterText.value = "";
  els.filterBucket.value = "";
  els.filterStatus.value = "";
  els.filterDirection.value = "";
  els.filterPriority.value = "";
  els.filterImpact.value = "";
  els.filterSignificance.value = "";
  els.sortIssues.value = "priority-desc";
  els.sortInstances.value = "date-desc";
  render();
}

function exportJSON() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `issues-board-export-${today()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("JSON export downloaded.");
}

function importJSON(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || !Array.isArray(parsed.buckets) || !Array.isArray(parsed.issues) || !Array.isArray(parsed.instances)) {
        throw new Error("Invalid format");
      }

      db = {
        buckets: parsed.buckets,
        issues: parsed.issues,
        instances: parsed.instances,
        ui: {
          selectedBucketId: parsed.ui?.selectedBucketId || parsed.buckets[0]?.id || null,
          selectedIssueId: parsed.ui?.selectedIssueId || parsed.issues[0]?.id || null,
          recentCollapsed: Boolean(parsed.ui?.recentCollapsed),
          issuesCollapsed: Boolean(parsed.ui?.issuesCollapsed),
          detailCollapsed: Boolean(parsed.ui?.detailCollapsed)
        }
      };

      persist();
      render();
      toast("JSON import complete.");
    } catch (err) {
      toast("Import failed. Please use a valid Issues Board JSON file.");
      console.error(err);
    } finally {
      event.target.value = "";
    }
  };
  reader.readAsText(file);
}

function seedIfEmpty() {
  if (db.buckets.length || db.issues.length || db.instances.length) return;

  const healthBucket = { id: makeId("bucket"), name: "Health", description: "Body, sleep, exercise, regulation, recovery.", createdAt: new Date().toISOString() };
  const relationshipsBucket = { id: makeId("bucket"), name: "Relationships", description: "Communication, compatibility, repair, connection.", createdAt: new Date().toISOString() };
  const financesBucket = { id: makeId("bucket"), name: "Finances", description: "Cash flow, debt, trading behavior, income stability.", createdAt: new Date().toISOString() };

  const regulationIssue = {
    id: makeId("issue"),
    bucketId: healthBucket.id,
    title: "Regulation",
    description: "Tracking what helps or disrupts nervous system stability.",
    status: "Improving",
    direction: "Improving",
    priority: "High",
    startDate: today(),
    tags: "regulation, swim, baseline",
    pinned: true,
    createdAt: new Date().toISOString()
  };

  const communicationIssue = {
    id: makeId("issue"),
    bucketId: relationshipsBucket.id,
    title: "Katz communication",
    description: "Ongoing communication friction and improvement patterns.",
    status: "Active",
    direction: "Mixed",
    priority: "High",
    startDate: today(),
    tags: "communication, relationship",
    pinned: false,
    createdAt: new Date().toISOString()
  };

  const cashFlowIssue = {
    id: makeId("issue"),
    bucketId: financesBucket.id,
    title: "Low cash flow before payday",
    description: "Tracking short-term pressure, clarity, and stabilizing steps.",
    status: "Active",
    direction: "Static",
    priority: "Critical",
    startDate: today(),
    tags: "cash flow, payday, stress",
    pinned: true,
    createdAt: new Date().toISOString()
  };

  const sampleInstances = [
    {
      id: makeId("instance"),
      issueId: regulationIssue.id,
      date: today(),
      title: "800m freestyle improved regulation",
      whatHappened: "Swimming helped create a calmer, more integrated state and reduced internal noise.",
      impact: "Positive",
      significance: "High",
      notes: "Useful to track as repeatable intervention.",
      linkReference: "",
      source: "Observation",
      createdAt: new Date().toISOString()
    },
    {
      id: makeId("instance"),
      issueId: communicationIssue.id,
      date: today(),
      title: "Difficult conversation",
      whatHappened: "A conversation became more intense after feeling unheard, but later reflection clarified the underlying pattern.",
      impact: "Negative",
      significance: "High",
      notes: "Important distinction between love and communication compatibility.",
      linkReference: "",
      source: "Conversation",
      createdAt: new Date().toISOString()
    },
    {
      id: makeId("instance"),
      issueId: cashFlowIssue.id,
      date: today(),
      title: "Pre-payday cash pressure",
      whatHappened: "Cash position felt tight, increasing stress and narrowing flexibility before the next inflow.",
      impact: "Negative",
      significance: "Major",
      notes: "Need to observe whether pressure affects trading decisions.",
      linkReference: "",
      source: "Observation",
      createdAt: new Date().toISOString()
    }
  ];

  db.buckets = [healthBucket, relationshipsBucket, financesBucket];
  db.issues = [regulationIssue, communicationIssue, cashFlowIssue];
  db.instances = sampleInstances;
  db.ui.selectedBucketId = healthBucket.id;
  db.ui.selectedIssueId = regulationIssue.id;
  persist();
}

function getBucket(id) {
  return db.buckets.find((b) => b.id === id) || null;
}

function getIssue(id) {
  return db.issues.find((i) => i.id === id) || null;
}

function getInstance(id) {
  return db.instances.find((i) => i.id === id) || null;
}

function getInstancesForIssue(issueId) {
  return db.instances.filter((i) => i.issueId === issueId);
}

function getLatestInstance(issueId) {
  return getInstancesForIssue(issueId).sort((a, b) => sortDateDesc(a.date, b.date))[0] || null;
}

function latestDateValue(issueId) {
  const latest = getLatestInstance(issueId);
  return latest ? new Date(latest.date).getTime() : 0;
}

function attentionScore(issue) {
  let score = 0;
  if (issue.status === "Escalating") score += 4;
  if (issue.direction === "Worsening") score += 3;
  if (issue.priority === "Critical") score += 4;
  if (issue.priority === "High") score += 2;
  if (issue.pinned) score += 1;
  return score;
}

function priorityWeight(priority) {
  return { Low: 1, Medium: 2, High: 3, Critical: 4 }[priority] || 0;
}

function sortDateDesc(a, b) {
  return new Date(b).getTime() - new Date(a).getTime();
}

function sortDateAsc(a, b) {
  return new Date(a).getTime() - new Date(b).getTime();
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw);
    return {
      buckets: Array.isArray(parsed.buckets) ? parsed.buckets : [],
      issues: Array.isArray(parsed.issues) ? parsed.issues : [],
      instances: Array.isArray(parsed.instances) ? parsed.instances : [],
      ui: {
        selectedBucketId: parsed.ui?.selectedBucketId || null,
        selectedIssueId: parsed.ui?.selectedIssueId || null,
        recentCollapsed: Boolean(parsed.ui?.recentCollapsed),
        issuesCollapsed: Boolean(parsed.ui?.issuesCollapsed),
        detailCollapsed: Boolean(parsed.ui?.detailCollapsed)
      }
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

function toggleTheme() {
  const next = document.body.classList.contains("dark") ? "light" : "dark";
  applyTheme(next);
  saveTheme(next);
}

function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");
}

function saveTheme(theme) {
  localStorage.setItem(THEME_KEY, theme);
}

function loadTheme() {
  return localStorage.getItem(THEME_KEY) || "light";
}

function today() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeClass(value) {
  return String(value || "").replace(/\s+/g, "-");
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString([], {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function truncate(text, length) {
  if (!text || text.length <= length) return text;
  return `${text.slice(0, length).trim()}…`;
}

function toast(message) {
  const existing = document.querySelector(".toast");
  if (existing) existing.remove();

  const div = document.createElement("div");
  div.className = "toast";
  div.textContent = message;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 2200);
}

function registerSW() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(console.error);
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll('"', "&quot;");
}