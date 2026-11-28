
// ── avecTachesStatiques ───────────────────────────────────────────────────
// Domaine : tâches (frise, canevas, calendrier).
// Fonctions pures des tâches : clés, statuts, familles, cohérence.
const avecTachesStatiques = (Base) => class extends Base {
  //#region Ariane · static · tâches
  // ── static · tâches ──────────────────────────────────────────────────────

  // Nom lisible d'un concept de tâche. C'est TOUJOURS ce nom qui sert de base
  // à la clé de frontmatter (« Échéance », pas « echeance ») ; l'utilisateur
  // n'a pas à choisir.
  static libelleConcept(concept) {
    const d = Ariane.PROPS_GENERIQUES.find((p) => p.cle === concept);
    if (d) return tr(d.defaut);
    return ({
      'bloque-par': 'Bloquée par', 'termine-le': 'Terminée le',
      source: 'Source', livrable: 'Livrable', fichier: 'Fichier',
      liste: 'Liste', 'rappel-id': 'Rappel ID', 'agenda-id': 'Agenda ID',
      'temps-reel': 'Temps réel', seances: 'Séances',
      evenements: 'Événement(s) lié(s)', ressources: 'Ressources',
    })[concept] || concept;
  }

  // Le temps estimé d'une tâche, en minutes. La propriété en porte un nombre
  // de minutes (comme le temps passé des notes) ; la saisie accepte aussi les
  // formes qu'on écrit à la main : « 1 h 30 », « 1h30 », « 1,5 h », « 2 h »,
  // « 45 min », « 90 ». Rend 0 pour une valeur vide ou illisible.
  static dureeEstimeeMin(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
    const s = String(v).trim().toLowerCase().replace(',', '.').replace(/\s+/g, ' ');
    if (!s) return 0;
    let m = /^(\d+(?:\.\d+)?)$/.exec(s);
    if (m) return Math.round(Number(m[1]));
    m = /^(\d+(?:\.\d+)?) ?(?:h|heures?)(?: ?(\d{1,2}) ?(?:min|mn|m)?)?$/.exec(s);
    if (m) return Math.round(Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0));
    m = /^(\d+) ?(?:min|mn|minutes?)$/.exec(s);
    if (m) return Number(m[1]);
    m = /^(\d{1,2}):(\d{2})$/.exec(s);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    return 0;
  }

  // Clé de frontmatter d'un concept de tâche. Règle UNIQUE :
  //   clé = `prefixe` + label
  //   label = `cles[concept]` si l'utilisateur l'a personnalisé,
  //           sinon le nom lisible par défaut.
  // Le préfixe s'applique TOUJOURS, à toutes les propriétés de la même façon.
  // (`intitule` reste à part : il vit dans `aliases`.)
  static cleTache(concept, opts) {
    if (concept === 'intitule') return 'intitule';
    const o = opts || {};
    const perso = String((o.cles || {})[concept] || '').trim();
    const label = perso || Ariane.libelleConcept(concept);
    return (o.prefixe || '') + label;
  }

  // La famille d'une tâche n'est pas déclarée, elle se déduit du champ rempli.
  // Un champ « famille » pourrait contredire les champs présents ; son absence
  // rend la contradiction impossible.
  // L'ordre est aussi celui de la priorité quand plusieurs sont remplis.
  static champTache(fm) {
    const ordre = ['source', 'livrable', 'fichier'];
    const remplis = ordre.filter((c) => fm && String(fm[c] == null ? '' : fm[c]).trim());
    return { retenu: remplis[0] || null, conflits: remplis.length > 1 ? remplis : [] };
  }

  static familleTache(fm, familles, defaut) {
    const liste = Array.isArray(familles) ? familles : null;
    // Appel historique (un seul argument) : on garde la déduction d'origine.
    if (!liste) {
      const retenu = Ariane.champTache(fm).retenu;
      if (retenu === 'source') return 'lecture';
      return retenu ? 'production' : 'action';
    }
    const connus = new Set(liste.map((f) => f && f.id).filter(Boolean));
    const explicite = fm && fm.famille ? String(fm.famille).trim() : '';
    if (explicite && connus.has(explicite)) return explicite;
    const retenu = Ariane.champTache(fm).retenu;
    if (retenu === 'source' && connus.has('lecture')) return 'lecture';
    if (retenu && connus.has('production')) return 'production';
    return (defaut && connus.has(defaut)) ? defaut
      : (connus.has('action') ? 'action' : (liste[0] && liste[0].id) || 'action');
  }

  // Les propriétés qu'une famille ajoute à une tâche et qui n'existent pas
  // encore dans son entête. « Existe » = la clé est présente, même vide, sous
  // sa forme nue OU préfixée (une famille peut nommer « Source » quand la
  // tâche porte déjà « Tâche - Source » : ne pas dupliquer).
  static proprietesManquantes(fm, famille, prefixe) {
    const props = (famille && Array.isArray(famille.proprietes)) ? famille.proprietes : [];
    const cles = new Set(Object.keys(fm || {}));
    const pre = prefixe || '';
    return props
      .filter((p) => p && p.cle && !cles.has(p.cle) && !(pre && cles.has(pre + p.cle)))
      .map((p) => ({ cle: pre ? pre + p.cle : p.cle, type: p.type || 'texte' }));
  }

  // Une valeur YAML citée. Les intitulés portent des apostrophes, des deux
  // points et des guillemets typographiques : les citer systématiquement évite
  // d'avoir à décider au cas par cas.
  static yamlChaine(v) {
    const s = String(v == null ? '' : v);
    if (!s) return '';
    return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  // Le corps d'une note de tâche neuve. Tous les champs du schéma sont émis,
  // y compris vides : l'éditeur de propriétés d'Obsidian ne montre que ce qui
  // existe, et une tâche dont les champs manquent est une tâche qu'on ne pense
  // pas à remplir. Un champ vide s'écrit sans espace en fin de ligne, que
  // certains éditeurs suppriment et qui ferait alors diverger le fichier.
  static corpsNouvelleTache(champs) {
    const c = champs || {};
    const q = Ariane.yamlChaine;
    const ligne = (cle, val) => cle + ':' + (val ? ' ' + val : '');
    // Clés personnalisées éventuelles : c.cles = { concept: 'nom réel', … }.
    const K = (concept) => (c.cles && c.cles[concept]) || concept;
    const intitule = c.intitule || 'Sans titre';
    const jour = c.aujourdhui || '';
    const l = [];
    l.push('---');
    l.push('aliases:');
    l.push('  - ' + q(intitule));
    l.push('Type: tache');
    l.push(ligne(K('famille'), c.famille));
    l.push(ligne(K('statut'), c.statut || 'à faire'));
    l.push(K('terminee') + ': ' + ((c.statut || '') === 'terminée' ? 'true' : 'false'));
    l.push(ligne(K('priorite'), c.priorite));
    l.push(ligne(K('debut'), c.debut));
    l.push(ligne(K('echeance'), c.echeance));
    l.push(ligne(K('heure'), c.heure));
    // Dérivé, tenu à jour par Ariane : vrai tant qu'il n'y a pas d'échéance.
    l.push(K('sans-echeance') + ': ' + (c.echeance ? 'false' : 'true'));
    l.push(K('creneaux') + ': []');
    l.push(K('avancement') + ': ' + (Number(c.avancement) || 0));
    {
      const est = Ariane.dureeEstimeeMin(c['temps-estime'] != null ? c['temps-estime'] : c.tempsEstime);
      l.push(K('temps-estime') + ':' + (est ? ' ' + est : ''));
    }
    l.push(K('termine-le') + ':');
    l.push(K('jalon') + ': ' + (c.jalon ? 'true' : 'false'));
    l.push(K('parent') + ':');
    l.push(K('bloque-par') + ': []');
    l.push(K('ressources') + ': []');
    l.push(ligne(K('source'), q(c.source)));
    l.push(ligne(K('livrable'), q(c.livrable)));
    if (c.fichier) l.push(ligne(K('fichier'), q(c.fichier)));
    l.push(ligne(K('liste'), q(c.liste)));
    l.push(K('rappel-id') + ':');
    l.push(K('agenda-id') + ': []');
    l.push(ligne('cree', jour));
    l.push(ligne('modifie', jour));
    // Le titre suit directement les propriétés : pas de ligne vide entre
    // les deux, qu'Obsidian affiche comme un blanc sous l'en-tête.
    l.push('---');
    l.push('# ' + intitule);
    l.push('');
    return l.join('\n');
  }

  // La note de travail d'une tâche : ce qui suit son titre et les blocs
  // qu'Ariane y tient (accès, sessions), jusqu'au bloc suivant. La
  // bibliographie commence à son filet et à son titre, posés avant son
  // marqueur. « ## Journal » ne borne plus que les notes pas encore reprises
  // (voir sansJournalTache). Sans titre de section : la note de travail est
  // le corps même de la note.
  // Rend { debut, fin } en indices de lignes (fin exclue).
  static zoneNoteTravail(lignes) {
    const l = lignes || [];
    const ouvre = (x) => /^\s*(?:%%|<!--)\s*ariane:([\w-]+)\s*(?:%%|-->)\s*$/.exec(x || '');
    const ferme = (x, nom) => new RegExp('^\\s*(?:%%|<!--)\\s*/ariane:' + nom + '\\s*(?:%%|-->)').test(x || '');
    let i = 0;
    if (l[0] === '---') { const f = l.indexOf('---', 1); i = f >= 0 ? f + 1 : 0; }
    while (i < l.length && l[i].trim() === '') i += 1;
    if (i < l.length && /^#\s/.test(l[i])) i += 1;
    // Sous le titre : les blocs d'Ariane, et l'ancien titre de section.
    for (;;) {
      let j = i;
      while (j < l.length && l[j].trim() === '') j += 1;
      if (j >= l.length) break;
      const o = ouvre(l[j]);
      if (o) {
        let k = j + 1;
        while (k < l.length && !ferme(l[k], o[1])) k += 1;
        i = Math.min(l.length, k + 1);
        continue;
      }
      if (/^##\s+Note de travail\s*$/.test(l[j])) { i = j + 1; continue; }
      break;
    }
    let fin = i;
    while (fin < l.length && !/^##\s+Journal\s*$/.test(l[fin]) && !ouvre(l[fin])) fin += 1;
    const bloc = fin < l.length ? ouvre(l[fin]) : null;
    if (bloc && bloc[1] === 'biblio') {
      if (fin > i && /^#{1,6}\s/.test(l[fin - 1])) fin -= 1;
      if (fin > i && /^---\s*$/.test(l[fin - 1])) fin -= 1;
    }
    return { debut: i, fin };
  }

  // Retire d'une note de tâche le titre « ## Journal » : ce qu'il contenait
  // rejoint le texte de la note, à sa place. Une seule ligne vide là où il se
  // tenait (un filet collé à du texte en ferait un titre). Rend le texte,
  // inchangé s'il n'y a rien à retirer.
  static sansJournalTache(texte) {
    const t = String(texte == null ? '' : texte);
    const l = t.split('\n');
    const k = l.findIndex((x) => /^##\s+Journal\s*$/.test(x));
    if (k < 0) return t;
    const avant = l.slice(0, k);
    const apres = l.slice(k + 1);
    while (avant.length && avant[avant.length - 1].trim() === '') avant.pop();
    while (apres.length && apres[0].trim() === '') apres.shift();
    while (apres.length && apres[apres.length - 1].trim() === '') apres.pop();
    return avant.concat(apres.length ? [''].concat(apres) : [], ['']).join('\n');
  }

  // Retire d'une note de tâche l'ancien titre « ## Note de travail » : son
  // contenu suit désormais le titre de la note. Rend le texte, inchangé
  // s'il n'y a rien à retirer.
  static sansTitreNoteTravail(texte) {
    const l = String(texte == null ? '' : texte).split('\n');
    const k = l.findIndex((x) => /^##\s+Note de travail\s*$/.test(x));
    if (k < 0) return String(texte == null ? '' : texte);
    l.splice(k, 1);
    // Pas deux lignes vides à la suite là où se tenait le titre.
    if (k > 0 && k < l.length && l[k - 1].trim() === '' && l[k].trim() === '') l.splice(k, 1);
    return l.join('\n');
  }

  // ── Agenda iCal (Google Agenda…) en fond, en lecture seule ──
  //  L'adresse secrète iCal d'un agenda Google (ou de tout agenda qui en
  //  publie une) donne ses événements, en texte. Ariane les lit, déplie les
  //  répétitions sur la fenêtre affichée, et les rend sous la forme des
  //  événements d'Apple Agenda : la vue calendrier les montre de même.

  // Les lignes d'un texte iCal, dépliées (une ligne continuée commence par
  // une espace ou une tabulation).
  static lignesIcs(texte) {
    return String(texte || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n').filter(Boolean);
  }

  // « NOM;PARAM=V:valeur » -> { nom, params, valeur }.
  static proprieteIcs(ligne) {
    let i = 0, guill = false;
    for (; i < ligne.length; i++) {
      const c = ligne[i];
      if (c === '"') guill = !guill;
      else if (c === ':' && !guill) break;
    }
    const tete = ligne.slice(0, i);
    const valeur = ligne.slice(i + 1);
    const morceaux = tete.split(';');
    const params = {};
    for (const p of morceaux.slice(1)) {
      const k = p.indexOf('=');
      if (k > 0) params[p.slice(0, k).toUpperCase()] = p.slice(k + 1).replace(/^"|"$/g, '');
    }
    return { nom: morceaux[0].toUpperCase(), params, valeur };
  }

  static texteIcs(v) {
    return String(v || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
  }

  // Une date iCal : { y, mo, d, h, mi, s, jour (journée entière), utc, tz }.
  static dateIcs(valeur, params) {
    const m = String(valeur || '').match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
    if (!m) return null;
    const jour = !m[4] || (params && params.VALUE === 'DATE');
    return { y: +m[1], mo: +m[2], d: +m[3], h: jour ? 0 : +m[4], mi: jour ? 0 : +m[5], s: jour ? 0 : +(m[6] || 0),
      jour, utc: !!m[7], tz: (params && params.TZID) || '' };
  }

  // Décalage d'un fuseau à un instant, en millisecondes (null : fuseau inconnu).
  static decalageFuseau(ms, tz) {
    try {
      const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit',
        day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const p = {};
      for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
      return Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second) - ms;
    } catch (e) { return null; }
  }

  // L'instant d'une heure murale (date iCal) : UTC, fuseau nommé, ou heure
  // locale (« flottante », et fuseau inconnu).
  static instantIcs(m) {
    const naif = Date.UTC(m.y, m.mo - 1, m.d, m.h, m.mi, m.s || 0);
    if (m.utc) return naif;
    if (m.tz && !m.jour) {
      const o1 = Ariane.decalageFuseau(naif, m.tz);
      if (o1 != null) {
        let t = naif - o1;
        const o2 = Ariane.decalageFuseau(t, m.tz);
        if (o2 != null && o2 !== o1) t = naif - o2;
        return t;
      }
    }
    return new Date(m.y, m.mo - 1, m.d, m.h, m.mi, m.s || 0).getTime();
  }

  // Le créneau du moment parmi les tâches ouvertes : celui en cours (le
  // premier à finir, s'ils se chevauchent), sinon le prochain du jour.
  // Rend { tache, debut, fin, enCours } ou null.
  static creneauDuMoment(taches, maintenantMs) {
    const maintenant = Ariane.isoLocal(maintenantMs);
    const jour = maintenant.slice(0, 10);
    let cours = null;
    let proch = null;
    for (const t of taches || []) {
      if (t.statut === 'terminée' || t.statut === 'abandonnée') continue;
      for (const c of Ariane.creneauxDeTache(t)) {
        if (c.debut <= maintenant && maintenant < c.fin) {
          if (!cours || c.fin < cours.fin) cours = { tache: t, debut: c.debut, fin: c.fin, enCours: true };
        } else if (c.debut > maintenant && c.debut.slice(0, 10) === jour && (!proch || c.debut < proch.debut)) {
          proch = { tache: t, debut: c.debut, fin: c.fin, enCours: false };
        }
      }
    }
    return cours || proch;
  }

  // L'instant (ms) d'une heure locale « AAAA-MM-JJTHH:MM ».
  static msDeIsoLocal(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : NaN;
  }

  // Ce que montre la barre d'état : passé et restant en minutes, part écoulée.
  static avanceeCreneau(c, maintenantMs) {
    const d = Ariane.msDeIsoLocal(c.debut);
    const f = Ariane.msDeIsoLocal(c.fin);
    const total = Math.max(1, f - d);
    const passe = Math.min(total, Math.max(0, maintenantMs - d));
    return { passeMin: Math.floor(passe / 60000), resteMin: Math.ceil((total - passe) / 60000), part: passe / total };
  }

  // « AAAA-MM-JJTHH:MM » à l'heure locale.
  static isoLocal(ms) {
    const d = new Date(ms);
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // Les événements d'un texte iCal : [{ uid, titre, debut, duree, rrule,
  // exdates, recurrenceId, ... }], dates en mur iCal.
  static lireIcs(texte) {
    const out = [];
    let e = null;
    for (const ligne of Ariane.lignesIcs(texte)) {
      if (ligne === 'BEGIN:VEVENT') { e = { exdates: [], participants: [] }; continue; }
      if (ligne === 'END:VEVENT') { if (e && e.debut) out.push(e); e = null; continue; }
      if (!e) continue;
      const { nom, params, valeur } = Ariane.proprieteIcs(ligne);
      if (nom === 'UID') e.uid = valeur.trim();
      else if (nom === 'SUMMARY') e.titre = Ariane.texteIcs(valeur);
      else if (nom === 'DTSTART') e.debut = Ariane.dateIcs(valeur, params);
      else if (nom === 'DTEND') e.fin = Ariane.dateIcs(valeur, params);
      else if (nom === 'DURATION') e.duree = valeur.trim();
      else if (nom === 'RRULE') e.rrule = valeur.trim();
      else if (nom === 'EXDATE') for (const v of valeur.split(',')) { const d = Ariane.dateIcs(v, params); if (d) e.exdates.push(d); }
      else if (nom === 'RECURRENCE-ID') e.recurrenceId = Ariane.dateIcs(valeur, params);
      else if (nom === 'LOCATION') e.lieu = Ariane.texteIcs(valeur);
      else if (nom === 'DESCRIPTION') e.notes = Ariane.texteIcs(valeur);
      else if (nom === 'URL') e.url = valeur.trim();
      else if (nom === 'STATUS') e.statut = valeur.trim().toUpperCase();
      else if (nom === 'ORGANIZER') e.organisateur = params.CN || valeur.replace(/^mailto:/i, '');
      else if (nom === 'ATTENDEE') e.participants.push(params.CN || valeur.replace(/^mailto:/i, ''));
      else if (nom === 'ATTACH') {
        const p = Ariane.pieceIcs(valeur, params);
        if (p) (e.pieces = e.pieces || []).push(p);
      }
    }
    return out;
  }

  // Durée iCal (« PT1H30M », « P1D ») en millisecondes.
  static dureeIcs(v) {
    const m = String(v || '').match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
    if (!m) return 0;
    const n = (x) => Number(x || 0);
    return ((n(m[2]) * 7 + n(m[3])) * 86400 + n(m[4]) * 3600 + n(m[5]) * 60 + n(m[6])) * 1000 * (m[1] === '-' ? -1 : 1);
  }

  // Les dates murales d'une répétition (RRULE) à partir de `debut`, jusqu'à
  // `limite` (date murale exclue) : quotidienne, hebdomadaire, mensuelle,
  // annuelle, avec INTERVAL, COUNT, UNTIL, BYDAY (ordinaux compris),
  // BYMONTHDAY et BYMONTH. Borné à 2000 occurrences examinées.
  static repetitionsIcs(debut, rrule, limiteMs) {
    const r = {};
    for (const p of String(rrule || '').split(';')) { const k = p.indexOf('='); if (k > 0) r[p.slice(0, k).toUpperCase()] = p.slice(k + 1); }
    const freq = r.FREQ;
    if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return [debut];
    const pas = Math.max(1, Number(r.INTERVAL) || 1);
    const compte = r.COUNT ? Number(r.COUNT) : Infinity;
    const jusque = r.UNTIL ? Ariane.dateIcs(r.UNTIL, {}) : null;
    const finMs = jusque ? Ariane.instantIcs(Object.assign({}, jusque, jusque.jour ? { h: 23, mi: 59, s: 59, utc: false } : {})) : Infinity;
    const JOURS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
    const parJour = (r.BYDAY || '').split(',').filter(Boolean).map((x) => {
      const m = x.match(/^([+-]?\d+)?([A-Z]{2})$/);
      return m ? { n: m[1] ? Number(m[1]) : 0, j: JOURS[m[2]] } : null;
    }).filter(Boolean);
    const parJourMois = (r.BYMONTHDAY || '').split(',').filter(Boolean).map(Number);
    const parMois = (r.BYMONTH || '').split(',').filter(Boolean).map(Number);
    const mur = (y, mo, d) => Object.assign({}, debut, { y, mo, d });
    const valeur = (m) => Date.UTC(m.y, m.mo - 1, m.d);
    const joursDuMois = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const jourSem = (y, mo, d) => new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    const dansMois = (y, mo) => {
      const nb = joursDuMois(y, mo);
      if (parJour.length) {
        const out = [];
        for (const { n, j } of parJour) {
          const tous = [];
          for (let d = 1; d <= nb; d++) if (jourSem(y, mo, d) === j) tous.push(d);
          if (!n) out.push(...tous);
          else { const d = n > 0 ? tous[n - 1] : tous[tous.length + n]; if (d) out.push(d); }
        }
        return out.sort((a, b) => a - b);
      }
      if (parJourMois.length) return parJourMois.map((d) => (d < 0 ? nb + d + 1 : d)).filter((d) => d >= 1 && d <= nb).sort((a, b) => a - b);
      return debut.d <= nb ? [debut.d] : [];
    };
    const out = [];
    let vus = 0;
    const d0 = valeur(debut);
    const pousser = (m) => {
      if (valeur(m) < d0) return true;
      const t = Ariane.instantIcs(m);
      if (t > finMs || vus >= compte || t >= limiteMs) return false;
      vus += 1;
      out.push(m);
      return true;
    };
    for (let k = 0; k < 2000; k++) {
      let candidats = [];
      if (freq === 'DAILY') {
        const t = new Date(d0 + k * pas * 86400000);
        const m = mur(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
        if ((!parJour.length || parJour.some((x) => x.j === t.getUTCDay())) && (!parMois.length || parMois.includes(m.mo))) candidats = [m];
      } else if (freq === 'WEEKLY') {
        const lundi = d0 - ((new Date(d0).getUTCDay() + 6) % 7) * 86400000 + k * pas * 7 * 86400000;
        const js = parJour.length ? parJour.map((x) => x.j) : [new Date(d0).getUTCDay()];
        candidats = js.map((j) => new Date(lundi + ((j + 6) % 7) * 86400000)).sort((a, b) => a - b)
          .map((t) => mur(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()));
      } else if (freq === 'MONTHLY') {
        const tot = debut.mo - 1 + k * pas;
        const y = debut.y + Math.floor(tot / 12), mo = (tot % 12) + 1;
        if (!parMois.length || parMois.includes(mo)) candidats = dansMois(y, mo).map((d) => mur(y, mo, d));
      } else {
        const y = debut.y + k * pas;
        for (const mo of (parMois.length ? parMois : [debut.mo])) {
          const ds = (parJour.length || parJourMois.length) ? dansMois(y, mo) : (debut.d <= joursDuMois(y, mo) ? [debut.d] : []);
          candidats.push(...ds.map((d) => mur(y, mo, d)));
        }
      }
      for (const m of candidats) if (!pousser(m)) return out;
      if (out.length && Ariane.instantIcs(out[out.length - 1]) >= limiteMs) return out;
    }
    return out;
  }

  // Les événements d'un texte iCal entre deux jours (« AAAA-MM-JJ », fin
  // comprise), dépliés et convertis à la forme des événements d'Apple
  // Agenda. `cal` : { nom, couleur }.
  static evenementsIcs(texte, debutISO, finISO, cal) {
    const c = cal || {};
    const evs = Ariane.lireIcs(texte).filter((e) => e.statut !== 'CANCELLED');
    const borneD = String(debutISO).slice(0, 10);
    const borneF = String(finISO).slice(0, 10);
    const limite = new Date(Number(borneF.slice(0, 4)), Number(borneF.slice(5, 7)) - 1, Number(borneF.slice(8, 10)) + 1).getTime();
    // Les occurrences remplacées (RECURRENCE-ID) : clé uid|instant.
    const remplacees = new Set(evs.filter((e) => e.recurrenceId).map((e) => e.uid + '|' + Ariane.instantIcs(e.recurrenceId)));
    const out = [];
    for (const e of evs) {
      const t0 = Ariane.instantIcs(e.debut);
      let duree = e.fin ? Ariane.instantIcs(e.fin) - t0 : Ariane.dureeIcs(e.duree);
      if (!(duree > 0)) duree = e.debut.jour ? 86400000 : 0;
      const exclues = new Set(e.exdates.map((x) => Ariane.instantIcs(x)));
      const occ = e.rrule && !e.recurrenceId ? Ariane.repetitionsIcs(e.debut, e.rrule, limite) : [e.debut];
      for (const m of occ) {
        const t = Ariane.instantIcs(m);
        if (exclues.has(t)) continue;
        if (!e.recurrenceId && e.rrule && remplacees.has(e.uid + '|' + t)) continue;
        const debut = Ariane.isoLocal(t);
        const fin = Ariane.isoLocal(t + duree);
        if (fin.slice(0, 10) < borneD || debut.slice(0, 10) > borneF) continue;
        out.push({ id: 'ics:' + (e.uid || '') + '|' + debut, titre: e.titre || '', debut, fin, allDay: !!e.debut.jour,
          couleur: c.couleur || '', calendrier: c.nom || '', lieu: e.lieu || '', notes: e.notes || '',
          url: e.url || '', participants: e.participants.filter(Boolean), organisateur: e.organisateur || '', source: 'ics',
          pieces: e.pieces || [] });
      }
    }
    return out.sort((a, b) => a.debut.localeCompare(b.debut));
  }

  // ── Google Agenda synchronisé (API) : fonctions pures ──
  //  Chaque créneau d'une tâche devient un événement dans le calendrier
  //  Google de sa famille, comme avec Apple Agenda. La note garde, par
  //  créneau, « calendrier::événement » ; la relève ramène les déplacements.
  //  La connexion passe par l'application Google de l'utilisateur (son
  //  identifiant client) : aucune application n'est publiée avec Ariane.

  static get GOOGLE_PORTEES() {
    // Les tâches aussi : un seul compte relié sert l'agenda et les rappels.
    return ['https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
      'https://www.googleapis.com/auth/tasks'];
  }

  // Le défi PKCE (S256) d'un vérificateur, en base64url.
  static defiPkce(verificateur) {
    return require('crypto').createHash('sha256').update(String(verificateur)).digest('base64')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // L'adresse de la page de connexion de Google.
  static urlAutorisationGoogle(o) {
    const p = new URLSearchParams({
      client_id: o.clientId, redirect_uri: o.redirection, response_type: 'code',
      scope: Ariane.GOOGLE_PORTEES.join(' '), access_type: 'offline', prompt: 'consent',
      code_challenge: Ariane.defiPkce(o.verificateur), code_challenge_method: 'S256', state: o.etat,
    });
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + p.toString();
  }

  // Une heure locale « AAAA-MM-JJTHH:MM » pour l'API : avec son décalage, et
  // le fuseau du système.
  static dateHeureGoogle(iso, fuseau) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const dec = -d.getTimezoneOffset();
    const p = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0');
    const off = (dec >= 0 ? '+' : '-') + p(dec / 60) + ':' + p(dec % 60);
    const tz = fuseau || (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
    return Object.assign({ dateTime: m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00' + off }, tz ? { timeZone: tz } : {});
  }

  // L'heure locale « AAAA-MM-JJTHH:MM » d'une date de l'API ({ dateTime } ou
  // { date } d'une journée entière).
  static localDepuisGoogle(o) {
    if (!o) return '';
    if (o.dateTime) { const t = Date.parse(o.dateTime); return isNaN(t) ? '' : Ariane.isoLocal(t); }
    if (o.date) return String(o.date).slice(0, 10) + 'T00:00';
    return '';
  }

  // « calendrier::événement » et l'inverse.
  static idGoogle(cal, ev) { return cal && ev ? cal + '::' + ev : ''; }
  static partiesIdGoogle(s) {
    const t = String(s || '');
    const i = t.lastIndexOf('::');
    return i > 0 ? { cal: t.slice(0, i), ev: t.slice(i + 2) } : { cal: '', ev: '' };
  }

  // Le corps d'un événement : titre, horaires, description (extrait de la
  // note de travail, puis le lien vers la note), et la marque d'Ariane.
  static corpsEvenementGoogle(o) {
    const desc = [String(o.notes || '').trim(), o.lien ? tr('Note dans Obsidian : ') + o.lien : ''].filter(Boolean).join('\n\n');
    return {
      summary: o.titre || '', description: desc,
      start: Ariane.dateHeureGoogle(o.debut, o.fuseau), end: Ariane.dateHeureGoogle(o.fin, o.fuseau),
      extendedProperties: { private: { ariane: String(o.ref || ''), arianeIdx: String(o.idx == null ? '' : o.idx) } },
    };
  }

  // Ce qu'il faut faire pour qu'une tâche ait un événement par créneau dans
  // son calendrier : créer, mettre à jour, déplacer (changement de
  // calendrier : supprimer puis recréer), supprimer (créneau disparu).
  // t : { ref, crs: [{debut, fin}], ids: [« cal::ev »], cal }. Rend [op].
  static planPushGoogle(t) {
    const ops = [];
    const ids = t.ids || [];
    const crs = t.cal ? (t.crs || []) : [];
    crs.forEach((c, i) => {
      const p = Ariane.partiesIdGoogle(ids[i]);
      if (!p.ev) ops.push({ ref: t.ref, idx: i, op: 'creer', cal: t.cal, creneau: c });
      else if (p.cal !== t.cal) ops.push({ ref: t.ref, idx: i, op: 'deplacer', cal: t.cal, ancien: p, creneau: c });
      else ops.push({ ref: t.ref, idx: i, op: 'maj', cal: t.cal, ev: p.ev, creneau: c });
    });
    ids.forEach((id, i) => {
      if (i < crs.length) return;
      const p = Ariane.partiesIdGoogle(id);
      if (p.ev) ops.push({ ref: t.ref, idx: i, op: 'supprimer', ancien: p });
    });
    return ops;
  }

  // ── Rappels hors du Mac : Google Tasks et Microsoft To Do ──
  //  Même contrat qu'Apple Rappels : chaque tâche datée devient une tâche
  //  dans la liste de sa famille, la cocher termine la tâche, et une tâche
  //  ajoutée à la main dans une liste surveillée devient une tâche du coffre.
  //  La note garde l'identifiant dans « rappel-id », préfixé du service
  //  (« google:liste::tâche », « microsoft:liste::tâche ») : changer de
  //  service ne fait jamais prendre l'identifiant de l'un pour l'autre.

  static get MICROSOFT_PORTEES() { return ['Tasks.ReadWrite', 'offline_access']; }

  // L'adresse de la page de connexion de Microsoft (application publique,
  // PKCE, sans secret). `locataire` : « common » par défaut.
  static urlAutorisationMicrosoft(o) {
    const p = new URLSearchParams({
      client_id: o.clientId, response_type: 'code', redirect_uri: o.redirection, response_mode: 'query',
      scope: Ariane.MICROSOFT_PORTEES.join(' '), state: o.etat, prompt: 'select_account',
      code_challenge: Ariane.defiPkce(o.verificateur), code_challenge_method: 'S256',
    });
    return 'https://login.microsoftonline.com/' + encodeURIComponent(String(o.locataire || '').trim() || 'common')
      + '/oauth2/v2.0/authorize?' + p.toString();
  }

  static idRappel(fournisseur, liste, tache) {
    return fournisseur && liste && tache ? fournisseur + ':' + liste + '::' + tache : '';
  }

  // { fournisseur : 'apple' | 'google' | 'microsoft' | '', liste, tache }.
  // Un identifiant sans préfixe vient d'Apple Rappels.
  static partiesIdRappel(id) {
    const s = String(id || '').trim();
    if (!s) return { fournisseur: '', liste: '', tache: '' };
    const m = s.match(/^(google|microsoft):(.+)::([^:]+)$/);
    if (m) return { fournisseur: m[1], liste: m[2], tache: m[3] };
    return { fournisseur: 'apple', liste: '', tache: s };
  }

  // Une tâche Google : l'échéance n'y est qu'un jour, l'heure se perd.
  static corpsTacheGoogle(o) {
    const corps = {
      title: o.titre || '', notes: String(o.notes || ''),
      due: o.echeance ? o.echeance + 'T00:00:00.000Z' : null,
      status: o.termine ? 'completed' : 'needsAction',
    };
    if (!o.termine) corps.completed = null;
    return corps;
  }

  // Une date pour Graph : le jour (et l'heure) dans le fuseau donné ; sans
  // fuseau, le même instant exprimé en UTC.
  static dateGraph(jour, heure, fuseau) {
    const m = String(jour || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const h = /^\d{2}:\d{2}$/.test(heure || '') ? heure : '00:00';
    if (fuseau) return { dateTime: jour + 'T' + h + ':00', timeZone: fuseau };
    const d = new Date(+m[1], +m[2] - 1, +m[3], +h.slice(0, 2), +h.slice(3, 5));
    return { dateTime: d.toISOString().slice(0, 19), timeZone: 'UTC' };
  }

  // Une tâche Microsoft To Do : l'échéance est un jour ; l'heure devient
  // l'alerte du rappel, la priorité son importance.
  static corpsTacheMicrosoft(o) {
    const heure = o.echeance && /^\d{2}:\d{2}$/.test(o.heure || '') ? o.heure : '';
    return {
      title: o.titre || '', body: { content: String(o.notes || ''), contentType: 'text' },
      dueDateTime: Ariane.dateGraph(o.echeance, '', o.fuseau),
      isReminderOn: !!heure,
      reminderDateTime: heure ? Ariane.dateGraph(o.echeance, heure, o.fuseau) : null,
      importance: { haute: 'high', basse: 'low' }[o.priorite] || 'normal',
      status: o.termine ? 'completed' : 'notStarted',
    };
  }

  // Une date de Graph ({ dateTime, timeZone }) en heure locale
  // « AAAA-MM-JJTHH:MM ». Un fuseau nommé est celui qu'Ariane a envoyé.
  static localDepuisGraph(o) {
    if (!o || !o.dateTime) return '';
    const s = String(o.dateTime).slice(0, 19);
    if (!o.timeZone || /^utc$/i.test(o.timeZone)) {
      const t = Date.parse(s + 'Z');
      return isNaN(t) ? '' : Ariane.isoLocal(t);
    }
    return s.slice(0, 16);
  }

  // Ce que la relève lit d'une tâche distante : { titre, coche, due }, due
  // valant « AAAA-MM-JJ » ou « AAAA-MM-JJTHH:MM ».
  static etatTacheDistante(fournisseur, j) {
    const x = j || {};
    if (fournisseur === 'google') {
      return { titre: String(x.title || ''), coche: x.status === 'completed', due: x.due ? String(x.due).slice(0, 10) : '' };
    }
    let jour = '';
    if (x.dueDateTime && x.dueDateTime.dateTime) {
      // Une échéance de To Do est un jour. Minuit pile : on le lit tel quel ;
      // sinon, c'est un minuit local exprimé en UTC, qu'on ramène.
      const brut = String(x.dueDateTime.dateTime);
      jour = /T00:00(?::00)?/.test(brut) ? brut.slice(0, 10) : Ariane.localDepuisGraph(x.dueDateTime).slice(0, 10);
    }
    let heure = '';
    if (jour && x.isReminderOn && x.reminderDateTime) {
      const r = Ariane.localDepuisGraph(x.reminderDateTime);
      if (r.slice(0, 10) === jour) heure = r.slice(11, 16);
    }
    return { titre: String(x.title || ''), coche: x.status === 'completed', due: jour ? jour + (heure ? 'T' + heure : '') : '' };
  }

  // Le corps d'une note neuve associée à un événement Apple Calendrier (clic
  // droit sur un événement de la vue calendrier — pas un créneau de tâche :
  // ça reste un événement, pas quelque chose à faire). Note libre, sans
  // frontmatter de tâche ; `Événement ID` la relie à l'événement d'origine
  // pour qui veut le retrouver, sans les synchros d'un jalon — une note n'a
  // pas de date à tenir à jour.
  // Une tâche relève-t-elle d'Apple Rappels ? Une échéance suffit, un rappel
  // déjà lié aussi. Et une synchronisation passée, enfin : une tâche revenue
  // d'« abandonnée » n'a plus ni rappel ni, parfois, d'échéance, mais elle
  // avait bien un rappel avant qu'on le retire, et doit le retrouver.
  static rappelConcerne(statut, echeance, rappelId, instantane) {
    const rid = String(rappelId || '').trim();
    const dejaSynchronisee = !!String(instantane || '').trim();
    if (!String(echeance || '').trim() && !rid && !dejaSynchronisee) return false;
    // Terminée ou abandonnée sans rappel : il n'y a rien à créer ni à retirer.
    if ((statut === 'terminée' || statut === 'abandonnée') && !rid) return false;
    return true;
  }

  // Une tâche abandonnée n'a plus rien à faire dans Apple Rappels : à la
  // différence d'une tâche terminée, qu'on coche, on retire son rappel. Encore
  // faut-il qu'un rappel existe, et que l'utilisateur n'ait pas coupé cela.
  static rappelASupprimer(statut, rappelId, reglages) {
    if (String(statut || '') !== 'abandonnée') return false;
    if (!String(rappelId || '').trim()) return false;
    return (reglages || {}).rappelsSupprimerAbandonnees !== false;
  }

  // Un chemin de dossier, réduit à ce qui l'identifie : casse ignorée, et
  // zéros de tête retirés du numéro qui ouvre chaque segment. « 7 - Journal »
  // et « 07 - Journal » se ramènent ainsi au même.
  static normaliserDossier(chemin) {
    return String(chemin || '').split('/')
      .map((seg) => seg.trim().replace(/^0+(\d)/, '$1').toLowerCase())
      .filter(Boolean).join('/');
  }

  // Le dossier réel que désigne un réglage devenu faux. Rend '' si le dossier
  // existe tel quel, ou si rien ne lui correspond : renommer les dossiers d'un
  // coffre (« 7 - X » en « 07 - X ») laissait sinon les réglages en arrière,
  // et le greffon recréait le dossier disparu à la première écriture.
  static dossierEquivalent(nom, existants) {
    const voulu = String(nom || '').trim();
    if (!voulu) return '';
    const liste = existants || [];
    if (liste.includes(voulu)) return '';
    const cle = Ariane.normaliserDossier(voulu);
    if (!cle) return '';
    const candidats = liste.filter((d) => Ariane.normaliserDossier(d) === cle);
    if (candidats.length === 1) return candidats[0];
    if (candidats.length > 1) return '';
    // Renumérotation : même nom, autre numéro (« 1 - Annotations » devenu
    // « 02 - Annotations »). Retenu seulement si un seul dossier existant
    // porte ce nom, au même niveau : en cas de doute, on ne choisit pas.
    const seul = Ariane.dossierSansNumero(voulu);
    if (!seul || seul === cle) return '';
    const parNom = liste.filter((d) => Ariane.dossierSansNumero(d) === seul);
    return parNom.length === 1 ? parNom[0] : '';
  }

  // Un chemin de dossier sans les numéros de tête de ses segments, en
  // minuscules : « 04 - Livrables/1 - Réunions » donne « livrables/réunions ».
  static dossierSansNumero(chemin) {
    return Ariane.normaliserDossier(chemin).split('/')
      .map((seg) => seg.replace(/^\d+\s*-\s*/, '')).join('/');
  }

  // L'identifiant d'événement Apple porté par un frontmatter, s'il y en a un.
  // C'est ce qui relie une note libre, ou un jalon, à l'événement d'origine.
  static idEvenementDe(fm) {
    return String(((fm || {})['Événement ID']) || '').trim();
  }

  // ── Ressources d'une tâche ───────────────────────────────────────────────
  //  Les notes et fichiers dont la tâche se sert (ce qu'elle produit va dans
  //  Livrable et Fichier). Une liste de liens, sans doublon.
  static cibleRessource(lien) {
    return String(lien || '').trim().replace(/^!?\[\[/, '').replace(/\]\]$/, '')
      .split('|')[0].split('#')[0].trim().normalize('NFC');
  }

  static ressourcesAvec(liste, lien) {
    const l = [].concat(liste || []).map(String).filter(Boolean);
    const c = Ariane.cibleRessource(lien);
    return !c || l.some((x) => Ariane.cibleRessource(x) === c) ? l : l.concat([lien]);
  }

  static ressourcesSans(liste, lien) {
    const c = Ariane.cibleRessource(lien);
    return [].concat(liste || []).map(String).filter((x) => x && Ariane.cibleRessource(x) !== c);
  }

  // Les propriétés qu'Ariane tient seule : elles restent dans la note, mais
  // sous « Détails techniques », pour que seul l'utile s'affiche.
  static proprieteTechnique(concept, cleNue) {
    return ['terminee', 'sans-echeance', 'liste', 'rappel-id', 'agenda-id', 'temps-reel'].includes(concept)
      || /^(aliases|cree|modifie|type|temps|temps-reel|événement id|synchro .*|google .*)$/.test(String(cleNue || ''));
  }

  // Une tâche close : terminée ou abandonnée.
  static tacheClose(t) {
    return !!t && (t.statut === 'terminée' || t.statut === 'abandonnée' || t.terminee === true);
  }

  // Le nom nu d'une clé de propriété, sans préfixe ni casse.
  static cleFamilleNue(cle, prefixe) {
    const c = String(cle || '').trim().toLowerCase();
    const p = String(prefixe || '').toLowerCase();
    return p && c.startsWith(p) ? c.slice(p.length).trim() : c;
  }

  // « Fichier » n'est plus un champ de famille : Ressources le remplace.
  static famillesSansFichier(familles, prefixe) {
    if (!Array.isArray(familles)) return familles;
    return familles.map((f) => (f && Array.isArray(f.proprietes)
      ? Object.assign({}, f, { proprietes: f.proprietes.filter((p) => Ariane.cleFamilleNue(p && p.cle, prefixe) !== 'fichier') })
      : f));
  }

  // Ce que devient un ancien champ Fichier : ses liens rejoignent les
  // ressources ; un chemin écrit en clair, sans équivalent, reste à sa place.
  static repriseChampFichier(valeur, ressources) {
    const v = [].concat(valeur == null ? [] : valeur).map((x) => String(x).trim()).filter(Boolean);
    let liste = [].concat(ressources || []).map(String).filter(Boolean);
    const reste = [];
    for (const x of v) {
      if (/^\[\[[^\]]+\]\]$/.test(x)) liste = Ariane.ressourcesAvec(liste, x);
      else reste.push(x);
    }
    return { ressources: liste, reste };
  }

  // Un champ de famille se montre s'il est rempli, ou s'il appartient à la
  // famille de la tâche. Un champ rempli n'est jamais caché.
  static champFamilleVisible(cle, valeur, famille, prefixe) {
    const v = [].concat(valeur == null ? [] : valeur).map((x) => String(x).trim()).filter(Boolean);
    if (v.length) return true;
    const nue = Ariane.cleFamilleNue(cle, prefixe);
    return ((famille && famille.proprietes) || []).some((p) => Ariane.cleFamilleNue(p && p.cle, prefixe) === nue);
  }

  // ── Pièces jointes d'un événement ────────────────────────────────────────
  //  Calendrier donne leur nom, leur type, leur taille et leur place sur le
  //  disque ; leur contenu est dans un dossier que macOS protège. Un fichier
  //  reçu avec une invitation vient de n'importe qui : seuls les documents
  //  courants s'ouvrent ou s'importent, jamais un programme ni un script.

  // En forme composée (NFC) : Calendrier rend les accents décomposés, le
  // coffre les garde composés, et deux formes du même nom ne s'égalent pas.
  static nomFichierPiece(nom) {
    const n = String(nom || '').normalize('NFC').replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, '-').replace(/^\.+/, '').trim();
    return n || 'piece-jointe';
  }

  static piecePermise(nom) {
    const m = /\.([a-z0-9]+)$/i.exec(String(nom || ''));
    return !!m && new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt',
      'md', 'csv', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'tif', 'tiff', 'mp3', 'm4a', 'wav', 'mp4', 'mov']).has(m[1].toLowerCase());
  }

  // Le champ rendu par le script d'agenda : pièces séparées par \u001e,
  // valeurs par \u001d (nom, type, taille, chemin local, adresse). Un chemin
  // n'est gardé que dans le dossier de Calendrier ; une adresse, en http(s),
  // hors du serveur iCloud, qui exige une connexion.
  static lirePiecesEvenement(champ) {
    const out = [];
    for (const brut of String(champ || '').split('\u001e')) {
      const [nom, type, taille, local, url] = brut.split('\u001d');
      if (!nom) continue;
      const chemin = /\/Library\/Group Containers\/group\.com\.apple\.calendar\/Attachments\//.test(local || '')
        && !String(local).includes('/../') ? local : '';
      const lien = /^https?:\/\//i.test(url || '') && !/^https?:\/\/[^/]*\bicloud\.com\//i.test(url) ? url : '';
      out.push({ nom, type: type || '', taille: Number(taille) || 0, local: chemin, url: lien });
    }
    return out;
  }

  // ATTACH d'un fichier iCal : seules les adresses web valent ici (le contenu
  // encodé dans le fichier serait trop lourd à garder pour chaque occurrence).
  static pieceIcs(valeur, params) {
    const p = params || {};
    const url = String(valeur || '').trim();
    if (p.VALUE === 'BINARY' || p.ENCODING || !/^https?:\/\//i.test(url)) return null;
    let nom = p.FILENAME || p['X-FILENAME'] || '';
    if (!nom) {
      const bout = url.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() || '';
      try { nom = decodeURIComponent(bout); } catch (e) { nom = bout; }
    }
    return { nom: nom || url, type: p.FMTTYPE || '', taille: 0, local: '', url };
  }

  static tailleLisible(octets) {
    const n = Number(octets) || 0;
    if (n <= 0) return '';
    if (n < 1024) return n + ' o';
    if (n < 1048576) return Math.round(n / 1024) + ' Ko';
    return String(Math.round(n / 104857.6) / 10).replace('.', ',') + ' Mo';
  }

  // « QUIRICONI.pdf (PDF, 659 Ko) » ; `nom` remplace au besoin le nom affiché.
  static libellePiece(p, nom) {
    const ext = /\.([a-z0-9]+)$/i.exec(String(p.nom || ''));
    const genre = ext ? ext[1] : String(p.type || '').split(/[/;]/).pop();
    const infos = [String(genre || '').toUpperCase(), Ariane.tailleLisible(p.taille)].filter(Boolean);
    return (nom || p.nom) + (infos.length ? ' (' + infos.join(', ') + ')' : '');
  }

  // Un fichier du coffre est la copie d'une pièce : même extension, même
  // taille, et le même nom, au numéro près qu'Obsidian ajoute aux homonymes.
  static fichierEstPiece(f, p) {
    const nom = Ariane.nomFichierPiece(p && p.nom);
    const i = nom.lastIndexOf('.');
    if (i <= 0 || !f || !f.name || !p.taille || !f.stat || f.stat.size !== p.taille) return false;
    const racine = nom.slice(0, i), ext = nom.slice(i);
    const nomF = String(f.name).normalize('NFC');
    if (!nomF.endsWith(ext)) return false;
    const base = nomF.slice(0, -ext.length);
    return base === racine || (base.startsWith(racine + ' ') && /^\d+$/.test(base.slice(racine.length + 1)));
  }

  // Le bloc d'une note d'événement. `liens` : Map(pièce -> lien Markdown vers
  // sa copie du coffre) ; sans copie, le nom seul, ou un lien vers l'adresse.
  static blocPiecesEvenement(pieces, liens) {
    if (!(pieces || []).length) return '';
    // En gras, pas en titre : ce dossier peut numéroter ses titres, et le bloc,
    // ainsi modifié, serait réécrit à chaque passe.
    const l = ['<!-- ariane:pieces -->', '**' + tr('Pièces jointes') + '**', ''];
    for (const p of pieces) {
      const lien = liens && liens.get(p);
      const nom = lien || (p.url ? '[' + p.nom.replace(/[[\]]/g, '') + '](' + p.url.replace(/\)/g, '%29') + ')' : p.nom);
      l.push('- ' + Ariane.libellePiece(p, nom));
    }
    l.push('<!-- /ariane:pieces -->');
    return l.join('\n');
  }

  // Remplace le bloc, ou le pose sous le titre de la note ; un bloc vide
  // retire l'ancien. Le reste de la note ne change pas.
  static corpsAvecBloc(corps, nom, bloc) {
    const t = String(corps || '');
    const re = new RegExp('<!-- ariane:' + nom + ' -->[\\s\\S]*?<!-- /ariane:' + nom + ' -->\\n?');
    if (re.test(t)) return t.replace(re, () => (bloc ? bloc + '\n' : ''));
    if (!bloc) return t;
    const fm = t.startsWith('---\n') ? t.indexOf('\n---', 4) : -1;
    const debut = fm >= 0 ? fm + 4 : 0;
    const m = /^# .*$/m.exec(t.slice(debut));
    const pos = m ? debut + m.index + m[0].length : debut;
    const avant = t.slice(0, pos), apres = t.slice(pos).replace(/^\n+/, '');
    return avant.replace(/\n*$/, '\n') + (m ? '\n' : '') + bloc + '\n' + (apres ? '\n' + apres : '');
  }

  // Comme corpsAvecBloc, mais le bloc va à la fin de la note, après le texte
  // de l'utilisateur ; s'il était ailleurs, il y est déplacé. Un bloc déjà à
  // la fin et inchangé rend le corps à l'identique (pas d'écriture).
  static corpsAvecBlocEnFin(corps, nom, bloc) {
    const t = String(corps || '');
    const re = new RegExp('\\n*<!-- ariane:' + nom + ' -->[\\s\\S]*?<!-- /ariane:' + nom + ' -->\\n?');
    const sans = t.replace(re, '\n');
    if (!bloc) return re.test(t) ? sans.replace(/^\n+/, '') : t;
    const fm = sans.startsWith('---\n') ? sans.indexOf('\n---', 4) : -1;
    const debut = fm >= 0 ? sans.indexOf('\n', fm + 4) + 1 : 0;
    const tete = sans.slice(0, debut);
    const reste = sans.slice(debut).replace(/\s+$/, '');
    return tete + (reste ? reste + '\n\n' : '') + bloc + '\n';
  }

  static corpsAvecPieces(corps, bloc) {
    return Ariane.corpsAvecBloc(corps, 'pieces', bloc);
  }

  // ── Notes d'événement ────────────────────────────────────────────────────
  //  Chaque événement a sa note, pivot auquel tâches, fichiers et comptes
  //  rendus se relient par de simples liens. L'agenda fait foi pour les
  //  propriétés listées par champsNoteEvenement et pour les blocs d'Ariane ;
  //  le reste de la note n'appartient qu'à l'utilisateur. Une séance se
  //  reconnaît à son identifiant ET à sa date : une série les partage.

  // L'identifiant qui survit à un déplacement. Celui d'un agenda iCal porte
  // l'instant de l'occurrence, et changerait avec elle.
  static idStableEvenement(id) {
    const s = String(id || '').trim();
    const m = /^(ics:.*)\|\d{4}-\d{2}-\d{2}(?:T[\d:]+)?$/.exec(s);
    return m ? m[1] : s;
  }

  static quandEvenement(e) {
    const d = String((e && e.debut) || '');
    if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return '';
    return e.allDay || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(d) ? d.slice(0, 10) : d.slice(0, 16);
  }

  // Un événement commencé ne se prépare plus : on ne peut que lui faire suite.
  // Un événement d'un jour entier reste à venir jusqu'à la fin de son jour.
  static evenementPasse(e, maintenant) {
    const quand = Ariane.quandEvenement(e);
    if (!quand) return false;
    const ici = Ariane.isoLocal(maintenant instanceof Date ? maintenant.getTime() : maintenant);
    return quand.length === 10 ? quand < ici.slice(0, 10) : quand <= ici.slice(0, 16);
  }

  // Une note naît dès que l'événement existe : de l'origine du coffre à un an
  // devant soi.
  static evenementDansHorizon(e, origine, aujourdhui) {
    const jour = Ariane.quandEvenement(e).slice(0, 10);
    return !!jour && jour >= origine && jour <= Ariane.decalerJour(aujourdhui, 365);
  }

  static libelleEvenement(e) {
    return Ariane.quandEvenement(e).replace('T', ' ') + ' ' + (String((e && e.titre) || '').trim() || tr('(sans titre)'));
  }

  // Le format se règle (noteEvenementFormat) ; « EV-{{date}}-{{heure}} »
  // par défaut, l'heure ôtée pour un événement d'une journée entière.
  static nomNoteEvenement(e, format) {
    return nomSelonFormat(format || 'EV-{{date}}-{{heure}}', Ariane.quandEvenement(e), e && e.titre)
      || ('EV-' + Ariane.quandEvenement(e).slice(0, 10).replace(/-/g, ''));
  }

  // L'ancien nom d'une note d'événement : daté de sa création, non de l'événement.
  static estAncienNomNoteEvenement(nom) {
    return /^EV-\d{12}(-\d+)?$/.test(String(nom || ''));
  }

  // Identifiant et instant lus dans le texte d'une note, pour reconnaître
  // celle que le cache d'Obsidian n'a pas encore indexée.
  static enteteNoteEvenement(texte) {
    const t = String(texte || '');
    const fin = t.startsWith('---\n') ? t.indexOf('\n---', 4) : -1;
    const y = fin > 0 ? t.slice(4, fin) : '';
    const lire = (k) => {
      const m = new RegExp('^' + k + ':[ \\t]*(.*)$', 'm').exec(y);
      return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
    };
    return { id: Ariane.idStableEvenement(lire('Événement ID')),
      quand: Ariane.quandDeNoteEvenement({ 'Début': lire('Début'), Date: lire('Date') }) };
  }

  // Les propriétés que l'agenda tient à jour. Une valeur vide retire la clé.
  static champsNoteEvenement(e) {
    const quand = Ariane.quandEvenement(e);
    const fin = String((e && e.fin) || '');
    return {
      'Événement ID': Ariane.idStableEvenement(e.id),
      Titre: String(e.titre || '').trim(),
      Date: quand.slice(0, 10),
      'Début': quand,
      Fin: e.allDay ? fin.slice(0, 10) : fin.slice(0, 16),
      Calendrier: e.calendrier || '',
      Lieu: e.lieu || '',
      Organisateur: e.organisateur || '',
      Participants: (e.participants || []).filter(Boolean),
      Lien: e.url || '',
    };
  }

  // Ce qu'il faut écrire pour aligner une note sur l'événement : { poser,
  // retirer }, vides si elle est à jour (aucune écriture alors).
  static ecartNoteEvenement(fm, e) {
    const n = (v) => JSON.stringify([].concat(v == null ? [] : v).map(String).filter(Boolean));
    const poser = {};
    const retirer = [];
    const f = fm || {};
    for (const [k, v] of Object.entries(Ariane.champsNoteEvenement(e))) {
      if (n(f[k]) === n(v)) continue;
      if (n(v) === '[]') retirer.push(k); else poser[k] = v;
    }
    if (f['Statut agenda'] != null) retirer.push('Statut agenda');
    return { poser, retirer };
  }

  static quandDeNoteEvenement(fm) {
    const f = fm || {};
    const d = String(f['Début'] || '').trim();
    if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?/.test(d)) return d.slice(0, d.length > 10 ? 16 : 10);
    return String(f.Date || '').trim().slice(0, 10);
  }

  // Relie notes et événements lus. notes : [{ cle, id, quand }]. D'abord le
  // même instant, puis le même jour (l'heure a changé), puis, pour un
  // événement unique, son seul homonyme (il a changé de jour). Dans une série,
  // une séance sans correspondant n'est jamais confondue avec une autre.
  static apparierNotesEvenements(notes, evenements) {
    const paires = new Map();
    const libres = new Map();
    for (const e of evenements || []) {
      const id = Ariane.idStableEvenement(e && e.id);
      if (id) (libres.get(id) || libres.set(id, []).get(id)).push(e);
    }
    const total = new Map([...libres].map(([k, l]) => [k, l.length]));
    const passe = (test) => {
      for (const n of notes || []) {
        if (paires.has(n.cle)) continue;
        const l = libres.get(n.id) || [];
        const i = l.findIndex((e) => test(n, Ariane.quandEvenement(e)));
        if (i >= 0) paires.set(n.cle, l.splice(i, 1)[0]);
      }
    };
    passe((n, q) => q === n.quand);
    passe((n, q) => q.slice(0, 10) === String(n.quand).slice(0, 10));
    passe((n) => total.get(n.id) === 1);
    return { paires, restants: [...libres.values()].flat() };
  }

  // L'échéance que fixent des événements : le dernier d'entre eux.
  static echeanceDesQuands(quands) {
    const q = [].concat(quands || []).map(String).filter(Boolean).sort();
    if (!q.length) return null;
    const der = q[q.length - 1];
    return { echeance: der.slice(0, 10), heure: der.length > 10 ? der.slice(11, 16) : '' };
  }

  // Une note peut être jugée disparue si la lecture couvrait son jour et son
  // calendrier, et si l'événement n'a pas été écarté comme créneau d'Ariane.
  static noteEvenementJugeable(n, bornes, lecture) {
    const l = lecture || {};
    const jour = String(n.quand || '').slice(0, 10);
    const cal = String(n.calendrier || '').trim().toLowerCase();
    return !!(l.ok && jour && cal && bornes && jour >= bornes.debut && jour <= bornes.fin
      && (l.calendriers || []).some((c) => String(c).toLowerCase() === cal)
      && !(l.ignores && l.ignores.has(n.id)));
  }

  // La description de l'agenda, dans un encadré repliable (« callout »),
  // replié par défaut.
  static blocDescriptionEvenement(texte) {
    const t = String(texte || '').trim().replace(/<!--/g, '&lt;!--');
    if (!t) return '';
    const lignes = t.split(/\r?\n/).map((l) => (l.trim() ? '> ' + l : '>'));
    return ['<!-- ariane:description -->', '> [!info]- ' + tr('Description'), ...lignes, '<!-- /ariane:description -->'].join('\n');
  }

  // Le corps d'une note d'événement : ses blocs et, si l'utilisateur ne l'a
  // pas changé, son titre. Tout le reste est conservé tel quel. Les pièces
  // jointes sous le titre ; la description de l'agenda à la fin, après les
  // notes de l'utilisateur (demande du 2026-11-19).
  static corpsNoteEvenement(corps, e, titreAvant, piecesRestantes) {
    let t = Ariane.corpsAvecBloc(corps, 'pieces', Ariane.blocPiecesEvenement(piecesRestantes || []));
    t = Ariane.corpsAvecBlocEnFin(t, 'description', Ariane.blocDescriptionEvenement(e && e.notes));
    const titre = String((e && e.titre) || '').trim();
    if (titre && titreAvant && titre !== titreAvant) {
      const m = /^# (.*)$/m.exec(t);
      if (m && m[1].trim() === titreAvant) t = t.slice(0, m.index) + '# ' + titre + t.slice(m.index + m[0].length);
    }
    return t;
  }

  static corpsNouvelleNoteEvenement(champs) {
    const c = champs || {};
    const q = Ariane.yamlChaine;
    const titre = c.intitule || 'Sans titre';
    const l = [];
    l.push('---');
    l.push('aliases:');
    l.push('  - ' + q(titre));
    l.push('Type: evenement');
    l.push('Événement ID:' + (c.evenementId ? ' ' + q(c.evenementId) : ''));
    l.push('Date:' + (c.date ? ' ' + c.date : ''));
    l.push('Ressources: []');
    l.push('tags:');
    // Le titre suit directement les propriétés : pas de ligne vide entre
    // les deux, qu'Obsidian affiche comme un blanc sous l'en-tête.
    l.push('---');
    l.push('# ' + titre);
    l.push('');
    return l.join('\n');
  }

  // Référence nue d'un lien, alias compris : « [[T26-001|partie 2]] » rend
  // « T26-001 ».
  // Les descendantes d'une tâche (filles, petites-filles…), par le lien
  // « parent » de chacune. Une boucle dans les rattachements ne fait pas
  // tourner sans fin : chaque tâche n'est vue qu'une fois.
  static descendantesDe(ref, taches) {
    const filles = new Map();
    for (const t of taches || []) {
      const p = Ariane.refDeLien(t.parent || '');
      if (!p) continue;
      if (!filles.has(p)) filles.set(p, []);
      filles.get(p).push(t.ref);
    }
    const vues = new Set([ref]);
    const out = [];
    const file = [ref];
    while (file.length) {
      for (const f of filles.get(file.shift()) || []) {
        if (vues.has(f)) continue;
        vues.add(f);
        out.push(f);
        file.push(f);
      }
    }
    return out;
  }

  // La réponse de l'IA pour une séance (promptSeance), rendue sûre : seules
  // les références connues sont retenues, une fois chacune ; les intitulés à
  // créer sont nettoyés, et l'un d'eux qui reprend mot pour mot une fille
  // connue la retient au lieu de la recréer. Tolère un tableau nu de titres.
  static propositionSeance(j, filles) {
    const connues = new Map((filles || []).map((t) => [t.ref, t]));
    const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
    const parNom = new Map((filles || []).map((t) => [norm(t.intitule), t.ref]));
    const retenir = [];
    const creer = [];
    const garder = (ref) => { if (connues.has(ref) && !retenir.includes(ref)) retenir.push(ref); };
    const o = Array.isArray(j) ? { creer: j } : (j || {});
    for (const r of [].concat(o.retenir || [])) garder(String(r || '').trim());
    for (const c of [].concat(o.creer || [])) {
      const titre = String(typeof c === 'string' ? c : (c && (c.titre || c.title)) || '')
        .replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '');
      if (!titre) continue;
      const deja = parNom.get(norm(titre));
      if (deja) { garder(deja); continue; }
      if (!creer.some((x) => norm(x.titre) === norm(titre))) creer.push({ titre });
    }
    return { retenir, creer };
  }

  static refDeLien(v) {
    return String(v == null ? '' : v).replace(/^\[\[|\]\]$/g, '').replace(/\|.*$/, '').trim();
  }

  // Le chemin d'une note désigne-t-il une tâche, et sous quelle référence ?
  // Une tâche est une note .md du dossier des tâches (sous-dossiers compris) ;
  // les anciennes références « T26-001 » restent reconnues où qu'elles soient.
  // La référence EST le nom de fichier, quel qu'il soit — plus de forme imposée.
  static refDepuisChemin(chemin, dossier) {
    const p = String(chemin || '');
    if (!/\.md$/i.test(p)) return null;
    const base = p.slice(p.lastIndexOf('/') + 1).replace(/\.md$/i, '');
    const d = String(dossier || '').replace(/^\/+|\/+$/g, '');
    if (d && p.startsWith(d + '/')) return base;
    const m = p.match(/(?:^|\/)(T\d{2}-\d{3,4})\.md$/);
    return m ? m[1] : null;
  }

  // La date d'achèvement se déduit du statut, elle ne se saisit pas. Rendre
  // null veut dire « ne rien écrire », ce qui compte : réécrire à l'identique
  // relancerait l'événement de modification et ferait tourner la boucle.
  // Une tâche abandonnée n'est pas une tâche achevée, elle ne reçoit pas de date.
  static achevementAEcrire(fm, aujourdhui) {
    if (!fm || (fm.Type || fm.type) !== 'tache') return null;
    const dejaPosee = String(fm['termine-le'] == null ? '' : fm['termine-le']).trim();
    if (fm.statut === 'terminée') return dejaPosee ? null : aujourdhui;
    return dejaPosee ? '' : null;
  }

  // « Sans échéance » est une vraie propriété (case) mais elle ne se saisit
  // pas : elle vaut vrai tant que la tâche n'a pas d'échéance. Rendre null veut
  // dire « ne rien réécrire » — sinon l'écoute de modification tournerait en
  // boucle. `actuel` est la valeur déjà dans la note (true/false/undefined).
  static sansEcheanceAEcrire(echeance, actuel) {
    const attendu = !String(echeance == null ? '' : echeance).trim();
    return actuel === attendu ? null : attendu;
  }

  // Contenu du bloc d'accès, sans ses marques. Une action n'en a pas besoin :
  // un bloc vide dans chaque note d'action ne serait que du bruit. Un
  // livrable non plus : la propriété le montre déjà, le bloc le répétait.
  static blocTache(fm, meta) {
    const c = Ariane.champTache(fm);
    if (!c.retenu) return '';
    const l = [];
    if (c.conflits.length) {
      l.push('> [!warning] ' + tr('Conflit de champs') + ' : ' + c.conflits.join(', ')
             + '. ' + tr('Seul le premier est retenu.'));
      l.push('');
    }
    if (c.retenu === 'source') {
      l.push('**' + tr('Source') + '** ' + String(fm.source).trim());
      const acces = [];
      if (meta && meta.uriPdf) acces.push('[' + tr('Ouvrir le PDF') + '](' + meta.uriPdf + ')');
      if (meta && meta.uriZotero) acces.push('[' + tr('Ouvrir dans Zotero') + '](' + meta.uriZotero + ')');
      if (acces.length) { l.push(''); l.push(acces.join('  ·  ')); }
    } else if (c.retenu === 'livrable') {
      // La propriété suffit ; seul un conflit de champs mérite le bloc.
    } else {
      const chemin = String(fm.fichier).trim();
      l.push('**' + tr('Fichier') + '** `' + chemin.split('/').pop() + '`');
      if (meta && (meta.modifie || meta.ouvert)) {
        const bouts = [];
        if (meta.modifie) bouts.push(tr('modifié le') + ' ' + meta.modifie);
        if (meta.ouvert) bouts.push(tr('ouvert le') + ' ' + meta.ouvert);
        l.push('');
        l.push('*' + bouts.join('  ·  ') + '*');
      }
    }
    return l.join('\n').trim();
  }

  // Libellé d'une note du coffre dans le sélecteur. L'alias passe devant : c'est
  // sous ce nom que Monsieur connaît ses notes, « NC-202607081912 » ne disant
  // rien à personne. Le nom de fichier suit tout de même, pour rester cherchable.
  static libelleNote(fm, basename) {
    const alias = []
      .concat((fm && fm.aliases) || [])
      .map((a) => String(a).trim())
      .filter(Boolean);
    return alias.length ? alias.join(' / ') + '  ·  ' + basename : basename;
  }

  // La référence auteur-année qu'un texte libre désigne : « Hardy et al.
  // (2020) », « Weick, 1993 », « Hardy & Maguire 2020 ». La dernière du
  // texte, au format des références citées ({ auteurs, annee, annee4,
  // etAl }) ; null sans année.
  static refAuteurAnnee(texte) {
    const NOM = "[A-ZÀ-Ý][\\p{L}'’-]+";
    const SEP = '\\s*(?:,|&|;|\\bet\\b|\\band\\b)\\s*';
    const re = new RegExp('(' + NOM + '(?:' + SEP + NOM + ')*)(\\s+et\\s+al\\.?)?\\s*,?\\s*\\(?\\s*((?:1[5-9]|20)\\d\\d)([a-z]?)(?![\\d\\p{L}])', 'gu');
    let m;
    let der = null;
    while ((m = re.exec(String(texte || '')))) der = m;
    if (!der) return null;
    const auteurs = der[1].split(new RegExp(SEP, 'u')).map((x) => x.trim()).filter(Boolean);
    return { auteurs, annee: der[3] + der[4], annee4: der[3], etAl: !!der[2] };
  }

  // Libellé d'une fiche Zotero dans le sélecteur. Tout y est réuni pour que la
  // recherche approchée morde sur l'auteur, l'année, le titre ou la clé : on ne
  // retient pas une clé de citation par cœur.
  static libelleSource(fm, basename) {
    const f = fm || {};
    const auteurs = []
      .concat(f.creators || [])
      .map((c) => String(c).replace(/^\[\[|\]\]$/g, '').trim())
      .filter(Boolean);
    const bouts = [];
    if (auteurs.length) bouts.push(auteurs.slice(0, 3).join(', '));
    if (f.year) bouts.push('(' + f.year + ')');
    if (f.title) bouts.push('— ' + String(f.title));
    bouts.push('· ' + basename);
    return bouts.join(' ');
  }

  // Les tâches les plus probables pour un créneau qu'on vient de tracer dans
  // le calendrier, du plus au moins probable, chacune avec la raison qui l'a
  // fait monter (affichée à côté du nom). Quatre indices, qui se cumulent :
  //   · le travail récent : une tâche travaillée la veille est plus probable
  //     qu'une tâche laissée depuis un mois (décroissance sur une semaine) ;
  //   · la frise : le jour tombe entre son début et son échéance ;
  //   · l'échéance qui approche (décroissance sur dix jours), ou dépassée ;
  //   · le statut et la priorité.
  // Terminées, abandonnées et jalons sont écartés : on n'y travaille plus, ou
  // on n'y travaille pas.
  static suggererTachesCreneau(taches, jour) {
    const j = Ariane.jourValide(jour);
    const sortie = [];
    for (const t of (taches || [])) {
      if (!t || !t.ref || t.jalon) continue;
      const st = String(t.statut || 'à faire');
      if (st === 'terminée' || st === 'abandonnée') continue;
      let score = st === 'en cours' ? 30 : st === 'en attente' ? -10 : 10;
      score += t.priorite === 'haute' ? 8 : t.priorite === 'moyenne' ? 4 : 0;
      const raisons = [];   // [poids, texte] : la plus lourde est affichée

      // Le dernier créneau en date, avant ou le jour même ; à défaut le plus
      // proche après (une tâche déjà planifiée demain compte aussi).
      let ecartCreneau = null;
      for (const c of Ariane.creneauxDeTache([].concat(t.creneaux || []))) {
        const e = j ? Ariane.ecartJours(c.debut.slice(0, 10), j) : null;
        if (e === null) continue;
        if (ecartCreneau === null || Math.abs(e) < Math.abs(ecartCreneau)) ecartCreneau = e;
      }
      if (ecartCreneau !== null) {
        const p = 40 * Math.exp(-Math.abs(ecartCreneau) / 7);
        score += p;
        raisons.push([p, ecartCreneau === 0 ? tr('déjà travaillée ce jour-là')
          : ecartCreneau > 0 ? tr('dernier créneau il y a {n} j').replace('{n}', ecartCreneau)
            : tr('créneau prévu dans {n} j').replace('{n}', -ecartCreneau)]);
      }

      const deb = Ariane.jourValide(t.debut);
      const ech = Ariane.jourValide(t.echeance);
      if (j && (deb || ech) && (!deb || deb <= j) && (!ech || j <= ech)) {
        score += 25;
        // Pèse dans le score, mais s'efface à l'affichage devant une échéance
        // chiffrée, qui en dit plus.
        raisons.push([10, tr('en cours sur la frise')]);
      }
      if (j && ech) {
        const reste = Ariane.ecartJours(j, ech);
        if (reste >= 0) {
          const p = 30 * Math.exp(-reste / 10);
          score += p;
          raisons.push([p, reste === 0 ? tr('échéance ce jour-là')
            : tr('échéance dans {n} j').replace('{n}', reste)]);
        } else {
          score += 15;
          raisons.push([15, tr('échéance dépassée')]);
        }
      }
      if (st === 'en cours') raisons.push([12, tr('en cours')]);
      raisons.sort((a, b) => b[0] - a[0]);
      sortie.push({ t, score, raison: raisons.length ? raisons[0][1] : '' });
    }
    // À score égal, l'intitulé départage : l'ordre ne saute pas d'une
    // ouverture à l'autre.
    return sortie.sort((a, b) => (b.score - a.score)
      || String(a.t.intitule || a.t.ref).localeCompare(String(b.t.intitule || b.t.ref), 'fr'));
  }

  // Case « terminee » et statut vont ensemble. Quand Ariane écrit un statut
  // sans la case, on ajoute la case assortie : les deux arrivent en phase, et
  // la règle qui les accorde (accordTermine) n'a rien à arbitrer. Sans cela,
  // le menu de la frise écrivait « terminée » case décochée, et la règle,
  // faute de savoir lequel avait bougé, rendait raison à la case.
  static champsTacheEnPhase(champs) {
    const c = Object.assign({}, champs || {});
    if (Object.prototype.hasOwnProperty.call(c, 'statut')
      && !Object.prototype.hasOwnProperty.call(c, 'terminee')) {
      c.terminee = c.statut === 'terminée';
    }
    return c;
  }

  // Accorde la case et le statut quand ils se contredisent : celui des deux
  // qui a changé depuis l'état mémorisé (`avant`) entraîne l'autre. Rend les
  // champs à écrire, ou null s'ils sont déjà d'accord. Sans état mémorisé, on
  // ne peut pas savoir lequel a bougé : on rend raison au statut, que la
  // plupart des gestes modifient (menus, formulaire, synchronisations).
  static accordTermine(avant, coche, fini) {
    if (coche === fini) return null;
    const caseModifiee = avant ? avant.coche !== coche : false;
    return caseModifiee
      ? { statut: coche ? 'terminée' : 'à faire' }
      : { terminee: fini };
  }

  // ── Journal des modifications et analyse des tâches ────────────────────
  //  Fonctions pures du journal (spec 2026-09-29, lot 1) : ce qu'on retient
  //  d'une tâche, ce qui a changé entre deux instantanés, et l'analyse
  //  (urgence, importance, diagnostics) qu'en tirent le tableau de bord et
  //  les outils de Claude. Rien de tout cela n'est écrit dans les notes.

  // Les champs dont on garde l'historique, en concepts Ariane (le journal
  // survit ainsi à un renommage des clés de propriétés).
  static get CHAMPS_JOURNAL() {
    return ['intitule', 'statut', 'priorite', 'debut', 'echeance', 'heure',
      'avancement', 'temps-estime', 'jalon', 'parent', 'bloque-par', 'famille'];
  }

  // L'instantané d'une tâche (objet de tachesPourGantt) : valeurs simples,
  // listes triées, pour que deux instantanés se comparent à l'identique.
  static instantaneTache(t) {
    const x = t || {};
    const liste = (v) => [].concat(v || []).map(String).filter(Boolean).sort();
    return {
      intitule: String(x.intitule || ''),
      statut: String(x.statut || ''),
      priorite: String(x.priorite || ''),
      debut: String(x.debut || ''),
      echeance: String(x.echeance || ''),
      heure: String(x.heure || ''),
      avancement: Number(x.avancement) || 0,
      'temps-estime': Number(x.tempsEstime) || 0,
      jalon: x.jalon === true,
      parent: String(x.parent || ''),
      'bloque-par': liste(x.bloquePar),
      famille: String(x.famille || ''),
      creneaux: liste(x.creneaux),
    };
  }

  // Ce qui a changé entre deux instantanés : une entrée par champ, et une par
  // créneau ajouté ou retiré (la liste entière ne dirait pas lequel).
  static differencesTache(avant, apres) {
    const a = avant || {};
    const b = apres || {};
    const out = [];
    const egal = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    for (const champ of Ariane.CHAMPS_JOURNAL) {
      if (egal(a[champ], b[champ])) continue;
      out.push({ champ, avant: a[champ] === undefined ? '' : a[champ],
                 apres: b[champ] === undefined ? '' : b[champ] });
    }
    const ca = new Set(a.creneaux || []);
    const cb = new Set(b.creneaux || []);
    for (const c of cb) if (!ca.has(c)) out.push({ champ: 'creneau', avant: '', apres: c });
    for (const c of ca) if (!cb.has(c)) out.push({ champ: 'creneau', avant: c, apres: '' });
    return out;
  }

  // Combien de fois l'échéance a été repoussée plus tard, d'après le journal.
  static reportsEcheance(entrees) {
    let n = 0;
    for (const e of (entrees || [])) {
      if (e.champ !== 'echeance') continue;
      const av = Ariane.jourValide(e.avant);
      const ap = Ariane.jourValide(e.apres);
      if (av && ap && ap > av) n += 1;
    }
    return n;
  }

  // L'analyse d'une tâche. `ctx` :
  //   aujourdhui      'AAAA-MM-JJ'
  //   journal         entrées du journal de CETTE tâche
  //   bloquees        nombre de tâches non finies qu'elle bloque
  //   filles          nombre de tâches filles non finies
  //   tempsRecentMin  minutes passées (sa note et les notes liées) sur la période
  //   semainesAbandon seuil de l'abandon probable (4 par défaut)
  // Rend { urgence, importance, diagnostics, dernierCreneau, prochainCreneau,
  // reports } ; urgence et importance : { score 0-100, niveau, raison }.
  static analyseTache(t, ctx) {
    const c = ctx || {};
    const auj = Ariane.jourValide(c.aujourdhui) || new Date().toISOString().slice(0, 10);
    const fini = t.statut === 'terminée' || t.statut === 'abandonnée';
    const semaines = Number(c.semainesAbandon) > 0 ? Number(c.semainesAbandon) : 4;
    const creneaux = Ariane.creneauxDeTache([].concat(t.creneaux || []));
    const passes = creneaux.map((x) => x.debut.slice(0, 10)).filter((j) => j <= auj).sort();
    const avenir = creneaux.map((x) => x.debut).filter((d) => d.slice(0, 10) >= auj).sort();
    const dernierCreneau = passes.length ? passes[passes.length - 1] : '';
    const prochainCreneau = avenir.length ? avenir[0] : '';
    const ech = Ariane.jourValide(t.echeance);
    const reste = ech ? Ariane.ecartJours(auj, ech) : null;
    const journal = c.journal || [];
    const reports = Ariane.reportsEcheance(journal);
    const bloquees = Number(c.bloquees) || 0;
    const niveau = (s) => (s >= 60 ? 'haute' : s >= 30 ? 'moyenne' : 'basse');

    // Urgence : l'échéance d'abord, puis ce que la tâche retient.
    let urg = 0;
    let rUrg = '';
    if (!fini && reste !== null) {
      if (reste < 0) {
        urg = 100;
        rUrg = tr('échéance dépassée de {n} j').replace('{n}', String(-reste));
      } else {
        urg = Math.round(100 * Math.exp(-reste / 7));
        rUrg = reste === 0 ? tr('échéance aujourd’hui')
          : tr('échéance dans {n} j').replace('{n}', String(reste));
      }
    }
    if (!fini && bloquees) {
      urg = Math.min(100, urg + 12 * bloquees);
      if (!rUrg) rUrg = tr('bloque {n} tâche(s)').replace('{n}', String(bloquees));
    }

    // Importance : la priorité si Monsieur l'a donnée, sinon déduite.
    let imp;
    let rImp;
    const prio = { haute: 85, moyenne: 55, basse: 20 }[t.priorite];
    if (prio !== undefined) {
      imp = prio;
      rImp = tr('priorité ') + t.priorite;
    } else {
      imp = 30;
      const raisons = [];
      if (t.livrable) { imp += 25; raisons.push(tr('rattachée à un livrable')); }
      if (bloquees) {
        imp += 10 * Math.min(bloquees, 3);
        raisons.push(tr('débloque {n} tâche(s)').replace('{n}', String(bloquees)));
      }
      if (Number(c.filles) > 0) {
        imp += 8 * Math.min(Number(c.filles), 3);
        raisons.push(tr('mère de {n} tâche(s)').replace('{n}', String(c.filles)));
      }
      if (t.jalon) { imp += 15; raisons.push(tr('jalon')); }
      imp = Math.min(100, imp);
      rImp = raisons.length ? raisons.join(', ') : tr('rien ne la distingue');
    }

    // Diagnostics : des règles qu'on peut expliquer, chacune avec sa raison.
    const diagnostics = [];
    if (!fini) {
      if (reste !== null && reste < 0) {
        diagnostics.push({ code: 'retard',
          raison: tr('échéance dépassée depuis {n} j').replace('{n}', String(-reste)) });
      }
      if (reports >= 2) {
        diagnostics.push({ code: 'etire',
          raison: tr('échéance repoussée {n} fois').replace('{n}', String(reports)) });
      }
      if (reste !== null && reste >= 0 && reste <= 14 && !prochainCreneau && !t.jalon) {
        diagnostics.push({ code: 'sous-planifiee',
          raison: tr('échéance dans {n} j, aucun créneau prévu').replace('{n}', String(reste)) });
      }
      const seuil = Ariane.decalerJour(auj, -7 * semaines);
      const cree = Ariane.jourValide(t.cree) || '';
      const activiteJournal = journal.some((e) => String(e.le || '').slice(0, 10) >= seuil);
      const actif = (dernierCreneau && dernierCreneau >= seuil) || prochainCreneau
        || activiteJournal || Number(c.tempsRecentMin) > 0;
      if (!actif && (!cree || cree < seuil) && t.statut !== 'en attente') {
        diagnostics.push({ code: 'abandon',
          raison: dernierCreneau
            ? tr('aucune activité depuis le {d}').replace('{d}', dernierCreneau)
            : tr('aucune activité depuis {n} semaines').replace('{n}', String(semaines)) });
      }
    }
    return {
      urgence: { score: urg, niveau: niveau(urg), raison: rUrg },
      importance: { score: imp, niveau: niveau(imp), raison: rImp },
      diagnostics, dernierCreneau, prochainCreneau, reports,
    };
  }

  // La revue : les analyses (analyseTaches) rangées en ce qui demande
  // l'attention, du plus pressant au moins pressant. Chaque tâche y porte la
  // raison de sa place. Une tâche peut figurer dans plusieurs rubriques.
  static revueTaches(analyses, aujourdhui) {
    const auj = Ariane.jourValide(aujourdhui) || new Date().toISOString().slice(0, 10);
    const dans7 = Ariane.decalerJour(auj, 7);
    const actives = (analyses || []).filter((x) => x && x.tache
      && x.tache.statut !== 'terminée' && x.tache.statut !== 'abandonnée');
    const avec = (code) => actives.filter((x) => x.analyse.diagnostics.some((d) => d.code === code));
    const parUrgence = (l) => l.slice().sort((a, b) => b.analyse.urgence.score - a.analyse.urgence.score
      || b.analyse.importance.score - a.analyse.importance.score);
    const cetteSemaine = actives.filter((x) => {
      const ech = Ariane.jourValide(x.tache.echeance);
      const pro = String(x.analyse.prochainCreneau || '').slice(0, 10);
      return (ech && ech >= auj && ech <= dans7) || (pro && pro <= dans7);
    });
    const urgentImportant = actives.filter((x) => x.analyse.urgence.niveau === 'haute'
      && x.analyse.importance.niveau !== 'basse');
    const importantPasUrgent = actives.filter((x) => x.analyse.importance.niveau === 'haute'
      && x.analyse.urgence.niveau === 'basse');
    return {
      aujourdhui: auj,
      enRetard: parUrgence(avec('retard')),
      sousPlanifiees: parUrgence(avec('sous-planifiee')),
      sEtirent: parUrgence(avec('etire')),
      abandonsProbables: avec('abandon'),
      cetteSemaine: parUrgence(cetteSemaine),
      urgentImportant: parUrgence(urgentImportant),
      importantPasUrgent: parUrgence(importantPasUrgent),
    };
  }

  // Ce que Claude propose (outil proposer_modifications), vérifié avant
  // d'être montré à Monsieur. Chaque changement porte sur UNE tâche (ou en
  // crée une) ; s'il contient une seule valeur invalide, il est écarté en
  // entier avec la raison, plutôt que d'être appliqué à moitié. Les valeurs
  // identiques à l'existant sont passées sous silence : rien à valider.
  // Rend { valides: [{ id, ref, intitule, justification, operations }], erreurs }.
  static validerPropositions(changements, taches) {
    const parRef = new Map((taches || []).map((t) => [t.ref, t]));
    const STATUTS = ['à faire', 'en cours', 'en attente', 'terminée', 'abandonnée'];
    const PRIORITES = ['', 'basse', 'moyenne', 'haute'];
    const CHAMPS = ['intitule', 'statut', 'priorite', 'debut', 'echeance', 'heure',
      'avancement', 'temps-estime', 'jalon', 'parent', 'famille'];
    const valides = [];
    const erreurs = [];
    // Une valeur de champ : normalisée si elle est acceptable, sinon une erreur.
    const verifier = (champ, v) => {
      if (champ === 'intitule' || champ === 'famille') {
        const x = String(v == null ? '' : v).trim();
        return x ? { v: x } : { e: champ + ' vide' };
      }
      if (champ === 'statut') return STATUTS.includes(v) ? { v } : { e: 'statut inconnu : ' + v };
      if (champ === 'priorite') {
        const x = v == null ? '' : String(v);
        return PRIORITES.includes(x) ? { v: x } : { e: 'priorité inconnue : ' + v };
      }
      if (champ === 'debut' || champ === 'echeance') {
        const x = v == null ? '' : String(v).trim();
        if (!x) return { v: '' };
        return Ariane.jourValide(x) === x ? { v: x } : { e: champ + ' invalide : ' + v };
      }
      if (champ === 'heure') {
        const x = v == null ? '' : String(v).trim();
        return !x || /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? { v: x } : { e: 'heure invalide : ' + v };
      }
      if (champ === 'avancement') {
        const n = Number(v);
        return Number.isInteger(n) && n >= 0 && n <= 100 ? { v: n } : { e: 'avancement invalide : ' + v };
      }
      if (champ === 'temps-estime') {
        // En minutes (nombre), ou sous une forme lisible (« 1 h 30 ») ; vide
        // ou 0 pour le retirer.
        if (v == null || v === '' || v === 0) return { v: 0 };
        const n = Ariane.dureeEstimeeMin(v);
        return n > 0 && n <= 60 * 500 ? { v: n } : { e: 'temps estimé invalide : ' + v };
      }
      if (champ === 'jalon') return typeof v === 'boolean' ? { v } : { e: 'jalon : vrai ou faux' };
      if (champ === 'parent') {
        const x = Ariane.refDeLien(String(v == null ? '' : v));
        if (!x) return { v: '' };
        return parRef.has(x) ? { v: '[[' + x + ']]', ref: x } : { e: 'tâche mère introuvable : ' + v };
      }
      return { e: 'champ non modifiable : ' + champ };
    };
    const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
    (Array.isArray(changements) ? changements : []).forEach((brut, i) => {
      const x = brut || {};
      const id = 'p' + (i + 1);
      const fautes = [];
      const operations = [];
      const cree = x.creer && typeof x.creer === 'object' ? x.creer : null;
      const ref = cree ? '' : String(x.ref || '').trim();
      const t = cree ? null : parRef.get(ref);
      if (!cree && !t) {
        erreurs.push({ id, ref, erreur: ref ? 'tâche introuvable : ' + ref : 'ni référence ni création' });
        return;
      }
      if (cree) {
        const champs = {};
        for (const [k, v] of Object.entries(cree)) {
          if (!CHAMPS.includes(k)) { fautes.push('champ non modifiable : ' + k); continue; }
          const r = verifier(k, v);
          if (r.e) fautes.push(r.e); else champs[k] = r.v;
        }
        if (!champs.intitule) fautes.push('création sans intitulé');
        operations.push({ genre: 'creation', champs });
      }
      for (const [k, v] of Object.entries((x.champs && typeof x.champs === 'object') ? x.champs : {})) {
        if (!CHAMPS.includes(k)) { fautes.push('champ non modifiable : ' + k); continue; }
        const r = verifier(k, v);
        if (r.e) { fautes.push(r.e); continue; }
        if (r.ref && r.ref === ref) { fautes.push('une tâche ne peut être sa propre mère'); continue; }
        const avant = k === 'parent' ? (Ariane.refDeLien(t.parent || '') ? '[[' + Ariane.refDeLien(t.parent) + ']]' : '')
          : k === 'jalon' ? t.jalon === true
            : k === 'avancement' ? (Number(t.avancement) || 0)
              : k === 'temps-estime' ? (Number(t.tempsEstime) || 0)
                : String(t[k] == null ? '' : t[k]);
        if (JSON.stringify(avant) === JSON.stringify(r.v)) continue;
        operations.push({ genre: 'champ', champ: k, avant, apres: r.v });
      }
      const existants = new Set(Ariane.creneauxDeTache([].concat((t && t.creneaux) || [])).map((c) => c.brut));
      for (const c of [].concat(x.ajouter_creneaux || [])) {
        const d = String((c && c.debut) || '');
        const f = String((c && c.fin) || '');
        if (!instant.test(d) || !instant.test(f) || !Ariane.jourValide(d) || f <= d) {
          fautes.push('créneau invalide : ' + JSON.stringify(c));
          continue;
        }
        const b = Ariane.formatCreneau(d, f);
        if (!existants.has(b)) operations.push({ genre: 'creneau+', debut: d, fin: f, brut: b });
      }
      for (const c of [].concat(x.retirer_creneaux || [])) {
        const b = typeof c === 'string' ? c.trim()
          : (c && c.debut && c.fin ? Ariane.formatCreneau(String(c.debut), String(c.fin)) : '');
        if (!b || !existants.has(b)) { fautes.push('créneau à retirer introuvable : ' + JSON.stringify(c)); continue; }
        operations.push({ genre: 'creneau-', brut: b });
      }
      if (fautes.length) { erreurs.push({ id, ref, erreur: fautes.join(' ; ') }); return; }
      if (!operations.length) { erreurs.push({ id, ref, erreur: 'rien à changer' }); return; }
      valides.push({ id, ref, intitule: cree ? operations[0].champs.intitule : t.intitule,
        justification: String(x.justification || '').trim(), operations });
    });
    return { valides, erreurs };
  }

  // Une échéance dite en clair, relativement à aujourd'hui, avec son genre
  // (retard, proche : sept jours au plus, loin) pour la couleur.
  static echeanceRelative(echeance, aujourdhui) {
    const e = Ariane.jourValide(echeance);
    const auj = Ariane.jourValide(aujourdhui);
    if (!e || !auj) return null;
    const n = Ariane.ecartJours(auj, e);
    if (n < 0) return { texte: tr('dépassée de {n} j').replace('{n}', String(-n)), genre: 'retard', jours: n };
    if (n === 0) return { texte: tr('aujourd’hui'), genre: 'proche', jours: 0 };
    if (n === 1) return { texte: tr('demain'), genre: 'proche', jours: 1 };
    if (n <= 13) return { texte: tr('dans {n} j').replace('{n}', String(n)), genre: n <= 7 ? 'proche' : 'loin', jours: n };
    return { texte: tr('dans {n} sem.').replace('{n}', String(Math.round(n / 7))), genre: 'loin', jours: n };
  }

  // Une ligne du journal des tâches, dite en français.
  static phraseJournal(e) {
    const x = e || {};
    const v = (y) => (y === '' || y == null ? tr('(aucune)') : String(y));
    switch (x.champ) {
      case 'creation': return tr('tâche créée');
      case 'suppression': return tr('tâche supprimée');
      case 'creneau': return x.apres ? tr('créneau ajouté : ') + x.apres : tr('créneau retiré : ') + x.avant;
      case 'echeance': {
        const av = Ariane.jourValide(x.avant);
        const ap = Ariane.jourValide(x.apres);
        if (av && ap) {
          return (ap > av ? tr('échéance repoussée du {a} au {b}') : tr('échéance avancée du {a} au {b}'))
            .replace('{a}', av).replace('{b}', ap);
        }
        return ap ? tr('échéance fixée au ') + ap : tr('échéance retirée');
      }
      case 'debut': return x.apres ? tr('début : ') + x.apres : tr('début retiré');
      case 'statut': return tr('statut : ') + v(x.avant) + ' → ' + v(x.apres);
      case 'avancement': return tr('avancement : ') + (Number(x.avant) || 0) + ' % → ' + (Number(x.apres) || 0) + ' %';
      case 'temps-estime': return Number(x.apres) > 0
        ? tr('temps estimé : ') + (Number(x.avant) > 0 ? dureeLisible(x.avant) + ' → ' : '') + dureeLisible(x.apres)
        : tr('temps estimé retiré');
      case 'intitule': return tr('renommée : « ') + x.apres + ' »';
      case 'priorite': return tr('priorité : ') + v(x.avant) + ' → ' + v(x.apres);
      case 'jalon': return x.apres === true ? tr('devient un jalon') : tr('n’est plus un jalon');
      case 'parent': return x.apres ? tr('rattachée à ') + Ariane.refDeLien(String(x.apres)) : tr('détachée de sa mère');
      case 'bloque-par': return tr('blocages modifiés');
      case 'famille': return tr('famille : ') + v(x.avant) + ' → ' + v(x.apres);
      default: return String(x.champ) + ' : ' + v(x.avant) + ' → ' + v(x.apres);
    }
  }

  static get ORIGINES_JOURNAL() {
    return { externe: tr('vous'), ariane: 'Ariane', claude: 'Claude', ia: tr('IA (répartition)') };
  }

  // Tout ce qu'affiche la note « Gestion de l'organisation ». `entrees` :
  // { tache, analyse, tempsSemaineMin, termineLe } par tâche (analyseTaches,
  // complété) ; `ctx` : { aujourdhui, journal, evenements } (événements
  // Apple de la semaine). Rend des données, jamais du DOM : le bloc les met
  // en forme, la suite de tests les éprouve.
  static tableauOrganisation(entrees, ctx) {
    const c = ctx || {};
    const auj = Ariane.jourValide(c.aujourdhui) || new Date().toISOString().slice(0, 10);
    const { lundi, jours } = Ariane.grilleSemaine(auj);
    const liste = (entrees || []).filter((x) => x && x.tache);
    const finie = (x) => x.tache.statut === 'terminée' || x.tache.statut === 'abandonnée';
    const actives = liste.filter((x) => !finie(x));
    const parUrgence = (a, b) => b.analyse.urgence.score - a.analyse.urgence.score
      || b.analyse.importance.score - a.analyse.importance.score;

    // Les créneaux de la semaine, toutes tâches confondues (une tâche finie
    // a pu être travaillée lundi : ses heures comptent).
    const creneaux = [];
    for (const x of liste) {
      for (const cr of Ariane.creneauxDeTache([].concat(x.tache.creneaux || []))) {
        const j = cr.debut.slice(0, 10);
        if (j < lundi || j > jours[6]) continue;
        creneaux.push({ entree: x, jour: j, debut: cr.debut, fin: cr.fin,
          minutes: Ariane.dureeCreneauMin(cr.debut, cr.fin) });
      }
    }
    const evenements = (c.evenements || []).filter((e) => e && e.debut);
    const horaires = evenements.filter((e) => !e.allDay);

    // Temps libre : dans la plage de travail (9 h - 18 h par défaut) de chaque
    // jour ouvré qui reste, une fois retirés les créneaux de tâches et les
    // rendez-vous. Aujourd'hui ne compte qu'à partir de maintenant, arrondi au
    // quart d'heure suivant. Les événements « journée entière » ne bloquent
    // rien (un colloque d'un jour n'occupe pas forcément toute la plage).
    const mn = (hm) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hm || '')); return m ? +m[1] * 60 + +m[2] : null; };
    const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const hDeb = mn(c.heureDebut) != null ? mn(c.heureDebut) : 9 * 60;
    const hFin = mn(c.heureFin) != null ? mn(c.heureFin) : 18 * 60;
    const maintenant = mn(c.maintenant);
    const ouvre = (i) => c.weekend === true || i < 5;
    const libreDu = (j, i) => {
      if (j < auj || !ouvre(i) || hFin <= hDeb) return null;
      let debut = hDeb;
      if (j === auj && maintenant != null) debut = Math.max(hDeb, Math.ceil(maintenant / 15) * 15);
      if (debut >= hFin) return { plages: [], minutes: 0, capacite: 0 };
      const occ = creneaux.filter((x) => x.jour === j).map((x) => ({ debut: x.debut, fin: x.fin }))
        .concat(horaires.filter((e) => e.debut.slice(0, 10) === j).map((e) => ({ debut: e.debut, fin: e.fin || e.debut })));
      // La pause déjeuner, si elle est réglée, n'est pas du temps libre.
      if (mn(c.pauseDebut) != null && mn(c.pauseFin) != null && mn(c.pauseFin) > mn(c.pauseDebut)) {
        occ.push({ debut: j + 'T' + hm(mn(c.pauseDebut)), fin: j + 'T' + hm(mn(c.pauseFin)) });
      }
      const plages = Ariane.plagesLibres(j, occ, hm(debut), hm(hFin), 30);
      return { plages, minutes: plages.reduce((s, p) => s + p.minutes, 0), capacite: hFin - debut };
    };

    const semaine = jours.map((j, i) => {
      const cr = creneaux.filter((x) => x.jour === j);
      const ev = horaires.filter((e) => e.debut.slice(0, 10) === j);
      const libre = libreDu(j, i);
      return {
        libre,
        jour: j,
        aujourdhui: j === auj,
        minutesPlanifiees: cr.reduce((s, x) => s + x.minutes, 0),
        nbCreneaux: cr.length,
        nbEvenements: ev.length,
        minutesEvenements: ev.reduce((s, e) => s + Ariane.dureeCreneauMin(e.debut, e.fin || e.debut), 0),
      };
    });

    const dans7 = Ariane.decalerJour(auj, 7);
    const ilYa7 = Ariane.decalerJour(auj, -6);
    const chiffres = {
      actives: actives.length,
      enRetard: actives.filter((x) => x.analyse.diagnostics.some((d) => d.code === 'retard')).length,
      echeances7: actives.filter((x) => {
        const e = Ariane.jourValide(x.tache.echeance);
        return e && e >= auj && e <= dans7;
      }).length,
      minutesPlanifieesSemaine: semaine.reduce((s, j) => s + j.minutesPlanifiees, 0),
      minutesPasseesSemaine: Math.round(liste.reduce((s, x) => s + (Number(x.tempsSemaineMin) || 0), 0)),
      termineesSemaine: liste.filter((x) => x.tache.statut === 'terminée'
        && Ariane.jourValide(x.termineLe) && x.termineLe >= ilYa7).length,
    };

    const aujourdhui = creneaux.filter((x) => x.jour === auj)
      .map((x) => ({ genre: 'creneau', debut: x.debut, fin: x.fin, minutes: x.minutes,
        tache: x.entree.tache, analyse: x.entree.analyse }))
      .concat(horaires.filter((e) => e.debut.slice(0, 10) === auj).map((e) => ({
        genre: 'evenement', debut: e.debut, fin: e.fin || e.debut, titre: e.titre || '',
        calendrier: e.calendrier || '', couleur: e.couleur || '',
        minutes: Ariane.dureeCreneauMin(e.debut, e.fin || e.debut) })))
      .sort((a, b) => (a.debut < b.debut ? -1 : a.debut > b.debut ? 1 : 0));
    const journeeEntiere = evenements.filter((e) => e.allDay
      && e.debut.slice(0, 10) <= auj && String(e.fin || e.debut).slice(0, 10) >= auj)
      .map((e) => ({ titre: e.titre || '', calendrier: e.calendrier || '', couleur: e.couleur || '' }));

    // Tâches suggérées : ce qui mérite l'attention maintenant, classé, chacune
    // avec un conseil. Celles déjà au programme d'aujourd'hui n'y figurent
    // pas (elles sont dans « Aujourd'hui »), ni les jalons, ni ce qui est « en
    // attente » (un choix de Monsieur). Le conseil est rendu en données
    // ({ genre, date }) : le bloc le formule.
    const auProgramme = new Set(aujourdhui.filter((x) => x.genre === 'creneau').map((x) => x.tache.ref));
    const a_ = (x, code) => x.analyse.diagnostics.some((d) => d.code === code);
    const conseil = (x) => {
      if (a_(x, 'retard')) return { genre: 'retard', date: x.tache.echeance };
      if (a_(x, 'sous-planifiee')) return { genre: 'planifier-avant', date: x.tache.echeance };
      if (a_(x, 'etire')) return { genre: 'decouper', date: '' };
      if (a_(x, 'abandon')) return { genre: 'relancer', date: '' };
      if (x.analyse.prochainCreneau) return { genre: 'prevue', date: x.analyse.prochainCreneau };
      return { genre: 'a-planifier', date: '' };
    };
    const poids = (x) => x.analyse.urgence.score * 0.6 + x.analyse.importance.score * 0.4
      + (a_(x, 'retard') ? 30 : 0) + (a_(x, 'sous-planifiee') ? 20 : 0)
      - (x.analyse.prochainCreneau ? 10 : 0);   // déjà planifiée : moins pressante
    const suggestions = actives
      .filter((x) => !auProgramme.has(x.tache.ref) && !x.tache.jalon && x.tache.statut !== 'en attente'
        && (x.analyse.urgence.score >= 30 || x.analyse.importance.score >= 50
          || a_(x, 'retard') || a_(x, 'sous-planifiee') || a_(x, 'etire')))
      .map((x) => Object.assign({}, x, { conseil: conseil(x), poids: poids(x) }))
      .sort((a, b) => b.poids - a.poids || parUrgence(a, b))
      .slice(0, 8);
    const suggerees = new Set(suggestions.map((x) => x.tache.ref));

    // Matrice : urgent et important à partir de la moitié de l'échelle.
    const matrice = { urgentImportant: [], importantPasUrgent: [], urgentPasImportant: [], niUnNiAutre: [] };
    for (const x of actives) {
      const u = x.analyse.urgence.score >= 50;
      const i = x.analyse.importance.score >= 50;
      matrice[u && i ? 'urgentImportant' : i ? 'importantPasUrgent' : u ? 'urgentPasImportant' : 'niUnNiAutre'].push(x);
    }
    for (const k of Object.keys(matrice)) matrice[k].sort(parUrgence);

    const gravite = { retard: 0, 'sous-planifiee': 1, etire: 2, abandon: 3 };
    const rang = (x) => Math.min(...x.analyse.diagnostics.map((d) => (d.code in gravite ? gravite[d.code] : 9)));
    // À surveiller : les signaux qui restent une fois les suggestions faites.
    const surveiller = actives.filter((x) => x.analyse.diagnostics.length && !suggerees.has(x.tache.ref))
      .sort((a, b) => rang(a) - rang(b) || parUrgence(a, b));

    const dans30 = Ariane.decalerJour(auj, 30);
    const echeances = actives.filter((x) => {
      const e = Ariane.jourValide(x.tache.echeance);
      return e && e >= auj && e <= dans30;
    }).sort((a, b) => (a.tache.echeance < b.tache.echeance ? -1 : a.tache.echeance > b.tache.echeance ? 1 : parUrgence(a, b)));

    const parFamille = new Map();
    for (const x of liste) {
      const f = x.tache.famille || '';
      if (!parFamille.has(f)) {
        parFamille.set(f, { famille: f, actives: 0, terminees: 0, abandonnees: 0, total: 0, minutesSemaine: 0 });
      }
      const g = parFamille.get(f);
      g.total += 1;
      if (x.tache.statut === 'terminée') g.terminees += 1;
      else if (x.tache.statut === 'abandonnée') g.abandonnees += 1;
      else g.actives += 1;
    }
    for (const x of creneaux) parFamille.get(x.entree.tache.famille || '').minutesSemaine += x.minutes;
    const familles = Array.from(parFamille.values()).map((g) => Object.assign(g, {
      taux: g.total - g.abandonnees > 0 ? Math.round(100 * g.terminees / (g.total - g.abandonnees)) : 0,
    })).sort((a, b) => b.actives - a.actives || b.total - a.total);

    const intitules = new Map(liste.map((x) => [x.tache.ref, x.tache.intitule]));
    const activite = (c.journal || []).slice()
      .sort((a, b) => (a.le < b.le ? 1 : a.le > b.le ? -1 : 0))
      .slice(0, 12)
      .map((e) => ({ le: e.le, ref: e.ref, intitule: intitules.get(e.ref) || '',
        phrase: Ariane.phraseJournal(e), origine: Ariane.ORIGINES_JOURNAL[e.origine] || e.origine || '' }));

    // La grille de la semaine, pour le pseudo-calendrier du tableau de bord :
    // ce qui occupe chaque jour ouvré, avec ses heures. Les créneaux portent
    // leur tâche (couleur de famille), les rendez-vous leur calendrier.
    const grille = {
      heureDebut: hm(hDeb), heureFin: hm(hFin),
      pauseDebut: mn(c.pauseDebut) != null && mn(c.pauseFin) != null ? hm(mn(c.pauseDebut)) : '',
      pauseFin: mn(c.pauseDebut) != null && mn(c.pauseFin) != null ? hm(mn(c.pauseFin)) : '',
      jours: jours.map((j, i) => ({ jour: j, index: i, aujourdhui: j === auj, passe: j < auj, ouvre: ouvre(i),
        occupations: creneaux.filter((x) => x.jour === j).map((x) => ({ genre: 'creneau', debut: x.debut, fin: x.fin,
          ref: x.entree.tache.ref, titre: x.entree.tache.intitule || x.entree.tache.ref, famille: x.entree.tache.famille || '' }))
          .concat(horaires.filter((e) => e.debut.slice(0, 10) === j).map((e) => ({ genre: 'evenement', debut: e.debut,
            fin: e.fin || e.debut, titre: e.titre || '', couleur: e.couleur || '', calendrier: e.calendrier || '' }))) }))
        .filter((j) => j.ouvre),
    };
    const joursLibres = semaine.filter((j) => j.libre);
    const tempsLibre = {
      heureDebut: hm(hDeb),
      heureFin: hm(hFin),
      minutes: joursLibres.reduce((s, j) => s + j.libre.minutes, 0),
      capacite: joursLibres.reduce((s, j) => s + j.libre.capacite, 0),
      nbPlages: joursLibres.reduce((s, j) => s + j.libre.plages.length, 0),
      jours: joursLibres.map((j) => ({ jour: j.jour, aujourdhui: j.aujourdhui, plages: j.libre.plages, minutes: j.libre.minutes })),
    };
    return { aujourdhuiISO: auj, lundi, chiffres, semaine, aujourdhui, journeeEntiere, suggestions, tempsLibre, grille,
      matrice, surveiller, echeances, familles, activite };
  }

  // ── Répartition de la semaine par l'IA ─────────────────────────────────
  //  L'IA estime chaque tâche (taille, temps restant, part de la semaine, bloc
  //  idéal) ; Ariane place les créneaux par des règles fixes, dans les seules
  //  plages libres. Ainsi aucun créneau ne peut tomber sur un rendez-vous ni
  //  déborder de la journée, quoi que réponde le modèle.

  // Les tâches à considérer, les plus pressantes d'abord, avec ce qui aide à
  // juger leur taille : durée de vie (début → échéance), temps restant avant
  // l'échéance, heures déjà planifiées, avancement, signaux.
  static candidatsRepartition(entrees, aujourdhui, max) {
    const auj = Ariane.jourValide(aujourdhui) || new Date().toISOString().slice(0, 10);
    const out = [];
    for (const x of (entrees || [])) {
      if (!x || !x.tache) continue;
      const t = x.tache;
      if (t.statut === 'terminée' || t.statut === 'abandonnée' || t.statut === 'en attente' || t.jalon) continue;
      const a = x.analyse;
      const crs = Ariane.creneauxDeTache([].concat(t.creneaux || []));
      const somme = (l) => l.reduce((s, c) => s + Ariane.dureeCreneauMin(c.debut, c.fin), 0);
      const deb = Ariane.jourValide(t.debut);
      const ech = Ariane.jourValide(t.echeance);
      const codes = a.diagnostics.map((d) => d.code);
      out.push({
        ref: t.ref, intitule: t.intitule || t.ref, famille: t.famille || '', statut: t.statut || 'à faire',
        avancement: Number(t.avancement) || 0, debut: deb, echeance: ech,
        tempsEstime: Number(t.tempsEstime) || 0,
        dureeVieJours: deb && ech ? Ariane.ecartJours(deb, ech) : null,
        joursRestants: ech ? Ariane.ecartJours(auj, ech) : null,
        minutesPasseesPlanifiees: somme(crs.filter((c) => c.debut.slice(0, 10) < auj)),
        minutesAVenirPlanifiees: somme(crs.filter((c) => c.debut.slice(0, 10) >= auj)),
        diagnostics: codes,
        rang: a.urgence.score * 0.6 + a.importance.score * 0.4
          + (codes.includes('retard') ? 30 : 0) + (codes.includes('sous-planifiee') ? 20 : 0),
      });
    }
    return out.sort((p, q) => q.rang - p.rang).slice(0, Number(max) > 0 ? Number(max) : 30);
  }

  // La consigne donnée à l'IA : le contexte de la semaine, les tâches, et la
  // façon de juger. Elle ne place rien : elle estime, en JSON.
  static promptRepartition(candidats, tempsLibre, aujourdhui, familles) {
    const h = (m) => (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '') : m + ' min');
    const noms = new Map((familles || []).map((f) => [f.id, f]));
    const lignes = (candidats || []).map((c) => {
      const f = noms.get(c.famille);
      const bouts = [c.ref, c.intitule,
        'famille : ' + (f ? f.nom + (f.description ? ' (' + String(f.description).slice(0, 120) + ')' : '') : (c.famille || '?')),
        'statut : ' + c.statut + ', avancement ' + c.avancement + ' %'];
      if (c.tempsEstime) bouts.push('temps estimé par ' + appellationIA() + ' : ' + h(c.tempsEstime) + ' au total');
      if (c.echeance) {
        bouts.push('échéance ' + c.echeance + ' (' + (c.joursRestants < 0 ? 'dépassée de ' + (-c.joursRestants) + ' j' : 'dans ' + c.joursRestants + ' j') + ')');
      } else bouts.push('sans échéance');
      if (c.dureeVieJours != null) bouts.push('durée de vie ' + c.dureeVieJours + ' j (début ' + c.debut + ')');
      bouts.push('déjà planifié : ' + h(c.minutesPasseesPlanifiees) + ' passées, ' + h(c.minutesAVenirPlanifiees) + ' à venir');
      if (c.diagnostics.length) bouts.push('signaux : ' + c.diagnostics.join(', '));
      return '- ' + bouts.join(' | ');
    });
    return [
      'Tu aides un doctorant en sciences de gestion à répartir ses tâches sur ses plages libres de la semaine.',
      'Nous sommes le ' + aujourdhui + '. Temps libre restant cette semaine (' + tempsLibre.heureDebut + ' - ' + tempsLibre.heureFin
        + ', jours ouvrés) : ' + h(tempsLibre.minutes) + ', en ' + tempsLibre.nbPlages + ' plage(s).',
      '',
      'Pour CHAQUE tâche ci-dessous, estime :',
      '- taille : « petite » (15 à 45 min : envoyer, répondre, réserver, faire un retour court), « moyenne » (1 à 4 h : lire un article, préparer une réunion, rédiger une note) ou « grosse » (plus de 4 h : lire un ouvrage, rédiger un chapitre, théoriser, construire un cadre).',
      '- effort_restant_min : le temps total qu\'il reste à y passer, en minutes, compte tenu de l\'avancement et des heures déjà planifiées.',
      '- cette_semaine_min : la part à faire CETTE semaine. Échéance cette semaine ou dépassée : tout le reste. Échéance lointaine : une part proportionnelle (effort restant divisé par les semaines restantes), au moins un bloc si la tâche est importante ou qu\'elle s\'étire. 0 si rien ne presse et que la tâche peut attendre.',
      '- bloc_min : la durée idéale d\'un bloc de travail (petite : 15 à 45 ; moyenne : 60 à 120 ; grosse : 120 à 180, travail de concentration).',
      '- moment : « matin » pour un travail de concentration, « apres-midi » pour du travail léger ou relationnel, sinon « indifferent ».',
      '- raison : une phrase courte, en français, qui justifie ta taille et ta part de la semaine (elle sera montrée au doctorant).',
      '',
      'Indices à croiser : le verbe et l\'objet du titre ; la famille ; une longue durée de vie (plusieurs mois entre début et échéance) signale un travail de fond, à faire par blocs réguliers ; une échéance proche avec un titre bref signale une petite tâche urgente ; les heures déjà planifiées et l\'avancement réduisent ce qui reste ; le signal « etire » (échéance repoussée plusieurs fois) appelle au moins un bloc cette semaine.',
      'Ne propose pas de dates ni d\'heures : le placement est fait ensuite.',
      '',
      'Tâches :',
      lignes.join('\n'),
      '',
      'Réponds UNIQUEMENT par un tableau JSON, un objet par tâche, dans cet ordre de champs :',
      '[{"ref":"T000","taille":"moyenne","effort_restant_min":120,"cette_semaine_min":90,"bloc_min":90,"moment":"matin","raison":"..."}]',
    ].join('\n');
  }

  // La réponse de l'IA, vérifiée et bornée. Une tâche inconnue est ignorée ;
  // une valeur absurde est ramenée dans des bornes raisonnables.
  static lireEstimations(reponse, candidats) {
    const refs = new Set((candidats || []).map((c) => c.ref));
    const liste = Array.isArray(reponse) ? reponse
      : (reponse && Array.isArray(reponse.taches) ? reponse.taches : []);
    const borne = (v, min, max, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };
    const quart = (n) => Math.round(n / 15) * 15;
    const out = [];
    const vus = new Set();
    for (const e of liste) {
      const ref = String((e && e.ref) || '').trim();
      if (!refs.has(ref) || vus.has(ref)) continue;
      vus.add(ref);
      const taille = ['petite', 'moyenne', 'grosse'].includes(e.taille) ? e.taille : 'moyenne';
      const effort = borne(e.effort_restant_min, 15, 6000, taille === 'petite' ? 30 : taille === 'grosse' ? 600 : 120);
      const semaine = quart(borne(e.cette_semaine_min, 0, effort, Math.min(effort, 60)));
      const bloc = Math.max(15, quart(borne(e.bloc_min, 15, 240, taille === 'petite' ? 30 : taille === 'grosse' ? 150 : 90)));
      const moment = ['matin', 'apres-midi'].includes(e.moment) ? e.moment : 'indifferent';
      out.push({ ref, taille, effort, semaine, bloc, moment, raison: String(e.raison || '').trim().slice(0, 240) });
    }
    return out;
  }

  // Le placement, par règles fixes. `ctx` :
  //   jours        tempsLibre.jours ({ jour, plages: [{ debut, fin }] })
  //   dejaParJour  { jour: minutes de créneaux déjà planifiés }
  //   candidats    ceux de candidatsRepartition (ordre de passage, échéances)
  //   heureDebut   début de la plage de travail
  //   maxJourMin   plafond de tâches par jour, déjà planifié compris (360)
  //   reserve      part du temps libre laissée vide (0,2)
  // Règles : les plus pressantes d'abord ; jamais après l'échéance (sauf
  // retard : au plus tôt) ; gros travaux dans les longues plages, le matin
  // s'ils le demandent, un seul bloc par jour ; petites tâches dans la plage
  // qui leur va le mieux, à la suite l'une de l'autre ; un quart d'heure
  // d'air après un rendez-vous ou un autre bloc.
  static placerRepartition(estimations, ctx) {
    const c = ctx || {};
    const mn = (hm) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hm || '')); return m ? +m[1] * 60 + +m[2] : 0; };
    const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const debutJournee = mn(c.heureDebut || '09:00');
    const maxJour = Number(c.maxJourMin) > 0 ? Number(c.maxJourMin) : 360;
    const reserve = Number.isFinite(Number(c.reserve)) ? Math.max(0, Math.min(0.9, Number(c.reserve))) : 0.2;
    const plages = [];
    for (const j of (c.jours || [])) {
      for (const p of (j.plages || [])) {
        let d = mn(p.debut);
        const f = mn(p.fin);
        if (d > debutJournee) d += 15;   // de l'air après ce qui précède
        if (f - d >= 30) plages.push({ jour: j.jour, debut: d, fin: f });
      }
    }
    const libreTotal = plages.reduce((s, p) => s + p.fin - p.debut, 0);
    let budget = Math.floor(libreTotal * (1 - reserve) / 15) * 15;
    const charge = Object.assign({}, c.dejaParJour || {});
    const infos = new Map((c.candidats || []).map((x, i) => [x.ref, Object.assign({ ordre: i }, x)]));
    const ordre = (estimations || []).slice().sort((a, b) =>
      ((infos.get(a.ref) || {}).ordre ?? 999) - ((infos.get(b.ref) || {}).ordre ?? 999));
    const placements = [];
    const nonPlaces = [];
    for (const e of ordre) {
      const info = infos.get(e.ref) || {};
      let besoin = e.semaine;
      if (besoin <= 0) continue;
      const pressee = info.joursRestants != null && info.joursRestants <= 7;
      const limite = info.echeance && info.joursRestants >= 0 ? info.echeance : null;
      const joursPris = new Set();
      while (besoin > 0 && budget >= 15) {
        const possibles = plages.filter((p) => p.fin - p.debut >= Math.min(30, besoin)
          && (!limite || p.jour <= limite)
          && (e.taille === 'petite' || !joursPris.has(p.jour))
          && (charge[p.jour] || 0) + Math.min(30, besoin) <= maxJour);
        if (!possibles.length) break;
        // Un reste court ne se laisse pas traîner au lendemain : jusqu'à une
        // fois et demie le bloc, on le fait d'une traite.
        const voulu = besoin <= e.bloc * 1.5 ? besoin : e.bloc;
        const cle = (p) => {
          const lg = p.fin - p.debut;
          const ajustement = e.taille === 'petite' ? Math.abs(lg - voulu) : (lg >= voulu ? 0 : voulu - lg);
          // « Matin » : un bloc qui commence avant 11 h (commencé à 11 h 45,
          // un bloc de trois heures se passe surtout l'après-midi).
          const moment = e.moment === 'matin' ? (p.debut < 660 ? 0 : 1) : e.moment === 'apres-midi' ? (p.debut >= 720 ? 0 : 1) : 0;
          return [pressee ? p.jour : '', e.taille === 'petite' ? ajustement : moment, e.taille === 'petite' ? moment : ajustement, p.jour, p.debut];
        };
        possibles.sort((a, b) => {
          const ka = cle(a);
          const kb = cle(b);
          for (let i = 0; i < ka.length; i += 1) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
          return 0;
        });
        const p = possibles[0];
        const duree = Math.floor(Math.min(voulu, p.fin - p.debut, maxJour - (charge[p.jour] || 0), budget) / 15) * 15;
        if (duree < 15) break;
        placements.push({ ref: e.ref, jour: p.jour, debut: p.jour + 'T' + hm(p.debut),
          fin: p.jour + 'T' + hm(p.debut + duree), minutes: duree });
        p.debut += duree + (e.taille === 'petite' ? 0 : 15);
        if (p.fin - p.debut < 30) plages.splice(plages.indexOf(p), 1);
        besoin -= duree;
        budget -= duree;
        charge[p.jour] = (charge[p.jour] || 0) + duree;
        joursPris.add(p.jour);
      }
      if (besoin > 0) nonPlaces.push({ ref: e.ref, manqueMin: besoin });
    }
    return { placements, nonPlaces, libreMin: libreTotal,
      placeMin: placements.reduce((s, x) => s + x.minutes, 0) };
  }

  // Les placements, dits comme des propositions (le format de
  // proposer_modifications) : une par tâche, ses créneaux, sa justification.
  static propositionsRepartition(placement, estimations, candidats) {
    const est = new Map((estimations || []).map((e) => [e.ref, e]));
    const titres = new Map((candidats || []).map((c) => [c.ref, c.intitule]));
    const parRef = new Map();
    for (const p of (placement.placements || [])) {
      if (!parRef.has(p.ref)) parRef.set(p.ref, []);
      parRef.get(p.ref).push({ debut: p.debut, fin: p.fin });
    }
    const out = [];
    for (const [ref, creneaux] of parRef) {
      const e = est.get(ref) || {};
      const taille = { petite: 'petite tâche', moyenne: 'tâche moyenne', grosse: 'gros travail' }[e.taille] || '';
      out.push({ ref, intitule: titres.get(ref) || ref, ajouter_creneaux: creneaux,
        justification: [taille, e.raison].filter(Boolean).join(' : ') });
    }
    return out;
  }

  // Les propositions de répartition en attente, débarrassées de celles qui
  // n'ont plus lieu d'être : heure passée (ou déjà commencée), place prise
  // entre-temps par un créneau ou un rendez-vous, tâche finie ou disparue.
  // Rend { gardees, retirees }.
  static nettoyerPropositions(propositions, grille, maintenant, refsActives) {
    const actives = refsActives instanceof Set ? refsActives : new Set(refsActives || []);
    const occ = [];
    for (const j of ((grille && grille.jours) || [])) for (const o of j.occupations) occ.push(o);
    const chevauche = (a, b) => a.debut < b.fin && b.debut < a.fin;
    const gardees = [];
    const retirees = [];
    for (const p of (propositions || [])) {
      const perimee = !p || !p.debut || !p.fin || p.debut <= String(maintenant || '')
        || !actives.has(p.ref) || occ.some((o) => chevauche(p, o));
      (perimee ? retirees : gardees).push(p);
    }
    return { gardees, retirees };
  }

  //#endregion Ariane · static · tâches
};
