// Skills panel: list, practice level, emerging title, Save-as-skill offer, teach-in-plain-words form.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PATH_ICON = { thief: '🗝', trader: '⚖', builder: '🔨', angler: '🎣', gatherer: '🧺' };
let offerKey = '';
let listKey = '';

async function post(url, body) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    return await r.json();
  } catch {
    return { ok: false, errors: ['Server unavailable'] };
  }
}
function say(msg, bad) {
  const el = $('#skillMsg');
  el.textContent = msg;
  el.className = bad ? 'bad' : 'good';
}
export function initSkills(onChange) {
  const panel = $('#skills');
  $('#skillsToggle').addEventListener('click', () => panel.classList.toggle('collapsed'));
  $('#teachForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('#teachText').value.trim();
    if (!text) return;
    const r = await post('/api/skills/teach', { text });
    if (r.ok) {
      $('#teachText').value = '';
      say(r.reply);
    } else say((r.errors || ['Could not learn that']).join('; '), true);
    onChange?.();
  });
  $('#nightForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('#nightText').value.trim();
    if (!text) return;
    const r = await post('/api/nightplan', { text });
    if (r.ok) {
      $('#nightText').value = '';
      say(r.reply);
    } else say((r.errors || ['Could not set that plan']).join('; '), true);
    nightKey = '';
    onChange?.();
  });
  $('#nightCancel').addEventListener('click', async () => {
    const r = await post('/api/nightplan', { cancel: true });
    say(r.reply || 'Cleared');
    nightKey = '';
    onChange?.();
  });
  panel.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    if (b.dataset.act === 'save') {
      const r = await post('/api/skills/save', { name: $('#offerName').value.trim() || undefined, when: $('#offerWhen').value.trim() });
      if (r.ok) say(r.reply);
      else say((r.errors || ['Could not save']).join('; '), true);
    } else if (b.dataset.act === 'dismiss') await post('/api/skills/dismiss');
    else if (b.dataset.act === 'forget') await post('/api/skills/forget', { id: b.dataset.id });
    else if (b.dataset.act === 'use') {
      const r = await post('/api/order', { text: 'use ' + b.dataset.name });
      say(r.reply || r.message || 'OK', r.ok === false);
    }
    offerKey = listKey = '';
    onChange?.();
  });
}
let nightKey = '';
function renderNight(w) {
  const np = w.nightPlan,
    fc = w.raidForecast,
    v = w.lastVerdict;
  const key = JSON.stringify([np?.id, np?.summary, fc, v?.tick]);
  if (key === nightKey) return;
  nightKey = key;
  $('#nightCur').textContent = np ? np.summary : 'No plan yet. Bosse sleeps and does chores at night.';
  $('#nightSigns').innerHTML = fc ? `<span class="warn">Tonight's signs: ${fc.size} set${fc.size > 1 ? 's' : ''} of tracks from the ${esc(fc.side)}.</span>` : '';
  $('#nightVerdict').innerHTML = v ? `<span class="${v.held ? 'good' : v.grade === 'partly' ? 'mid' : 'bad'}">${esc(v.text)}</span>` : '';
}
export function renderSkills(w) {
  renderNight(w);
  const skills = w.skills || [];
  const offer = w.skillOffer && w.skillOffer.expiresTick > w.tick ? w.skillOffer : null;
  $('#heroTitle').textContent = w.title?.title || '';
  $('#heroTitle').hidden = !w.title?.title;
  const key = JSON.stringify(skills.map((s) => [s.id, s.level, s.uses, s.name])) + (w.title?.title || '') + (w.rep?.notoriety || 0);
  if (key !== listKey) {
    listKey = key;
    $('#skillTitle').innerHTML = w.title?.title
      ? `<strong>${esc(w.title.title)}</strong><small>${w.rep?.notoriety >= 2 ? ' · notorious' : ''}</small>`
      : '<span class="dim">No title yet. Bosse becomes what you train him to be.</span>';
    $('#skillList').innerHTML = skills.length
      ? skills
          .map(
            (s) =>
              `<li><div class="sk-head"><span>${PATH_ICON[s.path] || ''} <strong>${esc(s.name)}</strong></span><span class="lv" title="${s.uses} uses">Lv ${s.level}<i style="width:${Math.min(100, (s.uses / 20) * 100)}%"></i></span></div><div class="sk-when">${esc((s.triggerText || '').replace(/^./, (c) => c.toUpperCase()))}</div><div class="sk-btns"><button data-act="use" data-name="${esc(s.name)}" class="mini">Use now</button><button data-act="forget" data-id="${esc(s.id)}" class="mini">Forget</button></div></li>`,
          )
          .join('')
      : '<li class="dim">No skills yet. Teach one below, or give Bosse two orders in a row and save them.</li>';
    $('#skillCount').textContent = `${skills.length}/8`;
  }
  const ok = offer ? offer.tick + ':' + offer.suggestedName : '';
  if (ok !== offerKey) {
    offerKey = ok;
    $('#skillOffer').hidden = !offer;
    if (offer) {
      $('#skillOffer').innerHTML = `<strong>${esc(offer.question)}</strong><div class="dim">${offer.orders.map(esc).join(' → ')}</div><input id="offerName" value="${esc(offer.suggestedName)}" maxlength="40" aria-label="Skill name"><input id="offerWhen" placeholder="Optional trigger, e.g. when food < 3 and it is day" maxlength="120" aria-label="Trigger"><div class="sk-btns"><button class="mini" data-act="save">Save skill</button><button class="mini" data-act="dismiss">No thanks</button></div>`;
      $('#skills').classList.remove('collapsed');
    }
  }
}
