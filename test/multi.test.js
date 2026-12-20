'use strict';
/* Çok oyunculu yarış: iki ayrı sayfa, SDK'nın yerel deneme odası (BroadcastChannel) üzerinden aynı odada.
   Ortak ızgara, kelime kapma, "başkası aldı", puan tablosu, yarış sonu, yeni yarış ve host'un ayrılması. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openPage, locate, sleep } = require('./harness');

async function joinAs(page, name) {
  page.$('modal-x').click();
  page.$('m-multi').click();
  assert.ok(page.visible('s-room'));
  assert.ok(page.visible('name-form'), 'misafirden ad istenir');
  page.$('name-input').value = name;
  page.$('name-form').dispatchEvent({ type: 'submit', bubbles: false });
  await page.until(() => page.win.CaYaGame.player.name === name, 2000, 'ad');
  page.$('room-quick').click();
  await page.until(() => page.win.CaYaGame.rooms.inRoom && page.visible('room-panel'), 3000, 'odaya giriş');
}

test('iki oyuncu aynı ızgarada yarışır', async () => {
  const A = await openPage({ lang: 'tr' });
  await sleep(30);
  const B = await openPage({ lang: 'tr' });
  try {
    await joinAs(A, 'Ayşe');
    await sleep(60);
    await joinAs(B, 'Mehmet');
    await A.until(() => A.$('room-players').querySelectorAll('li').length === 2, 4000, 'A iki oyuncu görür');
    await B.until(() => B.$('room-players').querySelectorAll('li').length === 2, 4000, 'B iki oyuncu görür');
    assert.ok(A.win.CaYaGame.rooms.isHost, 'ilk giren host');
    assert.ok(!B.win.CaYaGame.rooms.isHost);
    assert.ok(!A.$('room-start').hidden); assert.ok(B.$('room-start').hidden);
    assert.ok(B.$('rs-pack').disabled, 'ayarları yalnız host değiştirir');

    // Host ayarları: 10x10, hayvanlar
    A.$('rs-size').value = '10'; A.$('rs-size').dispatchEvent({ type: 'change' });
    A.$('rs-pack').value = 'animals'; A.$('rs-pack').dispatchEvent({ type: 'change' });
    await B.until(() => B.$('rs-size').value === '10' && B.$('rs-pack').value === 'animals', 3000, 'ayarlar B\'ye geçer');

    A.$('room-start').click();
    await A.until(() => A.visible('s-play') && A.grid().length === 100, 4000, 'A yarışta');
    await B.until(() => B.visible('s-play') && B.grid().length === 100, 4000, 'B yarışta');
    assert.equal(A.grid().join(''), B.grid().join(''), 'ızgara iki tarafta aynı');
    assert.deepEqual(A.words().map((w) => w.word), B.words().map((w) => w.word));
    assert.ok(A.$('p-actions').hidden, 'yarışta ipucu ve karıştır yok');
    assert.equal(A.$('mp-scores').querySelectorAll('.mp-row').length, 2);

    // B ilk kelimeyi alır
    const words = A.words().map((w) => w.word);
    const at = locate(B.grid(), 10, words[0]);
    B.drag(10, at[0], at[1]);
    await A.until(() => A.words()[0].found, 3000, 'A, B\'nin bulduğunu görür');
    await B.until(() => B.words()[0].found, 3000, 'B kendi bulduğunu görür');
    assert.match(A.$('p-words').querySelectorAll('li')[0].textContent, /Mehmet/);
    await A.until(() => /Mehmet\d/.test(A.text('mp-scores').replace(/\s/g, '')) && A.$('mp-scores').querySelectorAll('.mp-row')[0].textContent.includes('Mehmet'), 3000, 'puan tablosunda B önde');

    // A aynı kelimeyi seçerse alınmış der
    A.drag(10, at[0], at[1]);
    await A.until(() => /Mehmet aldı/.test(A.text('toasts')), 2000, 'alındı uyarısı');

    // A kalan her şeyi bulur: yarış biter, A kazanır
    for (const w of words.slice(1)) { const p = locate(A.grid(), 10, w); A.drag(10, p[0], p[1]); await sleep(40); }
    await A.until(() => /Kazanan: Ayşe/.test(A.text('modal-title')), 4000, 'A sonuç');
    await B.until(() => /Kazanan: Ayşe/.test(B.text('modal-title')), 4000, 'B sonuç');
    assert.equal(A.$('modal-body').querySelectorAll('.pod-row').length, 2);
    await sleep(800);
    const saved = JSON.parse(A.win.localStorage.getItem('cg:dev:kelime-avi'));
    assert.ok(saved['ach:multi-win'], 'kazanana başarım');

    // Yeni yarış; host çıkınca B host olur ve yarış sürer
    A.$('modal-actions').querySelector('.primary').click();
    B.$('modal-actions').querySelector('.primary').click();
    assert.ok(A.visible('s-room'));
    A.$('room-start').click();
    await B.until(() => B.visible('s-play') && B.words().every((w) => !w.found), 4000, 'ikinci yarış');
    const round2 = B.words().map((w) => w.word);
    A.close();
    await B.until(() => B.win.CaYaGame.rooms.isHost, 9000, 'B host oldu');
    const p = locate(B.grid(), 10, round2[0]);
    B.drag(10, p[0], p[1]);
    await B.until(() => B.words()[0].found, 3000, 'yeni host kendi seçimini onaylar');
    assert.ok(Number(B.text('p-time').split(':')[0]) >= 0);
    assert.deepEqual(A.errors(), []);
    assert.deepEqual(B.errors(), []);
  } finally { A.close(); B.close(); }
});

test('SDK 1.0.3: Bildir düğmesi, sekme dönüşü ve kopma durumu', { timeout: 25000 }, async () => {
  const A = await openPage({ lang: 'tr' });
  await sleep(30);
  const B = await openPage({ lang: 'tr' });
  try {
    assert.equal(A.win.CaYaGame.version, '1.0.3');
    assert.equal(B.win.CaYaGame.version, '1.0.3');

    await joinAs(A, 'Ayşe');
    await sleep(60);
    await joinAs(B, 'Mehmet');
    await A.until(() => A.$('room-players').querySelectorAll('li').length === 2, 4000, 'A odada 2 oyuncu');
    await B.until(() => B.$('room-players').querySelectorAll('li').length === 2, 4000, 'B odada 2 oyuncu');

    // Hem host (A) hem misafir (B) lobi listesinde diğer oyuncuyu bildirebilir, kendini değil
    const repA = A.$('room-players').querySelectorAll('[data-report]');
    const repB = B.$('room-players').querySelectorAll('[data-report]');
    assert.equal(repA.length, 1);
    assert.equal(repB.length, 1);
    assert.equal(repA[0].dataset.report, B.win.CaYaGame.rooms.me);
    assert.equal(repB[0].dataset.report, A.win.CaYaGame.rooms.me);

    // Bildir düğmesi rooms.report(playerId) çağrısını note olmadan yapar
    const calls = [];
    const origReport = A.win.CaYaGame.rooms.report;
    A.win.CaYaGame.rooms.report = (...args) => { calls.push(args); return origReport.apply(A.win.CaYaGame.rooms, args); };
    repA[0].click();
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], [B.win.CaYaGame.rooms.me]);

    // Yarış başlat -> maç içi skor tablosunda da Bildir düğmesi var
    A.$('rs-size').value = '10';
    A.$('rs-size').dispatchEvent({ type: 'change', bubbles: false });
    await sleep(60);
    A.$('room-start').click();
    await B.until(() => B.visible('s-play'), 4000, 'B yarışa girer');
    const mpRepB = B.$('mp-scores').querySelectorAll('[data-report]');
    assert.equal(mpRepB.length, 1);
    assert.equal(mpRepB[0].dataset.report, A.win.CaYaGame.rooms.me);

    // B sekmeden gidip geri döner (visibility), hâlâ kelime seçebilir
    B.win.CaYaGame._internal.handleEvent('visibility', { hidden: true });
    B.win.CaYaGame._internal.handleEvent('visibility', { hidden: false });
    await sleep(80);
    const words = B.words().map((w) => w.word);
    const at = locate(B.grid(), 10, words[0]);
    B.drag(10, at[0], at[1]);
    await B.until(() => B.words()[0].found, 3000, 'sekme dönüşünde B kelime bulabilir');

    // Kopma ve yeniden bağlanma bildirimi
    A.win.CaYaGame._internal.handleEvent('room.player', { event: 'update', player: { id: B.win.CaYaGame.rooms.me, name: 'Mehmet', connected: false } });
    await A.until(() => /bağlantısı koptu/.test(A.text('toasts')), 2000, 'kopma uyarısı');
    A.win.CaYaGame._internal.handleEvent('room.player', { event: 'reconnect', player: { id: B.win.CaYaGame.rooms.me, name: 'Mehmet', connected: true } });
    await A.until(() => /yeniden bağlandı/.test(A.text('toasts')), 2000, 'yeniden bağlanma uyarısı');

    assert.deepEqual(A.errors(), []);
    assert.deepEqual(B.errors(), []);
  } finally { A.close(); B.close(); }
});
