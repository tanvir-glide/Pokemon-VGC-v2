// Pokémon Team Builder logic. The page shell lives in team-builder.html;
// shared helpers (showToast) come from js/common.js.

const API_URL = window.location.origin;

const DEFAULT_EVS = { hp: 0, attack: 0, defence: 0, sp_atk: 0, sp_def: 0, spd: 0 };
const DEFAULT_IVS = { hp: 31, attack: 31, defence: 31, sp_atk: 31, sp_def: 31, spd: 31 };

// Fallbacks; replaced by the /items and /natures endpoints when reachable.
let commonItems = [
  'Leftovers', 'Choice Band', 'Choice Specs', 'Choice Scarf',
  'Life Orb', 'Assault Vest', 'Focus Sash', 'Black Sludge',
  'Heavy-Duty Boots', 'Rocky Helmet', 'Air Balloon', 'Eject Button',
  'Sitrus Berry', 'Lum Berry', 'Weakness Policy', 'Iron Ball'
];
let natures = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
  'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
  'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'
];

class TeamPokemon {
  constructor(pokemonData) {
    this.id = pokemonData.id;
    this.name = pokemonData.name;
    this.types = pokemonData.types || [];
    this.abilities = pokemonData.abilities || [];
    this.moves = pokemonData.moves || [];
    this.stats = pokemonData.stats || {};
    this.level = 50;
    this.ability = this.abilities[0] || '';
    this.item = '';
    this.selectedMoves = ['', '', '', ''];
    this.evs = { ...DEFAULT_EVS };
    this.ivs = { ...DEFAULT_IVS };
    this.nature = 'Hardy';
  }
}

// Rebuild a TeamPokemon from a /team/load payload.
function restoreTeamPokemon(saved, moves) {
  const pokemon = new TeamPokemon({
    id: saved.id,
    name: saved.name,
    types: saved.types,
    abilities: saved.abilities,
    moves: moves || [],
    stats: saved.stats,
  });
  pokemon.level = saved.level || 50;
  pokemon.ability = saved.ability || pokemon.ability;
  pokemon.item = saved.item || '';
  pokemon.selectedMoves = ['', '', '', ''].map((_, i) => saved.selectedMoves?.[i] || '');
  pokemon.nature = saved.nature || 'Hardy';
  pokemon.gender = saved.gender || 'N';
  pokemon.shiny = !!saved.shiny;
  pokemon.evs = { ...DEFAULT_EVS, ...saved.evs };
  pokemon.ivs = { ...DEFAULT_IVS, ...saved.ivs };
  return pokemon;
}

let currentTeam = Array(6).fill(null);
let allPokemon = [];
let currentEditSlot = null;
let targetSlotForAdd = null; // slot chosen before searching

// --- Reference data (items, natures) ---

async function loadReferenceData() {
  try {
    const [itemsRes, naturesRes] = await Promise.all([
      fetch(`${API_URL}/items`),
      fetch(`${API_URL}/natures`),
    ]);
    if (itemsRes.ok) commonItems = (await itemsRes.json()).map((i) => i.name);
    if (naturesRes.ok) natures = await naturesRes.json();
  } catch (e) {
    console.error('Using built-in item/nature lists:', e);
  }
}

// --- Team slots rendering ---

function initTeamSlots() {
  const teamContainer = document.getElementById('teamContainer');
  teamContainer.innerHTML = '';

  currentTeam.forEach((pokemon, index) => {
    const slot = document.createElement('div');
    slot.className = 'team-slot';
    slot.dataset.index = index;

    if (pokemon) {
      slot.innerHTML = createPokemonCardHTML(pokemon, index);
    } else {
      slot.classList.add('empty');
      slot.innerHTML = `
        <div class="add-icon">+</div>
        <div>Add Pokémon Slot ${index + 1}</div>
      `;
      slot.onclick = () => openPokemonSelector(index);
    }

    teamContainer.appendChild(slot);
  });

  updateTeamStats();
}

function createPokemonCardHTML(pokemon, index) {
  return `
    <div class="pokemon-card">
      <button class="remove-btn" onclick="removeFromTeam(${index})" title="Remove Pokémon">×</button>

      <div class="pokemon-header">
        <div class="pokemon-name">${pokemon.name}</div>
        <div class="pokemon-level">Lv. ${pokemon.level}</div>
      </div>

      <div class="pokemon-info-grid">
        <div class="pokemon-image">
          <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokemon.id}.png"
               alt="${pokemon.name}"
               onerror="this.src='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/0.png'">
        </div>

        <div class="pokemon-details">
          <div class="detail-section">
            <h3>Type ${pokemon.types.length > 1 ? 's' : ''}
              <button class="edit-btn" onclick="openEditModal(${index}, 'types')">Edit</button>
            </h3>
            <div class="types-container">
              ${pokemon.types.map((type) => `
                <span class="type-badge" style="background: ${getTypeColor(type)}">${type}</span>
              `).join('')}
            </div>
          </div>

          <div class="detail-section">
            <h3>Ability
              <button class="edit-btn" onclick="openEditModal(${index}, 'ability')">Edit</button>
            </h3>
            <div>${pokemon.ability || 'No ability selected'}</div>
          </div>

          <div class="detail-section">
            <h3>Held Item
              <button class="edit-btn" onclick="openEditModal(${index}, 'item')">Edit</button>
            </h3>
            <div>${pokemon.item || 'No item'}</div>
          </div>

          <div class="detail-section">
            <h3>Moveset (${pokemon.selectedMoves.filter((m) => m).length}/4)
              <button class="edit-btn" onclick="openEditModal(${index}, 'moves')">Edit</button>
            </h3>
            <div class="moves-grid">
              ${pokemon.selectedMoves.map((move, i) => `
                <div class="move-item">${move || `Move ${i + 1}`}</div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="card-footer">
        <button onclick="openEditModal(${index}, 'all')" class="btn btn-secondary btn-full">✏️ Edit Details</button>
      </div>
    </div>
  `;
}

// --- Search & add ---

async function fetchAllPokemon() {
  try {
    const response = await fetch(`${API_URL}/pokemon?search=`);
    allPokemon = await response.json();
  } catch (error) {
    console.error('Error fetching Pokémon:', error);
  }
}

// Choose a slot then scroll to search
function openPokemonSelector(slotIndex) {
  targetSlotForAdd = slotIndex;
  document.getElementById('pokemonSearch').focus();
  document.getElementById('pokemonSearch').scrollIntoView({ behavior: 'smooth', block: 'center' });
  showToast(`Select a Pokémon for slot ${slotIndex + 1}`, 'info');
}

async function searchPokemon() {
  const searchInput = document.getElementById('pokemonSearch').value.trim().toLowerCase();
  const resultsContainer = document.getElementById('searchResults');

  if (!searchInput) {
    resultsContainer.innerHTML = '<div class="empty-note">Enter a Pokémon name or type to search</div>';
    return;
  }

  try {
    const response = await fetch(`${API_URL}/pokemon?search=${encodeURIComponent(searchInput)}`);
    const data = await response.json();

    // Fall back to filtering the full local cache if the backend found nothing.
    const source = Array.isArray(data) && data.length ? data : allPokemon;
    const results = source.filter((pokemon) =>
      pokemon.name.toLowerCase().includes(searchInput) ||
      (pokemon.types || []).some((type) => type.toLowerCase().includes(searchInput))
    ).slice(0, 30);

    if (results.length === 0) {
      resultsContainer.innerHTML = '<div class="empty-note error-text">No Pokémon found</div>';
      return;
    }

    resultsContainer.innerHTML = results.map((pokemon) => `
      <div class="search-result-item" onclick="addToTeam(${pokemon.id})">
        <div class="result-name">${pokemon.name}</div>
        <div class="result-types">
          ${(pokemon.types || []).map((type) => `
            <span class="type-badge" style="background: ${getTypeColor(type)}; padding: 4px 10px; font-size: 11px;">${type}</span>
          `).join('')}
        </div>
        <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemon.id}.png"
             alt="${pokemon.name}"
             class="result-sprite"
             onerror="this.src='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/0.png'">
        <div class="result-id">ID: ${pokemon.id}</div>
      </div>
    `).join('');
  } catch (error) {
    console.error('Error searching Pokémon:', error);
    resultsContainer.innerHTML = '<div class="empty-note error-text">Error fetching Pokémon</div>';
  }
}

async function addToTeam(pokemonId, slotIndex = null) {
  const chosenSlot = slotIndex !== null ? slotIndex : (targetSlotForAdd !== null ? targetSlotForAdd : currentTeam.findIndex((slot) => slot === null));

  if (chosenSlot === -1) {
    showToast('Your team is full! Remove a Pokémon first.', 'warning');
    return;
  }
  if (currentTeam[chosenSlot]) {
    if (!confirm(`Replace ${currentTeam[chosenSlot].name} in slot ${chosenSlot + 1}?`)) return;
  }
  if (currentTeam.some((p) => p && p.id === pokemonId)) {
    showToast('This Pokémon is already in your team!', 'warning');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/pokemon/${pokemonId}`);
    const pokemonData = await response.json();
    if (pokemonData.error) {
      showToast('Pokémon not found!', 'error');
      return;
    }

    // Default moves: the first four the Pokémon can learn.
    pokemonData.moves = (pokemonData.moves || []).map((m) => m.name);
    const teamPokemon = new TeamPokemon(pokemonData);
    teamPokemon.selectedMoves = pokemonData.moves.slice(0, 4);

    currentTeam[chosenSlot] = teamPokemon;
    initTeamSlots();
    targetSlotForAdd = null;

    document.getElementById('pokemonSearch').value = '';
    document.getElementById('searchResults').innerHTML = '<div class="empty-note">Search for more Pokémon...</div>';
  } catch (error) {
    console.error('Error adding Pokémon to team:', error);
    showToast('Error adding Pokémon to team', 'error');
  }
}

// --- Edit modal ---

function openEditModal(slotIndex, section = 'all') {
  const pokemon = currentTeam[slotIndex];
  if (!pokemon) return;

  currentEditSlot = slotIndex;
  const show = (s) => section === 'all' || section === s;

  let modalHTML = `
    <h2 class="modal-title">Editing ${pokemon.name}</h2>
    <div class="modal-body">
      <div class="modal-sprite">
        <img src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokemon.id}.png"
             alt="${pokemon.name}">
      </div>
      <div class="modal-fields">
  `;

  if (show('basics')) {
    modalHTML += `
      <div class="modal-group">
        <h3 class="modal-heading">Level &amp; Nature</h3>
        <div class="modal-row-2">
          <div>
            <label>Level:</label>
            <input type="number" id="editLevel" class="modal-input" value="${pokemon.level}" min="1" max="100">
          </div>
          <div>
            <label>Nature:</label>
            <select id="editNature" class="modal-input">
              ${natures.map((nature) => `<option value="${nature}" ${nature === pokemon.nature ? 'selected' : ''}>${nature}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>
    `;
  }

  if (show('ability')) {
    modalHTML += `
      <div class="modal-group">
        <h3 class="modal-heading">Ability</h3>
        <select id="editAbility" class="modal-input">
          ${pokemon.abilities.map((ability) => `<option value="${ability}" ${ability === pokemon.ability ? 'selected' : ''}>${ability}</option>`).join('')}
        </select>
      </div>
    `;
  }

  if (show('item')) {
    modalHTML += `
      <div class="modal-group">
        <h3 class="modal-heading">Held Item</h3>
        <select id="editItem" class="modal-input">
          <option value="">No Item</option>
          ${commonItems.map((item) => `<option value="${item}" ${item === pokemon.item ? 'selected' : ''}>${item}</option>`).join('')}
        </select>
      </div>
    `;
  }

  if (show('moves')) {
    modalHTML += `
      <div class="modal-group">
        <h3 class="modal-heading">Moveset</h3>
        ${[1, 2, 3, 4].map((i) => `
          <div class="modal-move-row">
            <label class="modal-move-label">Move ${i}:</label>
            <select id="editMove${i}" class="modal-input">
              <option value="">-- Select Move --</option>
              ${pokemon.moves.map((move) => `
                <option value="${move.name}" ${move.name === pokemon.selectedMoves[i - 1] ? 'selected' : ''}>
                  ${move.name} (${move.type}/${move.category}/${move.power || '--'})
                </option>
              `).join('')}
            </select>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (section === 'all') {
    modalHTML += `
      <div class="stat-editor">
        <h3 class="modal-heading">💪 Effort Values (EVs)</h3>
        <p class="stat-hint">Max 510 total • 252 per stat</p>
        <div class="stat-grid">
          ${statGrid('editEV', pokemon.evs, 'updateEVTracker()')}
        </div>
        <div class="ev-tracker">
          <div class="ev-tracker-bar"><div class="ev-tracker-fill" id="evTracker" style="width: 0%;"></div></div>
          <div class="ev-tracker-text" id="evTrackerText">0 / 510</div>
        </div>
      </div>

      <div class="stat-editor">
        <h3 class="modal-heading">🎯 Individual Values (IVs)</h3>
        <p class="stat-hint">Default: 31 each (max stat)</p>
        <div class="stat-grid">
          ${statGrid('editIV', pokemon.ivs)}
        </div>
      </div>
    `;
  }

  modalHTML += `
      </div>
    </div>
    <div class="modal-actions">
      <button onclick="savePokemonEdits()" class="btn btn-primary">💾 Save Changes</button>
      <button onclick="closeModal()" class="btn btn-secondary">Cancel</button>
    </div>
  `;

  document.getElementById('modalContent').innerHTML = modalHTML;
  document.getElementById('editModal').style.display = 'block';

  if (section === 'all') updateEVTracker();
}

// The six editable stats: input id suffix, JS field name and display label.
const STAT_FIELDS = [
  { suffix: 'HP', field: 'hp', label: 'HP' },
  { suffix: 'ATK', field: 'attack', label: 'ATK' },
  { suffix: 'DEF', field: 'defence', label: 'DEF' },
  { suffix: 'SPA', field: 'sp_atk', label: 'SP.ATK' },
  { suffix: 'SPD', field: 'sp_def', label: 'SP.DEF' },
  { suffix: 'SPE', field: 'spd', label: 'SPD' },
];

function statGrid(prefix, values, oninput) {
  return STAT_FIELDS.map(({ suffix, field, label }) => `
    <div class="stat-input-group">
      <label>${label}</label>
      <input type="number" id="${prefix}${suffix}" class="modal-input" value="${values[field] ?? ''}" min="0" ${oninput ? `oninput="${oninput}"` : ''}>
    </div>
  `).join('');
}

// Read the six stat inputs of a group (EV or IV) by id prefix.
function readStatInputs(prefix) {
  const stats = {};
  for (const { suffix, field } of STAT_FIELDS) {
    stats[field] = parseInt(document.getElementById(`${prefix}${suffix}`)?.value) || 0;
  }
  return stats;
}

function updateEVTracker() {
  const evs = readStatInputs('editEV');
  const totalEV = Object.values(evs).reduce((sum, v) => sum + v, 0);
  const maxEV = 510;
  const percentage = Math.min((totalEV / maxEV) * 100, 100);

  const tracker = document.getElementById('evTracker');
  const text = document.getElementById('evTrackerText');
  if (!tracker || !text) return;

  tracker.style.width = percentage + '%';
  tracker.textContent = totalEV > 0 ? totalEV : '';
  if (totalEV > maxEV) {
    tracker.classList.add('warning');
    text.style.color = '#f44336';
    text.textContent = `${totalEV} / ${maxEV} ⚠️ EXCEEDS LIMIT`;
  } else {
    tracker.classList.remove('warning');
    text.style.color = '#ffd84d';
    text.textContent = `${totalEV} / ${maxEV}`;
  }
}

function savePokemonEdits() {
  if (currentEditSlot === null) return;
  const pokemon = currentTeam[currentEditSlot];

  pokemon.level = parseInt(document.getElementById('editLevel')?.value) || 50;
  pokemon.nature = document.getElementById('editNature')?.value || 'Hardy';
  pokemon.ability = document.getElementById('editAbility')?.value || '';
  pokemon.item = document.getElementById('editItem')?.value || '';
  pokemon.selectedMoves = [1, 2, 3, 4].map((i) => document.getElementById(`editMove${i}`)?.value || '');

  const evs = readStatInputs('editEV');
  if (Object.values(evs).reduce((sum, v) => sum + v, 0) > 510) {
    showToast('EV total exceeds 510! Please adjust.', 'warning');
    return;
  }
  pokemon.evs = evs;

  const ivs = readStatInputs('editIV');
  for (const key of Object.keys(ivs)) if (!ivs[key]) ivs[key] = 31;
  pokemon.ivs = ivs;

  closeModal();
  initTeamSlots();
  showToast(`✓ ${pokemon.name} updated!`, 'success');
}

function closeModal() {
  document.getElementById('editModal').style.display = 'none';
  currentEditSlot = null;
}

function removeFromTeam(slotIndex) {
  if (confirm(`Remove ${currentTeam[slotIndex].name} from your team?`)) {
    currentTeam[slotIndex] = null;
    initTeamSlots();
  }
}

// --- Team statistics ---

const TYPE_COLORS = {
  'Normal': '#A8A878', 'Fire': '#F08030', 'Water': '#6890F0', 'Grass': '#78C850',
  'Electric': '#F8D030', 'Ice': '#98D8D8', 'Fighting': '#C03028', 'Poison': '#A040A0',
  'Ground': '#E0C068', 'Flying': '#A890F0', 'Psychic': '#F85888', 'Bug': '#A8B820',
  'Rock': '#B8A038', 'Ghost': '#705898', 'Dark': '#705848', 'Dragon': '#7038F8',
  'Steel': '#B8B8D0', 'Fairy': '#EE99AC',
};

function getTypeColor(type) {
  return TYPE_COLORS[type] || '#777';
}

function updateTeamStats() {
  const teamStats = document.getElementById('teamStats');
  const typeCoverage = document.getElementById('typeCoverage');
  const teamPokemon = currentTeam.filter((p) => p);

  if (teamPokemon.length === 0) {
    teamStats.innerHTML = '<div class="empty-note full-span">Add Pokémon to your team to see statistics</div>';
    typeCoverage.innerHTML = '<div class="empty-note">No type coverage yet</div>';
    return;
  }

  const statKeys = Object.keys(DEFAULT_EVS);
  const totals = Object.fromEntries(statKeys.map((k) => [k, 0]));
  const typeSet = new Set();
  const allMoves = new Set();

  teamPokemon.forEach((pokemon) => {
    statKeys.forEach((stat) => { totals[stat] += pokemon.stats?.[stat] || 0; });
    (pokemon.types || []).forEach((type) => typeSet.add(type));
    (pokemon.selectedMoves || []).filter(Boolean).forEach((move) => allMoves.add(move));
  });

  const count = teamPokemon.length;
  teamStats.innerHTML = statKeys.map((stat) => {
    const average = Math.round(totals[stat] / count);
    return `
      <div class="stat-item">
        <div class="stat-name">${stat.toUpperCase().replace('_', ' ')}</div>
        <div class="stat-value">${average}</div>
      </div>
    `;
  }).join('');

  typeCoverage.innerHTML = Array.from(typeSet).map((type) => `
    <div class="type-coverage-item" style="background: ${getTypeColor(type)}"><span>${type}</span></div>
  `).join('');

  if (allMoves.size > 0) {
    typeCoverage.innerHTML += `
      <div class="full-span moves-summary">
        <div class="moves-summary-title">Total Unique Moves: ${allMoves.size}</div>
        <div class="moves-summary-list">${Array.from(allMoves).join(', ')}</div>
      </div>
    `;
  }
}

// --- Save / load / delete teams ---

function saveTeam() {
  const teamCount = currentTeam.filter((p) => p).length;
  if (teamCount === 0) {
    showToast('Your team is empty! Add some Pokémon first.', 'warning');
    return;
  }

  const teamName = prompt('Enter a name for this team:', `Team ${new Date().toLocaleDateString()}`);
  if (!teamName || teamName.trim() === '') {
    showToast('Team name is required.', 'warning');
    return;
  }

  authFetch(`${API_URL}/team/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      teamName: teamName.trim(),
      format: 'VGC',
      teamData: currentTeam.map((pokemon) => pokemon ? {
        id: pokemon.id,
        name: pokemon.name,
        level: pokemon.level,
        ability: pokemon.ability,
        item: pokemon.item,
        selectedMoves: pokemon.selectedMoves,
        nature: pokemon.nature,
        evs: pokemon.evs,
        ivs: pokemon.ivs,
        gender: pokemon.gender || 'N',
        shiny: pokemon.shiny || false,
      } : null),
    }),
  })
    .then(async (res) => {
      if (!res) throw new Error('Session expired');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      showToast(`✓ Team "${teamName}" saved! (${teamCount} Pokémon)`, 'success');
      loadTeamsListUI();
    })
    .catch((err) => {
      console.error('Save error:', err);
      showToast(`Error saving to database: ${err.message}`, 'error');
      if ((err.message || '').toLowerCase().includes('session')) logout();
    });
}

// Load a team by name (or the most recent team when no name is given).
async function loadTeam(teamName = '') {
  const url = teamName
    ? `${API_URL}/team/load?name=${encodeURIComponent(teamName)}`
    : `${API_URL}/team/load`;

  try {
    const response = await authFetch(url);
    if (!response) throw new Error('Session expired');
    const data = await response.json();
    if (!data.team) {
      showToast(teamName ? `No team named "${teamName}" found.` : 'No saved team yet.', 'warning');
      return;
    }

    // Fetch each pokemon's learnable moves in parallel, then restore slots.
    const slots = await Promise.all(data.team.map(async (saved) => {
      if (!saved) return null;
      const movesRes = await fetch(`${API_URL}/pokemon/${saved.id}/moves`);
      return restoreTeamPokemon(saved, await movesRes.json());
    }));

    currentTeam = slots.slice(0, 6);
    initTeamSlots();
    showToast('✓ Team loaded!', 'success');
  } catch (error) {
    console.error('Error loading team:', error);
    showToast(`Error loading team: ${error.message}`, 'error');
    if ((error.message || '').toLowerCase().includes('session')) logout();
  }
}

async function loadTeamsListUI() {
  const list = document.getElementById('savedTeamsList');
  if (!localStorage.getItem('accessToken')) {
    list.innerHTML = '<div class="empty-note">Log in to view saved teams</div>';
    return;
  }

  try {
    const response = await authFetch(`${API_URL}/team/list`);
    if (!response) throw new Error('Session expired');
    if (!response.ok) {
      list.innerHTML = '<div class="empty-note">No saved teams yet</div>';
      return;
    }

    const data = await response.json();
    if (!data.teams || data.teams.length === 0) {
      list.innerHTML = '<div class="empty-note">No saved teams yet</div>';
      return;
    }

    list.innerHTML = data.teams.map((team) => `
      <div class="team-list-item">
        <div class="team-list-info">
          <div class="team-list-name">${team.team_name}</div>
          <div class="team-list-date">Created: ${new Date(team.created_at).toLocaleDateString()}</div>
        </div>
        <div class="team-list-actions">
          <button onclick="loadTeam('${team.team_name}')" class="btn btn-load">📥 Load</button>
          <button onclick="deleteTeam('${team.team_name}')" class="btn btn-delete">🗑️ Delete</button>
        </div>
      </div>
    `).join('');
  } catch (error) {
    console.error('Error loading teams list:', error);
    if ((error.message || '').toLowerCase().includes('session')) {
      logout();
      return;
    }
    list.innerHTML = '<div class="empty-note error-text">Error loading teams</div>';
  }
}

async function deleteTeam(teamName) {
  if (!confirm(`Delete team "${teamName}"? This cannot be undone.`)) return;

  try {
    const response = await authFetch(`${API_URL}/team/delete`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamName }),
    });
    if (!response) throw new Error('Session expired');

    const data = await response.json();
    if (data.success) {
      showToast('✓ Team deleted!', 'success');
      loadTeamsListUI();
    } else {
      showToast(`Error: ${data.error}`, 'error');
    }
  } catch (error) {
    console.error('Error deleting team:', error);
    showToast(`Error deleting team: ${error.message}`, 'error');
    if ((error.message || '').toLowerCase().includes('session')) logout();
  }
}

function clearTeam() {
  if (currentTeam.filter((p) => p).length === 0) {
    showToast('Your team is already empty!', 'warning');
    return;
  }
  if (confirm('Clear your entire team? This cannot be undone.')) {
    currentTeam = Array(6).fill(null);
    initTeamSlots();
  }
}

// --- Init ---

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('accessToken')) {
    window.location.href = 'login.html';
    return;
  }

  fetchAllPokemon();
  loadReferenceData();
  initTeamSlots();
  loadTeam();
  loadTeamsListUI();

  document.getElementById('pokemonSearch').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') searchPokemon();
  });
});

// Close modal when clicking outside
window.onclick = function (event) {
  const modal = document.getElementById('editModal');
  if (event.target === modal) closeModal();
};
