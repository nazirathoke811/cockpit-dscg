import { UE_BY_ID, TOPIC_BY_ID, TOPICS } from '../programme.js';
import { state, prog, saveProgress, sync, getConfig, setDayPlan, markPlanDone, uid, addSession } from '../store.js';
import { today, fmtDate, fmtH, buildPlan, dueReviews, dueCards, streak, weekStats, missedLast7, neglected, weak, diffDays, nextReview, cnamOn, addDays, topicActive, dayShort, capacityFor, topicDone, blockLabel } from '../planner.js';
import { esc, ring, bar, modal, toast, opt, confirmBox } from '../ui.js';
import { startTimerModal, logSessionModal, masteryOptions, topicOptions, TYPES, TYPE_LABEL, startFreeTimer } from '../timer.js';

export function render(root) {
  const s = state.settings; const t = today();
  const plan = buildPlan();
  const week7 = Array.from({ length: 7 }, (_, i) => plan.days[addDays(t, i)]).filter(Boolean);
  const day = plan.days[t];
  const reviews = dueReviews(t);
  const cards = dueCards(t);
  const wk = weekStats(t);
  const st = streak();
  const missed = missedLast7();
  const negl = neglected().slice(0, 4);
  const wk_ = weak().slice(0, 4);
  const jExam = diffDays(t, s.examDate); const jDead = diffDays(t, s.deadline);
  const cnam = cnamOn(t);
  const manual = (state.dayplan[t] || []).length ? state.dayplan[t] : null;
  const totalH = manual ? manual.reduce((a, x) => a + x.minutes, 0) / 60 : 0;
  const doneH = manual ? manual.filter(x => x.done).reduce((a, x) => a + x.minutes, 0) / 60 : 0;

  root.innerHTML = `
  <section class="hero">
    <div>
      <p class="eyebrow">${esc(fmtDate(t, { year: true }))}</p>
      <h1>${manual ? `Aujourd'hui : ${fmtH(totalH)} au programme` : day && day.blocks.length ? `Aujourd'hui : ${fmtH(day.cap)} de travail prévu` : cnam ? 'Journée CNAM' : 'Pas de séance planifiée aujourd\'hui'}</h1>
      <p class="lead">${jDead >= 0 ? `Programme à boucler dans <b>${jDead} jours</b> (${esc(fmtDate(s.deadline, { noDay: true }))}).` : 'Phase annales et examens blancs.'} Épreuves dans <b>${jExam} jours</b>.</p>
    </div>
    <div class="kpis">
      <div class="kpi">${ring(wk.goal ? wk.done / wk.goal : 0, 72, 'Objectif de la semaine')}<div><b class="num">${fmtH(wk.done)}</b><span>sur ${fmtH(wk.goal)} cette semaine</span></div></div>
      <div class="kpi"><div class="big num">${st}</div><div><b>jour${st > 1 ? 's' : ''} d'affilée</b><span>≥ 30 min par jour</span></div></div>
    </div>
  </section>

  ${sync.mode !== 'cloud' ? `<div class="note">${getConfig() ? 'Tu n\'es pas connectée : tes données restent sur cet ordinateur.' : 'Synchronisation en ligne non activée : tes données restent sur cet ordinateur.'} <a href="#reglages">${getConfig() ? 'Se connecter' : 'Configurer'}</a></div>` : ''}
  ${missed >= 1 ? `<div class="note warn">Sur les 7 derniers jours, ${fmtH(missed)} prévues n'ont pas été faites. Elles sont reportées automatiquement dans le planning.</div>` : ''}

  <div class="cols">
    <div class="col">
      ${cnam ? `<article class="card">
        <header><h2>Cours au CNAM</h2></header>
        <ul class="slots">${cnam.map(c => `<li><span class="time num">${c.start}–${c.end}</span>${c.ue ? `<span class="dot ${c.ue}"></span>` : ''}<span>${esc(c.code || '')} ${esc(c.label)}</span></li>`).join('')}</ul>
        <p class="muted small">Ce soir, une reprise à chaud de ${fmtH(s.cnamEvening)} est prévue. Note ce qui a été traité en cours : ces thèmes passent en tête du planning et entrent en révision J+1.</p>
        <button class="btn" id="cnamSeen">Noter ce qui a été vu en cours</button>
      </article>` : ''}

      <article class="card" id="dayCard">
        <header><h2>${manual ? 'Mon plan du jour' : 'Séance du jour'}</h2>
          <span class="row wrap">${manual
            ? `<span class="muted small num">${fmtH(doneH)} faites sur ${fmtH(totalH)}</span><button class="btn sm" id="editPlan">Modifier</button><button class="btn sm ghost" id="autoPlan">Revenir au planning auto</button>`
            : `<span class="muted small">${day ? esc(day.why || '') : ''}</span><button class="btn sm" id="editPlan">Composer mon plan</button>`}</span></header>
        ${(reviews.length || cards.length) ? `<ol class="blocks"><li class="blk rev"><div><b>Révisions espacées</b><span class="muted">${reviews.length} thème${reviews.length > 1 ? 's' : ''} · ${cards.length} flashcard${cards.length > 1 ? 's' : ''}</span></div><span class="num">${day && day.review ? fmtH(day.review) : ''}</span><a class="btn sm" href="#revisions">Réviser</a></li></ol>` : ''}
        ${manual ? ['UE1', 'UE2', 'UE4'].map(u => { const its = manual.filter(x => x.ue === u); if (!its.length) return '';
            return `<p class="planue"><span class="dot ${u}"></span>${esc(UE_BY_ID[u].code)} · ${esc(UE_BY_ID[u].short)} <span class="muted num">${fmtH(its.reduce((a, x) => a + x.minutes, 0) / 60)}</span></p>
            <ol class="blocks">${its.map(it => { const tp = it.topicId ? TOPIC_BY_ID[it.topicId] : null;
              const title = it.text || (tp ? `${tp.num} ${tp.title}` : 'Séance libre');
              const sub = [it.text && tp ? `${tp.num} ${tp.title}` : '', TYPE_LABEL[it.type] || it.type].filter(Boolean).join(' · ');
              return `<li class="blk ${it.done ? 'done' : ''}"><span class="dot ${u}"></span><div><b>${esc(title)}</b><span class="muted">${esc(sub)}</span></div><span class="num">${fmtH(it.minutes / 60)}</span>
              <span class="row">${it.done ? `<span class="tag">Fait</span><button class="btn sm ghost" data-pundo="${it.id}">Annuler</button>` : `<button class="btn sm primary" data-pstart="${it.id}">Lancer</button><button class="btn sm ghost" data-plog="${it.id}">Fait</button>`}</span></li>`; }).join('')}</ol>`; }).join('')
        : day && day.blocks.length ? `<ol class="blocks">
          ${day.blocks.map((b, i) => { const tp = TOPIC_BY_ID[b.topicId]; const p = state.progress[b.topicId]; const next = nextStep(p);
            return `<li class="blk"><span class="dot ${b.ue}"></span><div><b>${esc(tp.num)} ${esc(tp.title)}</b><span class="muted">${esc(UE_BY_ID[b.ue].code)} · ${esc(next.label)}</span></div><span class="num">${fmtH(b.hours)}</span>
            <span class="row"><button class="btn sm primary" data-start="${i}">Lancer</button><button class="btn sm ghost" data-log="${i}">Saisir</button></span></li>`; }).join('')}
        </ol>` : day && day.phase2 ? `<p>${esc(day.phase2.label)}</p>` : `<p class="muted">Aucun créneau prévu aujourd'hui${day && day.why ? ' (' + esc(day.why) + ')' : ''}. Tu peux composer ton plan ou lancer une séance avec le bouton en haut.</p>`}
        ${manual && doneH >= totalH && totalH > 0 ? '<p class="note small">Plan du jour terminé. Bravo !</p>' : ''}
        ${plan.uncovered > 0.5 ? `<p class="note warn small">${fmtH(plan.uncovered)} de programme ne tiennent pas avant le ${esc(fmtDate(s.deadline, { noDay: true }))} avec tes créneaux actuels. Voir Planning.</p>` : ''}
      </article>

      <article class="card">
        <header><h2>Révisions dues</h2><span class="muted small">J+1, J+3, J+7, J+15, J+30</span></header>
        ${reviews.length ? `<ul class="list">${reviews.slice(0, 8).map(({ t: tp, p }) => `<li><span class="dot ${tp.ue}"></span><span class="grow">${esc(tp.num)} ${esc(tp.title)}<span class="muted small"> · prévue ${p.review.due === t ? 'aujourd\'hui' : 'le ' + esc(fmtDate(p.review.due, { noDay: true }))}</span></span><button class="btn sm" data-rev="${tp.id}">Réviser</button></li>`).join('')}</ul>
        ${reviews.length > 8 ? `<p class="muted small">+ ${reviews.length - 8} autres dans Révisions.</p>` : ''}` : '<p class="muted">Rien à réviser aujourd\'hui. Chaque séance enregistrée programme sa première révision à J+1.</p>'}
        ${cards.length ? `<a class="btn" href="#revisions">Réviser ${cards.length} flashcard${cards.length > 1 ? 's' : ''}</a>` : ''}
      </article>
    </div>

    <div class="col">
      <article class="card">
        <header><h2>Avancement</h2></header>
        ${['UE1', 'UE2', 'UE4'].map(u => { const ue = UE_BY_ID[u]; const ts = TOPICS.filter(x => x.ue === u && topicActive(x)); const done = ts.filter(x => { const p = state.progress[x.id]; return p && p.steps && p.steps.cours && p.steps.fiche && p.steps.exos; }).length;
          return `<div class="uep"><div class="row between"><span>${`<span class="dot ${u}"></span>`} ${esc(ue.code)} · ${esc(ue.short)}</span><span class="num muted">${done}/${ts.length} thèmes</span></div>${bar(done / ts.length, u)}</div>`; }).join('')}
      </article>

      <article class="card">
        <header><h2>Cette semaine</h2></header>
        <ul class="week">${week7.map(d => `<li class="${d.key === t ? 'is-today' : ''}"><span class="wd">${esc(dayShort(d.key))}</span><span class="num">${Number(d.key.slice(8))}</span>
          <span class="chips">${d.cnam ? '<i class="chip cnam" title="CNAM">C</i>' : ''}${d.blocks.map(b => `<i class="chip ${b.ue}" title="${esc(blockLabel(b))}"></i>`).join('')}</span><span class="num muted">${d.cap ? fmtH(d.cap) : '—'}</span></li>`).join('')}</ul>
      </article>

      ${negl.length || wk_.length ? `<article class="card">
        <header><h2>À surveiller</h2></header>
        ${negl.length ? `<p class="muted small">Pas revus depuis plus de 14 jours</p><ul class="list">${negl.map(({ t: tp, p }) => `<li><span class="dot ${tp.ue}"></span><span class="grow">${esc(tp.num)} ${esc(tp.title)}</span><span class="muted small">${diffDays(p.last, t)} j</span></li>`).join('')}</ul>` : ''}
        ${wk_.length ? `<p class="muted small">Maîtrise ≤ 2/5</p><ul class="list">${wk_.map(({ t: tp, p }) => `<li><span class="dot ${tp.ue}"></span><span class="grow">${esc(tp.num)} ${esc(tp.title)}</span><span class="tag">${p.mastery}/5</span></li>`).join('')}</ul>` : ''}
      </article>` : ''}
    </div>
  </div>`;

  root.querySelectorAll('[data-start]').forEach(b => b.onclick = () => { const bl = day.blocks[+b.dataset.start]; startTimerModal({ topicId: bl.topicId, type: nextStep(state.progress[bl.topicId]).id }); });
  root.querySelectorAll('[data-log]').forEach(b => b.onclick = () => { const bl = day.blocks[+b.dataset.log]; logSessionModal({ topicId: bl.topicId, minutes: Math.round(bl.hours * 60), type: nextStep(state.progress[bl.topicId]).id }); });
  const findIt = id => (state.dayplan[t] || []).find(x => x.id === id);
  root.querySelector('#editPlan').onclick = () => planEditor(t, manual ? structuredClone(manual) : null);
  const ap = root.querySelector('#autoPlan'); if (ap) ap.onclick = () => confirmBox('Supprimer ton plan du jour et revenir à la proposition automatique ?', () => { setDayPlan(t, null); window.dispatchEvent(new Event('refresh')); }, 'Revenir au planning auto');
  root.querySelectorAll('[data-pstart]').forEach(b => b.onclick = () => {
    const it = findIt(b.dataset.pstart);
    if (it.topicId) startTimerModal({ topicId: it.topicId, type: it.type, note: it.text, planItem: { date: t, id: it.id } });
    else startFreeTimer({ ue: it.ue, text: it.text, type: it.type, planItem: { date: t, id: it.id } });
  });
  root.querySelectorAll('[data-plog]').forEach(b => b.onclick = () => {
    const it = findIt(b.dataset.plog);
    if (it.topicId) logSessionModal({ topicId: it.topicId, type: it.type, minutes: it.minutes, note: it.text }, () => markPlanDone(t, it.id));
    else freeDoneModal(t, it);
  });
  root.querySelectorAll('[data-pundo]').forEach(b => b.onclick = () => { markPlanDone(t, b.dataset.pundo, false); window.dispatchEvent(new Event('refresh')); });
  root.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => reviewModal(b.dataset.rev));
  const cs = root.querySelector('#cnamSeen'); if (cs) cs.onclick = () => cnamSeenModal(cnam);
}

export function nextStep(p) {
  const order = [['cours', 'Comprendre le cours'], ['fiche', 'Faire la fiche de synthèse'], ['exos', 'Exercices d\'application'], ['memo', 'Mémorisation active'], ['annales', 'Annales']];
  const s = p && p.steps ? p.steps : {};
  const n = order.find(([id]) => !s[id]) || order[3];
  return { id: n[0], label: n[1] };
}

export function reviewModal(topicId) {
  const tp = TOPIC_BY_ID[topicId]; const p = prog(topicId);
  modal(`<h3>Révision · ${esc(tp.num)} ${esc(tp.title)}</h3>
    <p class="muted small">Récite sans support, refais un exercice court ou passe les flashcards du thème, puis évalue-toi honnêtement.</p>
    <ul class="items">${tp.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
    <form id="rf" class="form">
      <label>Maîtrise après révision<select name="q">${masteryOptions(p.mastery ?? 3)}</select></label>
      <label>Durée (min)<input type="number" name="min" value="20" min="1" max="240"></label>
      <div class="row end"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn primary">Valider la révision</button></div>
    </form>`, (root, close) => {
    root.querySelector('#rf').onsubmit = async e => {
      e.preventDefault();
      const q = Number(e.target.q.value); const min = Number(e.target.min.value) || 0;
      const { addSession, uid } = await import('../store.js');
      if (min > 0) addSession({ id: uid(), date: today(), start: '', minutes: min, type: 'revision', ue: tp.ue, topicId, quality: q, note: '' });
      p.mastery = q; p.last = today(); p.review = nextReview(p.review, q);
      saveProgress(); close();
      toast(`Prochaine révision le ${p.review.due.split('-').reverse().join('/')}`);
      window.dispatchEvent(new Event('refresh'));
    };
  });
}

function cnamSeenModal(slots) {
  const ues = [...new Set(slots.map(s => s.ue).filter(Boolean))];
  const list = TOPICS.filter(t => ues.includes(t.ue) && topicActive(t));
  modal(`<h3>Vu en cours aujourd'hui</h3>
    <p class="muted small">Coche les thèmes traités. L'étape « Cours » n'est pas cochée automatiquement : un cours entendu n'est pas un cours compris.</p>
    <form id="cf" class="form"><div class="checklist">${list.map(t => `<label class="chk"><input type="checkbox" name="t" value="${t.id}" ${state.progress[t.id]?.cnam === today() ? 'checked' : ''}> <span class="dot ${t.ue}"></span> ${esc(t.num)} ${esc(t.title)}</label>`).join('')}</div>
    <div class="row end"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`, (root, close) => {
    root.querySelector('#cf').onsubmit = e => {
      e.preventDefault();
      const ids = [...e.target.querySelectorAll('input[name=t]:checked')].map(i => i.value);
      ids.forEach(id => { const p = prog(id); p.cnam = today(); if (!p.review) p.review = nextReview(null, 3); if (!p.last) p.last = today(); });
      saveProgress(); close(); toast(`${ids.length} thème(s) marqué(s) : révision J+1 programmée`);
      window.dispatchEvent(new Event('refresh'));
    };
  });
}

// ---------- Mon plan du jour : composition matière par matière ----------
const PLAN_UES = ['UE1', 'UE2', 'UE4'];
function firstOpenTopic(ue) { return TOPICS.find(x => x.ue === ue && topicActive(x) && !topicDone(x)) || TOPICS.find(x => x.ue === ue && topicActive(x)); }

function planEditor(t, items) {
  if (!items) {
    const auto = buildPlan({ ignoreManual: true, until: t }).days[t];
    items = (auto ? auto.blocks : []).map(b => ({ id: uid(), ue: b.ue, topicId: b.topicId, text: '', type: nextStep(state.progress[b.topicId]).id, minutes: Math.max(5, Math.round(b.hours * 60 / 5) * 5), done: false }));
  }
  const cap = capacityFor(t).h;
  const row = (it, i) => `<div class="prow" data-i="${i}">
      <input data-f="text" value="${esc(it.text || '')}" maxlength="200" placeholder="Ce que je veux réviser (ex. : refaire le cas pratique p. 112)" aria-label="Ce que je veux réviser">
      <select data-f="topicId" aria-label="Thème du programme (facultatif)"><option value="">Thème du programme (facultatif)</option>${topicOptions(it.topicId, it.ue)}</select>
      <select data-f="type" aria-label="Activité">${TYPES.filter(([v]) => v !== 'examen').map(([v, l]) => opt(v, l, it.type)).join('')}</select>
      <label class="inl"><input type="number" data-f="minutes" min="5" max="600" step="5" value="${it.minutes}" aria-label="Durée en minutes"> min</label>
      <button type="button" class="btn sm ghost" data-rm="${i}" ${it.done ? 'title="Déjà fait"' : ''}>Retirer</button>
    </div>`;
  modal(`<h3>Mon plan du jour · ${esc(fmtDate(t))}</h3>
    <p class="muted small">Créneau prévu aujourd'hui : ${fmtH(cap)}${capacityFor(t).why ? ' (' + esc(capacityFor(t).why) + ')' : ''}. ${items.length ? 'Pré-rempli avec la proposition automatique : modifie, supprime ou ajoute tes propres lignes. Écris librement ce que tu veux faire ; le thème du programme est facultatif (s\'il est choisi, la séance compte dans ta progression et tes révisions J+n).' : ''} Ce que tu ne feras pas sera reporté sur les jours suivants.</p>
    <form id="pf">
      ${PLAN_UES.map(u => `<section class="pue"><p class="planue"><span class="dot ${u}"></span>${esc(UE_BY_ID[u].code)} · ${esc(UE_BY_ID[u].short)} <span class="muted num" data-sub="${u}"></span></p>
        ${items.map((it, i) => it.ue === u ? row(it, i) : '').join('')}
        <button type="button" class="btn sm ghost" data-add="${u}">+ Ajouter une ligne en ${esc(UE_BY_ID[u].code)}</button></section>`).join('')}
      <p class="err" id="perr" hidden></p>
      <div class="row between" style="margin-top:14px"><b class="num" id="ptot"></b><span class="row"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn primary">Enregistrer mon plan</button></span></div>
    </form>`, (root, close) => {
    const f = root.querySelector('#pf');
    const read = () => root.querySelectorAll('.prow').forEach(r => { const it = items[+r.dataset.i]; r.querySelectorAll('[data-f]').forEach(el => { it[el.dataset.f] = el.dataset.f === 'minutes' ? Number(el.value) || 0 : el.dataset.f === 'text' ? el.value.trim() : el.value; }); });
    const totals = () => {
      read();
      const tot = items.reduce((a, x) => a + x.minutes, 0) / 60;
      PLAN_UES.forEach(u => { const h = items.filter(x => x.ue === u).reduce((a, x) => a + x.minutes, 0) / 60; root.querySelector(`[data-sub="${u}"]`).textContent = h ? fmtH(h) : ''; });
      const el = root.querySelector('#ptot'); el.textContent = `Total ${fmtH(tot)} / ${fmtH(cap)} prévues`; el.className = 'num ' + (tot > cap + 0.01 ? 'koc' : '');
    };
    f.addEventListener('input', totals); f.addEventListener('change', totals); totals();
    root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { read(); const u = b.dataset.add; const tp = firstOpenTopic(u); items.push({ id: uid(), ue: u, topicId: '', text: '', type: 'cours', minutes: 60, done: false }); planEditor(t, items); setTimeout(() => { const r = [...document.querySelectorAll('#modal .prow')].pop(); r && r.querySelector('[data-f=text]').focus(); }, 40); });
    root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { read(); items.splice(+b.dataset.rm, 1); planEditor(t, items); });
    f.onsubmit = e => {
      e.preventDefault(); read();
      const er = root.querySelector('#perr');
      if (items.some(x => !x.text && !x.topicId)) { er.hidden = false; er.textContent = 'Pour chaque ligne, écris ce que tu veux réviser ou choisis un thème du programme.'; return; }
      if (items.some(x => !(x.minutes > 0))) { er.hidden = false; er.textContent = 'Indique une durée pour chaque ligne.'; return; }
      setDayPlan(t, items.map(x => ({ ...x, ue: x.topicId ? TOPIC_BY_ID[x.topicId].ue : x.ue })));
      close(); toast(items.length ? 'Plan du jour enregistré' : 'Plan du jour vidé : retour au planning automatique');
      window.dispatchEvent(new Event('refresh'));
    };
  });
}

function freeDoneModal(t, it) {
  modal(`<h3>Séance faite</h3><p>${esc(it.text)}</p>
    <form id="ff" class="form"><div class="grid2"><label>Durée réelle (min)<input type="number" name="minutes" min="1" max="600" value="${it.minutes}"></label>
    <label>Activité<select name="type">${TYPES.filter(([v]) => v !== 'examen').map(([v, l]) => opt(v, l, it.type)).join('')}</select></label></div>
    <p class="muted small">Séance sans thème du programme : elle compte dans tes heures (${esc(UE_BY_ID[it.ue].code)}) mais pas dans la progression des thèmes.</p>
    <div class="row end"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn primary">Enregistrer</button></div></form>`, (root, close) => {
    root.querySelector('#ff').onsubmit = e => {
      e.preventDefault();
      const m = Number(e.target.minutes.value) || it.minutes;
      addSession({ id: uid(), date: t, start: '', minutes: m, type: e.target.type.value, ue: it.ue, topicId: null, quality: null, note: it.text });
      markPlanDone(t, it.id); close(); toast('Séance enregistrée'); window.dispatchEvent(new Event('refresh'));
    };
  });
}
