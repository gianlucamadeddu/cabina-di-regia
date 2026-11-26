/* =========================================================
   CABINA DI REGIA · collegamento a Firebase
   - accesso con email e password
   - i dati (un unico documento per utente) si sincronizzano
     tra iPhone e Mac, e restano disponibili anche offline
   ========================================================= */
const V = '10.12.2';
const cfg = window.FIREBASE_CONFIG;
const $ = id => document.getElementById(id);
const setSync = (state, text) => { window.CLOUD = { ...(window.CLOUD || {}), state, text }; const d = $('sync'); if (d) { d.dataset.s = state; d.title = text; } };

if (!cfg || !cfg.apiKey || String(cfg.apiKey).startsWith('INSERISCI')) {
  /* nessuna configurazione: l'app funziona solo su questo dispositivo */
  window.CLOUD = { mode: 'local' };
  setSync('local', 'Solo su questo dispositivo (Firebase non configurato)');
  $('login').hidden = true;
} else {
  window.CLOUD = { mode: 'cloud' };
  setSync('wait', 'Collegamento in corso…');
  try {
    const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
    const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
    const F = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
    const app = initializeApp(cfg);
    const auth = A.getAuth(app);
    let db;
    try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
    catch (e) { db = F.getFirestore(app); }

    let ref = null, unsub = null, timer = null, writing = false;
    const push = async () => {
      if (!ref) return;
      writing = true; setSync('wait', 'Salvataggio…');
      try {
        await F.setDoc(ref, { data: JSON.stringify(S), ts: S._ts || Date.now(), updated: F.serverTimestamp(), device: navigator.userAgent.slice(0, 90) });
        setSync('ok', 'Sincronizzato');
      } catch (e) { setSync('err', 'Non salvato nel cloud: ' + (e.code || e.message)); }
      writing = false;
    };
    window.cloudSave = () => { if (!ref) return; setSync('wait', 'Modifiche da salvare…'); clearTimeout(timer); timer = setTimeout(push, 1200); };
    window.cloudLogout = async () => { if (confirm('Uscire dall\'account su questo dispositivo?')) { if (unsub) unsub(); ref = null; await A.signOut(auth); } };
    window.cloudPushNow = push;

    A.onAuthStateChanged(auth, user => {
      if (!user) { window.CLOUD.email = null; $('login').hidden = false; $('lgWait').hidden = true; $('lgForm').hidden = false; setSync('off', 'Non hai effettuato l\'accesso'); return; }
      window.CLOUD.email = user.email; $('login').hidden = true;
      ref = F.doc(db, 'users', user.uid);
      if (unsub) unsub();
      unsub = F.onSnapshot(ref, snap => {
        if (!snap.exists()) { push(); return; }                 /* primo accesso: carica i dati di questo dispositivo */
        if (snap.metadata.hasPendingWrites || writing) return;   /* è una nostra modifica */
        const d = snap.data(), remote = d.ts || 0, local = S._ts || 0;
        if (remote > local) {                                   /* arriva una versione più recente dall'altro dispositivo */
          try { S = norm(JSON.parse(d.data)); localStorage.setItem(KEY, JSON.stringify(S)); render(); } catch (e) { console.error(e); }
        } else if (local > remote) { push(); }
        setSync(snap.metadata.fromCache ? 'wait' : 'ok', snap.metadata.fromCache ? 'Offline: si sincronizza appena torna la rete' : 'Sincronizzato');
      }, e => setSync('err', 'Errore di sincronizzazione: ' + (e.code || e.message)));
      render();
    });

    /* modulo di accesso */
    const msg = t => { $('lgErr').textContent = t; };
    const IT = { 'auth/invalid-credential': 'Email o password non corrette.', 'auth/wrong-password': 'Password non corretta.', 'auth/user-not-found': 'Nessun account con questa email.', 'auth/invalid-email': 'L\'email non è valida.', 'auth/too-many-requests': 'Troppi tentativi: riprova tra qualche minuto.', 'auth/network-request-failed': 'Nessuna connessione a internet.' };
    $('lgForm').addEventListener('submit', async e => {
      e.preventDefault(); msg('');
      try { await A.signInWithEmailAndPassword(auth, $('lgEmail').value.trim(), $('lgPass').value); }
      catch (err) { msg(IT[err.code] || ('Accesso non riuscito: ' + err.code)); }
    });
    $('lgReset').addEventListener('click', async e => {
      e.preventDefault(); const em = $('lgEmail').value.trim();
      if (!em) { msg('Scrivi prima la tua email.'); return; }
      try { await A.sendPasswordResetEmail(auth, em); msg('Ti ho inviato un\'email per scegliere una nuova password.'); }
      catch (err) { msg(IT[err.code] || err.code); }
    });
  } catch (e) {
    /* Firebase non raggiungibile (per esempio offline al primo avvio): si lavora sui dati locali */
    console.error(e); $('login').hidden = true; setSync('err', 'Firebase non raggiungibile: lavori sui dati di questo dispositivo');
  }
}
