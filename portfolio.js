const projectCatalog = JSON.parse(document.querySelector('#project-catalog').textContent);
const grid = document.querySelector('#project-grid');
const empty = document.querySelector('#empty');
const themeToggle = document.querySelector('#theme-toggle');
const searchInput = document.querySelector('#project-search');
const clearSearchButton = document.querySelector('#clear-search');
const resultCount = document.querySelector('#project-results');
const filterButtons = Array.from(document.querySelectorAll('.filters button'));
const viewButtons = Array.from(document.querySelectorAll('.view-toggle button'));
const numberFormatter = new Intl.NumberFormat('en-US');
const hiddenProjects = new Set(['nlp-sequence-modeling','ecommerce-llm-eval-pipeline','customer-churn-ml-analysis']);
const starIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.5-4.4 6.3-.9z"/></svg>';
// GitHub outline from Feather Icons (MIT); see assets/icons/feather-LICENSE.txt.
const githubIcon = '<svg class="project-github-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg>';
const flipIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>';
let projects = [];
let filter = 'All';
let projectsLoaded = false;
let projectView = 'grid';
let flippedCard = null;
try {
  if (localStorage.getItem('portfolio-view') === 'compact') projectView = 'compact';
} catch {}

function syncProjectView() {
  grid.dataset.view = projectView;
  viewButtons.forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.view === projectView));
  });
}
syncProjectView();
viewButtons.forEach(button => {
  button.addEventListener('click', () => {
    projectView = button.dataset.view === 'compact' ? 'compact' : 'grid';
    syncProjectView();
    try { localStorage.setItem('portfolio-view', projectView); } catch {}
  });
});

function escapeHtml(value = '') {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[character]));
}

function syncThemeButton() {
  const label = document.documentElement.dataset.theme === 'dark' ? 'Use light theme' : 'Use dark theme';
  themeToggle.setAttribute('aria-label', label);
  themeToggle.setAttribute('title', label);
}
syncThemeButton();
themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('portfolio-theme', next); } catch {}
  syncThemeButton();
});

function categoryFor(repository) {
  const curatedCategory = catalogEntry(repository)?.category;
  if (curatedCategory) return curatedCategory;
  const text = `${repository.name} ${repository.description || ''}`.toLowerCase();
  if (/rag|evaluation|eval|financebench|judge|benchmark/.test(text)) return 'RAG & Eval';
  if (/agent|assistant|copilot/.test(text)) return 'LLM & Agents';
  if (/h100|gpu|cuda|ddp|distributed|quantization|vllm/.test(text)) return 'GPU & Infra';
  if (/llm|gpt|finetun|attention|repository-summarizer/.test(text)) return 'LLM & Agents';
  if (/nlp|pytorch|churn|vision|language|classification|sequence/.test(text)) return 'ML & NLP';
  return 'Apps';
}

function catalogEntry(project) {
  const slug = project.name === 'fate' ? 'fate-solana-games' : project.name;
  return projectCatalog[slug];
}

function presentationFor(project) {
  const curated = catalogEntry(project);
  const summary = curated?.summary || project.description || 'A public engineering project by Sapir Pirski.';
  return {
    title: curated?.title || project.name,
    summary,
    skills: curated?.skills || [],
    cover: curated?.coverImage || curated?.detailImage || 'assets/projects/covers/project.svg',
    coverTitle: curated?.titleOverlay ? curated.coverTitle : [],
    back: curated?.back || {overview:summary, highlights:[]},
  };
}

function starCount(project, title) {
  const available = Number.isInteger(project.stargazers_count) && project.stargazers_count >= 0;
  const count = available ? numberFormatter.format(project.stargazers_count) : '—';
  const label = available ? `${title}: ${count} GitHub ${project.stargazers_count === 1 ? 'star' : 'stars'}` : `${title}: GitHub star count unavailable`;
  return `<a class="repo-stars" href="${escapeHtml(project.html_url)}/stargazers" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${starIcon}<span aria-hidden="true">${count}</span></a>`;
}

function technologyStack(skills) {
  return `<div class="card-stack">
    ${skills.length ? `<ul class="skill-list" aria-label="Project technology stack">${skills.map(skill => `<li>${escapeHtml(skill)}</li>`).join('')}</ul>` : ''}
  </div>`;
}

function normalizedText(value) {
  return String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function searchableText(project) {
  const {title, summary, skills, back} = presentationFor(project);
  return normalizedText([title, summary, ...skills, back.overview, ...back.highlights].join(' '));
}

function updateFilterSelection() {
  filterButtons.forEach(button => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function render() {
  clearSearchButton.hidden = searchInput.value.length === 0;
  if (!projectsLoaded) return;
  const terms = normalizedText(searchInput.value).split(' ').filter(Boolean);
  const matching = projects.filter(project => terms.every(term => project.searchText.includes(term)));
  const visible = matching.filter(project => filter === 'All' || project.category === filter);
  filterButtons.forEach(button => {
    const count = matching.filter(project => button.dataset.filter === 'All' || project.category === button.dataset.filter).length;
    button.querySelector('.filter-count').textContent = numberFormatter.format(count);
    button.setAttribute('aria-label', `${button.dataset.filter}, ${count} ${count === 1 ? 'project' : 'projects'}`);
  });
  flippedCard = null;
  grid.innerHTML = visible.map((project, index) => {
    const {title, summary, skills, cover, coverTitle, back} = presentationFor(project);
    return `<article class="project-card" data-category="${escapeHtml(project.category)}" data-flipped="false" aria-labelledby="project-${project.id}">
      <div class="card-inner">
      <div class="card-front" id="project-front-${project.id}" aria-hidden="false">
      <button class="card-visual" type="button" data-flip-card aria-label="Read details about ${escapeHtml(title)}" aria-controls="project-back-${project.id}" aria-expanded="false" title="Show details">
        <img src="${escapeHtml(cover)}" alt="" width="1440" height="810" loading="${index < 2 ? 'eager' : 'lazy'}" fetchpriority="${index === 0 ? 'high' : 'auto'}" decoding="async">
        ${coverTitle.length ? `<span class="cover-heading" aria-hidden="true">${coverTitle.map(line => `<span>${escapeHtml(line)}</span>`).join('')}</span>` : ''}
        <span class="card-flip-control card-flip-hint" aria-hidden="true">${flipIcon}</span>
      </button>
      <div class="card-content">
        <div class="card-meta"><div class="card-meta-labels"><span class="card-category">${escapeHtml(project.category)}</span><span class="repo-language" data-language="${escapeHtml(project.language || '')}" title="Primary repository language reported by GitHub">${escapeHtml(project.language || 'Not reported')}</span></div>${starCount(project, title)}</div>
        <h3 id="project-${project.id}"><a href="${escapeHtml(project.html_url)}" class="project-title-link" aria-label="${escapeHtml(title)} on GitHub" title="View on GitHub">${escapeHtml(title)}&nbsp;${githubIcon}</a></h3>
        <p class="card-summary">${escapeHtml(summary)}</p>
        ${technologyStack(skills)}
      </div>
      </div>
      <div class="card-back" id="project-back-${project.id}" aria-hidden="true" inert>
        <div class="card-back-heading"><span class="card-category">${escapeHtml(project.category)}</span><button class="card-flip-control" type="button" data-flip-card aria-label="Show ${escapeHtml(title)} cover" aria-controls="project-front-${project.id}" title="Show cover">${flipIcon}</button></div>
        <div class="card-back-body" role="region" aria-label="${escapeHtml(title)} details" tabindex="0">
        <h3>${escapeHtml(title)}</h3>
        <p class="card-summary">${escapeHtml(back.overview)}</p>
        ${back.highlights.length ? `<div class="card-detail-section"><h4>Project details</h4><ul class="card-focus">${back.highlights.map(highlight => `<li>${escapeHtml(highlight)}</li>`).join('')}</ul></div>` : ''}
        </div>
      </div>
      </div>
    </article>`;
  }).join('');
  empty.hidden = visible.length > 0;
  empty.textContent = projects.length ? 'No projects match. Try another search or category.' : 'No public projects to show yet.';
  const message = `${visible.length} of ${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`;
  if (resultCount.textContent !== message) resultCount.textContent = message;
}

function setCardFlipped(card, flipped) {
  const moveFocus = card.contains(document.activeElement) || (flipped && flippedCard?.contains(document.activeElement));
  if (flipped && flippedCard && flippedCard !== card) setCardFlipped(flippedCard, false);
  const front = card.querySelector('.card-front');
  const back = card.querySelector('.card-back');
  card.dataset.flipped = String(flipped);
  if (flipped) flippedCard = card;
  else if (flippedCard === card) flippedCard = null;
  front.inert = flipped;
  back.inert = !flipped;
  front.setAttribute('aria-hidden', String(flipped));
  back.setAttribute('aria-hidden', String(!flipped));
  front.querySelector('[data-flip-card]').setAttribute('aria-expanded', String(flipped));
  if (moveFocus) (flipped ? back : front).querySelector('[data-flip-card]').focus({preventScroll:true});
}

grid.addEventListener('click', event => {
  const card = event.target.closest('.project-card');
  if (!card) return;
  const trigger = event.target.closest('[data-flip-card]');
  if (!trigger && event.target.closest('a, button, input, textarea, select, [contenteditable]')) return;
  if (!trigger && document.getSelection?.()?.toString()) return;
  setCardFlipped(card, card.dataset.flipped !== 'true');
});

grid.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const card = event.target.closest('.project-card');
  if (card?.dataset.flipped !== 'true') return;
  event.preventDefault();
  setCardFlipped(card, false);
});

filterButtons.forEach(button => {
  button.addEventListener('click', () => {
    filter = filter === button.dataset.filter ? 'All' : button.dataset.filter;
    updateFilterSelection();
    render();
  });
});

searchInput.addEventListener('input', render);
function clearSearch() {
  searchInput.value = '';
  render();
  searchInput.focus();
}
clearSearchButton.addEventListener('click', clearSearch);
searchInput.addEventListener('keydown', event => {
  if (event.key === 'Escape' && searchInput.value) {
    event.preventDefault();
    clearSearch();
  }
});

fetch('https://api.github.com/users/sapir-pirski/repos?per_page=100&sort=updated&direction=desc')
  .then(response => {
    if (!response.ok) throw new Error('Repository metadata unavailable');
    return response.json();
  })
  .then(data => {
    projects = data.filter(project => !project.fork && !project.archived && project.name !== 'sapir-pirski.github.io' && !hiddenProjects.has(project.name))
      .map(project => ({...project, category:categoryFor(project), searchText:searchableText(project)}))
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    projectsLoaded = true;
    render();
  })
  .catch(() => {
    resultCount.textContent = 'Projects unavailable';
    searchInput.disabled = true;
    filterButtons.forEach(button => { button.disabled = true; });
    clearSearchButton.hidden = true;
    grid.innerHTML = '<p class="loading">Projects are temporarily unavailable. <a href="https://github.com/sapir-pirski">View them on GitHub</a></p>';
  });
