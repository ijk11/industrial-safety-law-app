/* iPhone의 설치 안내를 닫은 뒤에도 비교 화면의 아래 단추를 누를 수 있어야 한다. */
(async () => {
  const lines = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const ok = (name, pass) => lines.push((pass ? 'PASS ' : 'FAIL ') + name);
  try {
    for (let i = 0; i < 300 && document.getElementById('boot'); i++) await wait(100);
    ok('iPhone 모사: 부팅 완료', !document.getElementById('boot'));
    ok('iPhone 모사: 공유 메뉴 설치 안내', /공유/.test(document.getElementById('insthow').textContent));
    ok('iPhone 모사: 설치 안내를 중복 표시하지 않음', !document.getElementById('install').hidden && !document.querySelector('.install'));
    document.getElementById('instno').click();
    ok('iPhone 모사: 나중에 누르면 안내가 닫힘', document.getElementById('install').hidden);
    document.querySelector('#v-search [data-adv-go="changes"]').click();
    ok('iPhone 모사: 시행일 카드부터 표시', !!document.querySelector('[data-change-day]') && !document.querySelector('.changecard'));
    document.querySelector('[data-change-day]').click();
    const day = changeDay;
    document.querySelector('[data-change-key]').click();
    ok('iPhone 모사: 전후 비교 열림', advPage === 'compare');
    const open = document.querySelector('.compareopen');
    open.scrollIntoView({block: 'center'}); await wait(200);
    const rect = open.getBoundingClientRect(), hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    ok('iPhone 모사: 원문 보기 단추를 다른 안내가 가리지 않음', hit === open || open.contains(hit));
    open.click();
    ok('iPhone 모사: 수록 조문과 벌칙 열림', !document.getElementById('reader').hidden);
    document.getElementById('rback').click(); await wait(250);
    ok('iPhone 모사: 조문에서 비교로 돌아옴', document.getElementById('reader').hidden && advPage === 'compare');
    document.getElementById('compareback').click(); await wait(250);
    ok('iPhone 모사: 선택한 날짜 목록으로 돌아옴', advPage === 'changes' && changeDay === day);
  } catch (e) { lines.push('FAIL iPhone 모사 검사가 멈춤 :: ' + e.message); }
  const out = document.createElement('pre'); out.id = 'testout'; out.textContent = lines.join('\n'); document.body.appendChild(out);
})();
