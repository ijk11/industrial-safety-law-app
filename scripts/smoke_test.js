(async () => {
  const out = [];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ok = (name, cond, extra) => {
    out.push((cond ? "PASS " : "FAIL ") + name + (extra ? " :: " + extra : ""));
    window.__testProgress = { count: out.length, name };
  };
  const $$ = s => document.querySelector(s);
  const type = async (v) => {
    const q = $$("#q"); q.value = v;
    q.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(500);
  };
  const cards = () => [...document.querySelectorAll("#v-search .card")];

  /* 도중에 멈춰도 어디까지 갔는지는 남긴다. CI 에서는 화면을 볼 수 없어, 남긴
     것이 없으면 "끝나지 않았습니다" 한 줄 말고는 실마리가 없다. */
  const dump = why => {
    if (document.getElementById("testout")) return;
    const lines = out.concat(why ? ["FAIL " + why] : []);
    const el = document.createElement("pre");
    el.id = "testout";
    el.textContent = lines.join("\n");
    document.body.appendChild(el);
    document.title = "TEST " + lines.filter(l => l.startsWith("FAIL")).length + " FAIL / " + lines.length;
  };
  const why = e => "시험이 " + out.length + "번째에서 멈췄다 :: " + e;
  addEventListener("unhandledrejection", e => dump(why((e.reason && e.reason.message) || e.reason)));
  addEventListener("error", e => dump(why(e.message)));
  setTimeout(() => dump(why("제 시간에 끝나지 않았다")), 240000);
  const txt = el => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

  for (let i = 0; i < 600 && document.getElementById("boot"); i++) await wait(100);
  ok("부팅 완료", !document.getElementById("boot"));

  /* 브라우저로 열면 홈 화면에 추가하라고 권한다. 뒤 검사들이 막히지 않게 여기서 물린다.
     한 번 물리면 다시 묻지 않아야 한다 — 열 때마다 뜨면 그것이 더 나쁘다. */
  const sheet = $$("#install");
  ok("홈 화면 추가 권함", !!sheet && !sheet.hidden);
  ok("권하는 까닭 두 가지",
     document.querySelectorAll("#install li").length === 2,
     [...document.querySelectorAll("#install li")].map(e => txt(e)).join(" / "));
  ok("기기에 맞는 방법 안내", /홈 화면에 추가|앱 설치/.test(txt($$("#insthow"))), txt($$("#insthow")).slice(0, 40));
  /* 크롬은 "설치 창을 띄워도 좋다"는 신호를 팝업보다 늦게 줄 때가 있다. 그대로 두면
     크롬인데도 메뉴를 찾아 가라고 이르게 된다 — 신호가 오면 그 자리에서 바꿔 준다. */
  ok("먼저 뜰 때는 설치 단추가 없음", $$("#instgo").hidden);
  {
    const ev = new Event("beforeinstallprompt");
    ev.prompt = () => {};
    ev.userChoice = Promise.resolve({ outcome: "dismissed" });
    dispatchEvent(ev); await wait(250);
    ok("늦게 온 신호로 설치 단추가 생김", !$$("#instgo").hidden);
    ok("안내도 설치 단추 쪽으로 바뀜", /설치를 누르면/.test(txt($$("#insthow"))), txt($$("#insthow")));
    instPrompt = null;
  }
  $$("#instno").click(); await wait(250);
  ok("나중에 누르면 닫힘", $$("#install").hidden);
  /* 물려도 다음에 열면 다시 묻는다 — 저장해 두고 영영 묻지 않으면 안 된다 */
  ok("물려도 남겨 두지 않는다", localStorage.getItem("osh:instOff") === null);
  ok("이미 설치했으면 아예 안 물음", typeof installed === "function" && !installed());
  /* 공포일·법령 전체 시행일이 최근이어도 바뀌지 않은 조문은 넣지 않는다. */
  {
    const docs = [{ 법령명: "검사용", 공포일: "2026-12-01", 시행일: "2026-12-01", 조문: [
      { 조번호: "제1조", 조문시행일: "2026-12-01", 본문: "변경 없음 <개정 2020.1.1>" },
      { 조번호: "제2조", 변경시행일: ["2025-12-19", "2026-02-01", "2026-12-19"] },
      { 조번호: "제3조", 변경시행일: ["2025-12-18"] },
      { 조번호: "제4조", 예정: [{ 시행일: "2026-12-19" }, { 시행일: "2026-12-20" }, { 시행일: "2027-01-01" }] },
      { 조번호: "제5조", 변경시행일: ["2026-12-21"] }
    ] }];
    const c = changeItems("2026-12-19", docs);
    ok("최근 변경에 법령 전체 시행일을 쓰지 않음", !c.recent.some(x => x.a.조번호 === "제1조"));
    ok("최근 1년은 시작일·오늘 포함, 기간 밖 제외", c.recent.length === 2 &&
      c.recent.some(x => x.a.조번호 === "제2조") && !c.recent.some(x => x.a.조번호 === "제3조"));
    ok("같은 조문은 최근 시행일로 한 번만", c.recent.filter(x => x.a.조번호 === "제2조").length === 1 &&
      c.recent.find(x => x.a.조번호 === "제2조").date === "2026-12-19");
    ok("시행일 당일은 예정에서 최근으로 이동", c.recent.some(x => x.a.조번호 === "제4조") &&
      c.upcoming.length === 1 && c.upcoming[0].date === "2026-12-20");
    ok("단계 시행은 가까운 날짜와 남은 단계 수", c.upcoming[0].dates.length === 2);
    const upcomingDates = changeDateGroups(c.upcoming), recentDates = changeDateGroups(c.recent);
    ok("날짜 카드에는 다음 시행 단계도 포함", upcomingDates.map(g => g.date).join(",") === "2026-12-20,2027-01-01" &&
      upcomingDates.every(g => g.items.length === 1));
    ok("최근 변경도 각 시행일마다 모음", recentDates.map(g => g.date).join(",") === "2026-12-19,2026-02-01,2025-12-19" &&
      recentDates[0].items.length === 2);
    ok("같은 날짜에는 같은 조문을 중복하지 않음", upcomingDates.concat(recentDates).every(g =>
      new Set(g.items.map(x => x.key)).size === g.items.length));
    ok("미래 변경 이력을 최근 시행으로 세지 않음", !c.recent.some(x => x.a.조번호 === "제5조"));
    ok("윤년에도 정확히 1년 전 날짜", yearBefore("2024-02-29") === "2023-02-28");
    ok("빈 법령 목록도 표시 가능", changeItems("2026-12-19", []).recent.length === 0);
    ok("홈에서 네 기능을 카드로 표시", document.querySelectorAll("#v-search .feature").length === 4 &&
      $$("#v-search .feature").dataset.advGo === "changes");
    ok("기능 카드는 저장한 조문보다 먼저", !!$$("#v-search .features") &&
      ($$("#v-search .features").compareDocumentPosition($$("#v-search .sec")) & Node.DOCUMENT_POSITION_FOLLOWING));
    const data = changeItems();
    ok("변경 목록의 모든 조문을 열 수 있음", data.upcoming.concat(data.recent).every(x => BYKEY.has(x.key)));
    ok("시행 예정은 가까운 순서", data.upcoming.every((x, i, a) => !i || a[i - 1].date <= x.date));
    ok("최근 시행은 최신 순서", data.recent.every((x, i, a) => !i || a[i - 1].date >= x.date));
    ok("고시 전부개정도 최근 시행에 포함", changeItems("2026-12-19").recent.filter(x =>
      DOCS[x.d].법령명 === "사업장 위험성평가에 관한 지침").length === 34);
    $$('#v-search [data-adv-go="changes"]').click(); await wait(150);
    ok("홈 카드로 변경 목록 진입", tab === "adv" && advPage === "changes" && txt($$("#advback")) === "첫 화면");
    ok("시행 예정은 날짜 카드부터 표시", document.querySelectorAll(".datecard").length > 0 && !$$(".changecard"));
    const upcomingDateValues = [...document.querySelectorAll("[data-change-day]")].map(e => e.dataset.changeDay);
    ok("시행 예정 날짜 카드는 가까운 순서", upcomingDateValues.every((d, i, a) => !i || a[i - 1] <= d));
    ok("실제 시행일 기준을 표시", /실제 변경 시행일/.test(txt($$("#v-adv .changenote"))));
    $$('#v-adv [data-change-kind="recent"]').click(); await wait(100);
    const select = $$("#changedoc");
    select.value = String(DOCS.findIndex(x => x.법령명 === "사업장 위험성평가에 관한 지침"));
    select.dispatchEvent(new Event("change", { bubbles: true })); await wait(100);
    ok("법령 선택도 먼저 날짜 카드로 표시", document.querySelectorAll(".datecard").length === 1 &&
      /34개/.test(txt($$(".datecard .dccount"))) && !$$(".changecard"));
    $$('#v-adv [data-change-day="2026-11-04"]').click(); await wait(100);
    ok("법령 선택으로 해당 조문만 표시", document.querySelectorAll("#v-adv .changecard").length === 34 &&
      [...document.querySelectorAll("#v-adv .changecard .doc")].every(e => txt(e) === "사업장 위험성평가에 관한 지침"));
    ok("고른 날짜의 조문만 표시", changeDay === "2026-11-04" &&
      [...document.querySelectorAll(".changecard")].every(e => e.dataset.changeDate === changeDay));
    const picked = $$("#v-adv [data-change-key]").dataset.changeKey;
    $$("#v-adv [data-change-key]").click(); await wait(100);
    ok("변경 목록에서 전후 비교로 이동", advPage === "compare" && compareKey === picked && $$("#reader").hidden);
    ok("이전·이후 원문과 변경 표시", document.querySelectorAll(".comparehead>div").length === 2 && !!$$(".comparerow ins,.comparerow del"));
    const beforeN = document.querySelectorAll(".comparerow").length;
    $$("#compareonly").checked = false; $$("#compareonly").dispatchEvent(new Event("change"));
    ok("원문 전체도 비교 가능", document.querySelectorAll(".comparerow").length >= beforeN && !compareOnly);
    $$(".compareopen").click(); await wait(100);
    ok("비교에서 수록 원문으로 이동", cur && cur.key === picked && !$$("#reader").hidden);
    history.back(); await wait(150);
    ok("원문에서 뒤로가면 비교 유지", $$("#reader").hidden && advPage === "compare" && !compareOnly);
    $$("#compareback").click(); await wait(150);
    ok("비교에서 뒤로가면 날짜와 필터 유지", advPage === "changes" && changeKind === "recent" && changeDay === "2026-11-04" &&
      $$("#changedoc").value === String(DOCS.findIndex(x => x.법령명 === "사업장 위험성평가에 관한 지침")));
    $$("#changedateback").click(); await wait(150);
    ok("날짜 다시 고르기로 카드 목록 복귀", changeDay === "" && !!$$(".datecard") && !$$(".changecard"));
    $$(".datecard").click(); await wait(100); history.back(); await wait(150);
    ok("브라우저 뒤로가기도 날짜 카드로 복귀", changeDay === "" && !!$$(".datecard") && !$$(".changecard"));
    $$("#advback").click(); await wait(150);
    ok("홈에서 들어왔으면 첫 화면으로 복귀", tab === "search" && !!$$("#v-search .features"));
    for (const id of ["pen", "scale", "rand"]) {
      $$('#v-search [data-adv-go="' + id + '"]').click(); await wait(100);
      ok("홈 카드로 기존 기능 진입: " + id, tab === "adv" && advPage === id);
      $$("#advback").click(); await wait(100);
    }
  }
  {
    const pairs = [["가 나 다", "가 새말 다"], ["", "신설"], ["삭제", ""], ["<script>x</script>", "<img onerror=x>"],
      ["가".repeat(600) + "옛", "나".repeat(600) + "새"]];
    pairs.forEach(([a, b], i) => {
      const ops = diffSequence(Array.from(a), Array.from(b));
      ok("비교 원문 보존 " + i, ops.filter(o => o.type !== 1).map(o => o.value).join("") === a &&
        ops.filter(o => o.type !== -1).map(o => o.value).join("") === b);
    });
    const html = inlineComparison('<img src=x>', '<script>alert(1)</script>').join("");
    ok("비교 원문의 태그를 실행하지 않음", !/<img|<script/.test(html) && /&lt;/.test(html));
    const all = changeItems();
    ok("모든 변경 목록에 실제 비교 원문 존재", all.upcoming.concat(all.recent).every(item =>
      comparisonEvents(BYKEY.get(item.key)).some(p => p.시행일 === item.date && (p.전 || p.후))));
    ok("모든 날짜 카드의 조문에도 비교 원문 존재", changeDateGroups(all.upcoming).concat(changeDateGroups(all.recent))
      .every(g => g.items.every(item => comparisonEvents(BYKEY.get(item.key)).some(p => p.시행일 === g.date && (p.전 || p.후)))));
    const doc = DOCS.find(d => d.법령명 === "사업장 위험성평가에 관한 지침");
    const definition = doc.조문.find(a => a.조번호 === "제2조");
    ok("전부개정은 이동한 같은 제목의 조문과 비교", definition.변경비교[0].전.조번호 === "제3조" &&
      definition.변경비교[0].전.제목 === definition.제목);
    const stages = RECS.find(r => !r.kind && (DOCS[r.d].조문[r.i].예정 || []).length > 1);
    const source = DOCS[stages.d].조문[stages.i].예정.slice().sort((a, b) => a.시행일.localeCompare(b.시행일));
    const events = comparisonEvents(stages);
    ok("단계 시행은 바로 앞 단계와 비교", comparisonText(events.find(p => p.시행일 === source[1].시행일).전) ===
      comparisonText({ ...source[0], 조번호: stages.no }));
  }
  ok("법령 66건 적재", typeof DOCS !== "undefined" && DOCS.length === 66, typeof DOCS !== "undefined" ? DOCS.length : "DOCS 없음");
  ok("색인 3000건 이상", typeof RECS !== "undefined" && RECS.length >= 3000, typeof RECS !== "undefined" ? RECS.length : "-");
  /* 서식(별지 서식)은 빈칸 채우는 양식이라 싣지 않는다. 별표만 남는다 */
  ok("서식·별지는 싣지 않음", RECS.filter(r => r.kind === 1).length > 300 &&
     DOCS.every(d => (d.별표 || []).every(b => /^별표/.test(b.번호))),
     RECS.filter(r => r.kind === 1).length + "건");
  const guides = DOCS.filter(d => d.군 === "지침");
  ok("지침 17건을 단계 6으로 적재", guides.length === 17 &&
     guides.every(d => d.약호 === "지침" && d.단계 === 6 && d.조문.length > 0), guides.length + "건");
  ok("지침 17건을 목차 끝에 배치", DOCS.slice(-17).every(d => d.군 === "지침"));
  ok("관리·보건 지침은 고시로 유지",
     ["사업장 위험성평가에 관한 지침", "근로자 건강증진활동 지침", "사무실 공기관리 지침",
      "영상표시단말기(VDT) 취급근로자 작업관리지침"].every(name =>
       DOCS.some(d => d.법령명 === name && d.군 === "고시" && d.약호 === "고시" && d.단계 === 5)));
  for (const nm of ["중대재해 처벌 등에 관한 법률", "중대재해 처벌 등에 관한 법률 시행령",
                    "근로감독관 집무규정(산업안전보건)"]) {
    const d = DOCS.find(x => x.법령명 === nm);
    ok("담김: " + nm, !!d && d.조문.length > 10, d ? d.약호 + " · 조문 " + d.조문.length : "없음");
  }

  await type("추락");
  ok("낱말 검색 결과 있음", cards().length > 0, cards().length + "건 표시");
  ok("검색어 강조", !!$$("#v-search mark"));
  ok("첫 결과에 검색어 포함", /추락/.test(txt(cards()[0])), txt(cards()[0]).slice(0, 50));
  {
    const rule = hits.findIndex(r => DOCS[r.d].법령명 === "산업안전보건기준에 관한 규칙" && r.no === "제42조");
    const guide = hits.findIndex(r => DOCS[r.d].군 === "지침");
    ok("추락: 기준규칙 제42조가 지침보다 먼저", rule >= 0 && guide > rule,
       "기준규칙 " + (rule + 1) + "위 · 첫 지침 " + (guide + 1) + "위");
  }
  /* 실제 고시와 지침의 '목적' 조문을 비교해 같은 검색 조건의 우선순위를 확인한다. */
  await type("목적");
  {
    const notice = hits.findIndex(r => DOCS[r.d].법령명 === "건설공사 안전보건대장의 작성 등에 관한 고시" && r.no === "제1조");
    const guide = hits.findIndex(r => DOCS[r.d].법령명 === "가설공사 표준안전 작업지침" && r.no === "제1조");
    ok("같은 검색 조건에서 고시가 지침보다 2점 높고 먼저",
       notice >= 0 && guide > notice && hits[notice]._score - hits[guide]._score === 2,
       "고시 " + (notice + 1) + "위 · 지침 " + (guide + 1) + "위");
  }

  await type("38");
  ok("번호 바로가기 → 법 제38조", /제38조/.test(txt(cards()[0])) && /안전조치/.test(txt(cards()[0])), txt(cards()[0]).slice(0, 40));

  await type("령 16");
  ok("법령 지정 바로가기 → 령 제16조", /제16조/.test(txt(cards()[0])) && /안전관리자/.test(txt(cards()[0])), txt(cards()[0]).slice(0, 40));

  await type("중대재해 4");
  ok("중대재해처벌법 바로가기 → 제4조", /제4조/.test(txt(cards()[0])) && /확보의무/.test(txt(cards()[0])), txt(cards()[0]).slice(0, 40));

  await type("감독규정 16");
  ok("집무규정 바로가기 → 제16조", /제16조/.test(txt(cards()[0])), txt(cards()[0]).slice(0, 40));

  await type("중대재해처벌법");
  ok("법령 이름만 치면 그 법령을 펼침",
     hits.length > 10 && hits.every(r => DOCS[r.d].법령명 === "중대재해 처벌 등에 관한 법률"),
     hits.length + "건 · 첫 결과 " + txt(cards()[0]).slice(0, 24));

  /* 법령 자체도 고를 수 있어야 한다 — "근로감독관" 으로 「근로감독관 집무규정」을 연다.
     이름에만 있고 본문에는 안 나오는 말이면 조문 검색만으로는 그 법령에 닿지 못한다. */
  await type("근로감독관");
  {
    const rows = () => [...document.querySelectorAll("#v-search [data-doc]")];
    ok("법령 이름으로 법령 자체가 나옴",
       rows().length === 1 && /근로감독관 집무규정/.test(txt(rows()[0])),
       rows().length + "건 · " + txt(rows()[0] || null).slice(0, 30));
    ok("법령 줄이 조문보다 위", !!$$("#v-search .list") && $$("#v-search .list").contains(rows()[0]));
    ok("조문도 함께 나옴", cards().length > 0, cards().length + "건");
    rows()[0].click(); await wait(450);
    ok("법령 줄을 누르면 그 법령 목차로",
       tab === "index" && !!DOCS[idxDoc] && DOCS[idxDoc].법령명 === "근로감독관 집무규정(산업안전보건)",
       tab + " · " + (DOCS[idxDoc] ? DOCS[idxDoc].법령명 : String(idxDoc)));
    history.back(); await wait(450);
  }

  await type("안전");
  ok("흔한 말은 법령 줄을 세 건까지만",
     document.querySelectorAll("#v-search [data-doc]").length === 3,
     document.querySelectorAll("#v-search [data-doc]").length + "건");
  ok("몇 건이 더 있는지 알려 줌", /이름이 맞는 \d+건 중 3건/.test(txt($$("#v-search .sec"))),
     txt($$("#v-search .sec")));

  ok("잘린 법령은 눌러서 펼 수 있음", !!$$("#moredoc"), $$("#moredoc") ? txt($$("#moredoc")) : "단추 없음");
  $$("#moredoc").click(); await wait(300);
  ok("펴면 이름 맞은 법령이 다 나옴",
     document.querySelectorAll("#v-search [data-doc]").length === 37,
     document.querySelectorAll("#v-search [data-doc]").length + "건");
  ok("펴면 밀려났던 고시도 보임",
     [...document.querySelectorAll("#v-search [data-doc]")].some(e => /안전보건교육규정/.test(txt(e))));

  await type("38");
  ok("번호로 바로 갈 때는 법령 줄 없음", !$$("#v-search [data-doc]"));
  await type("안전");
  ok("검색어를 바꾸면 다시 세 줄로", document.querySelectorAll("#v-search [data-doc]").length === 3,
     document.querySelectorAll("#v-search [data-doc]").length + "건");

  /* 원문에 섞여 오는 계산식 그림이 <img ...> 글자로 드러나면 안 된다 */
  await type("기준 430");
  cards()[0].click(); await wait(500);
  {
    const body = txt($$("#rbody"));
    const im = $$("#rbody a.lawimg img");
    ok("그림 태그가 글자로 안 보임", !/<img|<\/img>/.test(body), body.slice(0, 50));
    ok("그림을 진짜 그림으로 되돌림",
       !!im && /^https:\/\/(www\.)?law\.go\.kr\//.test(im.getAttribute("src")),
       im ? im.getAttribute("src") : "없음");
    ok("그림을 누르면 원문으로", !!$$("#rbody a.lawimg[href^='https://']"));
    history.back(); await wait(350);
  }

  /* 별표 제목에 HTML 기호가 글자로 남아 "삭제 &lt;2023. 11. 14.&gt;" 로 보이던 것 */
  ok("별표·조문 제목에 HTML 기호가 안 남음",
     !DOCS.some(d => (d.별표 || []).some(t => /&(amp|lt|gt|quot);/.test((t.제목 || "") + (t.번호 || "")))
                  || (d.조문 || []).some(a => /&(amp|lt|gt|quot);/.test(a.제목 || ""))));

  /* 저장해 둔 조문이 개정 뒤에 옆 조문을 가리키던 것 — 열쇠를 조번호로 매긴다 */
  {
    const r = RECS.find(x => x.kind === 0 && DOCS[x.d].법령명 === "산업안전보건법" && x.no === "제38조");
    ok("열쇠를 자리가 아니라 조번호로", /:j:제38조$/.test(r.key), r.key);
    ok("옛 열쇠를 조번호 꼴로 옮김", migrateKeys([r.d + ":j:" + r.i])[0] === r.key,
       migrateKeys([r.d + ":j:" + r.i])[0] || "버려짐");
    ok("옮길 수 없는 옛 열쇠는 버림", migrateKeys(["99:j:9999"]).length === 0);
    const t0 = RECS.find(x => x.kind === 1);
    ok("별표 열쇠도 번호로", /:b:[^0-9]/.test(t0.key), t0.key);
  }

  /* 공포는 됐지만 아직 시행 안 된 것 — 날짜를 달아 따로 보여야 한다.
     위험성평가 과태료가 그렇다. 안 보이면 "안 해도 과태료 없다"로 읽힌다. */
  {
    const r36 = RECS.find(x => x.kind === 0 && DOCS[x.d].법령명 === "산업안전보건법" && x.no === "제36조");
    openRec(r36.key, "new"); await wait(500);
    const soon = [...document.querySelectorAll("#rbody .pen.soonpen")];
    ok("제36조에 시행 예정 벌칙이 있음", soon.length === 5, soon.length + "개");
    const all = soon.map(e => txt(e)).join(" ");
    ok("위험성평가 과태료가 돌아옴", /위험성평가를 실시하지 않은 경우/.test(all) && /1,000만원/.test(all),
       all.slice(0, 70));
    ok("카드마다 언제부터인지 적혀 있음",
       soon.every(e => /2027-01-01 시행 예정/.test(txt(e.querySelector(".tag.soon")))),
       txt(soon[0] && soon[0].querySelector(".tag.soon")));
    /* 오늘 걸리는 벌칙과 섞이면 지금 물리는 줄로 읽는다 */
    ok("오늘 걸리는 벌칙에는 안 섞임",
       [...document.querySelectorAll("#rbody .pen:not(.soonpen)")].every(e => !/위험성평가/.test(txt(e))));
    /* 어느 항을 어겼을 때의 것인지 알 수 있어야 한다 — 그 항 바로 밑에 둔다 */
    const hang = [...document.querySelectorAll("#rbody .art > .hang")];
    ok("예정 벌칙도 그 항 밑에",
       soon[0].previousElementSibling === hang[0], soon[0].previousElementSibling.className);
    history.back(); await wait(350);
  }

  /* 아직 조문이 없는 것도 자리를 만들어 담는다 */
  {
    const soon = RECS.filter(x => x.soon);
    ok("오늘은 없는 조문도 담김", soon.length === 4,
       soon.map(x => x.no).join(", ") || "0건");
    openRec(soon[0].key, "new"); await wait(450);
    ok("아직 시행 전이라고 밝힘", /아직 시행 전/.test(txt($$("#rbody .rwhen"))), txt($$("#rbody .rwhen")));
    ok("그 조문의 예정 본문을 보여 줌", !!$$("#rbody .soon"));
    history.back(); await wait(350);
  }

  /* 별표에도 예정 몫이 붙는다 (시행령 별표 35 과태료 부과기준) */
  {
    const t35 = RECS.find(x => x.kind === 1 && DOCS[x.d].법령명 === "산업안전보건법 시행령" && x.no === "별표 35");
    openRec(t35.key, "new"); await wait(600);
    ok("별표에도 시행 예정 칸", !!$$("#rbody .soon") && /2027-01-01/.test(txt($$("#rbody .soonhd"))),
       txt($$("#rbody .soonhd")));
    history.back(); await wait(350);
  }

  /* 그림을 보일 때, 그 그림을 괘선으로 옮겨 적은 덩이는 남기지 않는다 */
  await type("기준 430");
  cards()[0].click(); await wait(500);
  {
    const body = txt($$("#rbody"));
    ok("그림과 겹치는 괘선 덩이를 걷어냄", body.indexOf("┌") < 0 && body.indexOf("필요환기량 단위") < 0,
       body.slice(0, 60));
    ok("그림은 그대로 보임", !!$$("#rbody a.lawimg img"));
    history.back(); await wait(350);
  }

  await type("도급인 안전조치");
  ok("여러 낱말 AND 검색", cards().length > 0, cards().length + "건");

  // 조문 열기
  await type("38");
  cards()[0].click(); await wait(300);
  ok("리더 열림", !$$("#reader").hidden);
  const body = txt($$("#rbody"));
  ok("항·호 본문 표시", /사업주는 다음 각 호/.test(body), body.slice(0, 60));
  ok("조문 아래 원문 링크", !!$$("#rbody a[href*='law.go.kr']"));

  // 인용 따라가기 — 실제로 다른 조를 인용하는 조문으로 시험한다
  await type("5"); 
  const c5 = cards().find(c => /법제5조|법 제5조/.test(txt(c).replace(/\s/g,"")) ) || cards()[0];
  c5.click(); await wait(300);
  const refs2 = [...document.querySelectorAll("#rbody a.ref")];
  ok("인용 링크 생성", refs2.length > 0, "제5조 " + refs2.length + "개: " + refs2.slice(0,3).map(a=>a.textContent).join(","));
  if (refs2.length) {
    const before = txt($$("#rno"));
    refs2[0].click(); await wait(350);
    ok("인용 눌러 이동", txt($$("#rno")) !== before, before + " → " + txt($$("#rno")));
    history.back(); await wait(450);
    ok("뒤로가기로 복귀", txt($$("#rno")) === before, txt($$("#rno")));
  }

  // 인용을 어느 법으로 푸는가 — 짧게 부른 이름은 읽고 있는 법령의 계열 안에서 풀어야 한다
  {
    const ci = DOCS.findIndex(d => d.법령명 === "중대재해 처벌 등에 관한 법률 시행령");
    const one = linkify(esc("법 제4조제1항"), ci);
    const key = (one.match(/data-key="([^"]+)"/) || [])[1];
    const to = key ? BYKEY.get(key) : null;
    ok("중대재해령의 '법'은 중대재해처벌법", !!to && DOCS[to.d].법령명 === "중대재해 처벌 등에 관한 법률",
       to ? DOCS[to.d].약호 + " " + to.no : "링크 없음");

    const far = linkify(esc("「화학물질관리법」 제9조제1항의 정보(같은 법 제52조제1항)"), 0);
    ok("담지 않은 법의 '같은 법'은 링크 없음", !/class="ref"/.test(far), far.slice(0, 70));

    const near = linkify(esc("「산업안전보건법」 제24조 및 같은 법 제64조"), 0);
    ok("'같은 법'은 앞서 부른 법으로", (near.match(/class="ref"/g) || []).length === 2, near.slice(0, 110));

    /* 별표도 앞에 붙은 이름을 봐야 한다 — 시행규칙 안의 "영 별표 7" 은 시행령의 별표다 */
    const ri = DOCS.findIndex(d => d.법령명 === "산업안전보건법 시행규칙");
    const tb = linkify(esc("영 별표 7에 따른 인력"), ri);
    const tk = (tb.match(/data-key="([^"]+)"/) || [])[1];
    const trg = tk ? BYKEY.get(tk) : null;
    ok("별표 인용도 법령을 가려서", !!trg && DOCS[trg.d].법령명 === "산업안전보건법 시행령" && trg.no === "별표 7",
       trg ? DOCS[trg.d].약호 + " " + trg.no : "링크 없음");

    const own = linkify(esc("별표 5의 교육내용"), ri);
    const ok2 = BYKEY.get((own.match(/data-key="([^"]+)"/) || [])[1]);
    ok("이름 없는 별표는 읽고 있는 법령", !!ok2 && ok2.d === ri && ok2.no === "별표 5",
       ok2 ? DOCS[ok2.d].약호 + " " + ok2.no : "링크 없음");
  }

  // 줄바꿈: 문장 끝·조문 인용·좁은 표 열을 따로 확인한다.
  {
    const notice = RECS.find(r => r.kind === 0 && DOCS[r.d].법령명 === "방호장치 안전인증 고시" && r.no === "제7조");
    ok("고시 문장 끝을 다목으로 잘못 나누지 않음", notice &&
       !/말한\n\s*다\./.test(notice.body) && /말한다\.\n\s*다\./.test(notice.body));
    const rest = RECS.find(r => r.d === 2 && r.no === "별표 21의2");
    ok("휴게시설 별표의 인쇄용 줄바꿈 복원", rest && rest.body.includes("면적으로 정한 경우") &&
       rest.body.includes("갖춰져 있어야") && rest.body.includes("공동휴게시설은 사업장마다") &&
       !/한\n다[.)]/.test(rest.body));
    ok("일반 본문은 단어 단위로 줄바꿈", getComputedStyle(document.body).wordBreak === "keep-all");
    const table = RECS.find(r => r.d === 1 && r.no === "별표 32");
    openRec(table.key); await wait(150);
    const cells = [...document.querySelectorAll("#rbody .grid td,#rbody .grid th")];
    ok("복잡한 표의 열이 두세 글자 폭으로 찌그러지지 않음", cells.length > 10 &&
       cells.every(c => c.getBoundingClientRect().width >= 60));
    ok("변환한 표의 테두리를 본문 글자로 남기지 않음",
       [...document.querySelectorAll("#rbody .tbltext")].every(p => !/[\u2500-\u257f]/.test(p.textContent)));
    ok("넓은 표는 표 안에서만 가로 스크롤", $$("#rbody").scrollWidth <= $$("#rbody").clientWidth + 2);
    history.back(); await wait(250);
    const ref = $$("#rbody a.ref");
    ok("조문 번호 링크는 중간에서 줄을 바꾸지 않음", ref && getComputedStyle(ref).whiteSpace === "nowrap");
  }

  // 번호 없는 위임 — 실제 원문의 위치와 모든 목적지를 전수 확인한다.
  {
    let total = 0, valid = true, preserved = true;
    for (const r of RECS.filter(r => r.kind === 0)) {
      const a = DOCS[r.d].조문[r.i], links = a.위임 || [];
      if (!links.length) continue;
      const parts = { "본문": a.본문 || "" };
      (a.항 || []).forEach((h, i) => {
        parts["항" + i] = h.내용 || "";
        (h.호 || []).forEach((t, j) => { parts["항" + i + "호" + j] = t; });
      });
      for (const x of links) {
        total++;
        const text = parts[x.부분] || "";
        valid = valid && ["고용노동부령", "대통령령"].includes(text.slice(x.시작, x.끝)) &&
          x.대상.length > 0 && x.대상.every(k => BYKEY.has(k) && !BYKEY.get(k).del);
      }
      for (const part of new Set(links.map(x => x.부분))) {
        const box = document.createElement("div"); box.innerHTML = articleText(parts[part], r, part);
        preserved = preserved && box.textContent === parts[part] &&
          box.querySelectorAll(".delegated").length === links.filter(x => x.부분 === part).length &&
          !box.querySelector("a button,button button");
      }
    }
    ok("위임 문구 330곳 이상과 모든 목적지 유효", total >= 330 && valid, total + "곳");
    ok("위임 링크 전체가 원문을 보존하고 중첩되지 않음", preserved);
    const rec = (name, no) => RECS.find(r => r.kind === 0 && DOCS[r.d].법령명 === name && r.no === no);
    const law = no => rec("산업안전보건법", no);
    const destination = b => b && BYKEY.get(b.dataset.key);
    const isRule = (r, no) => r && DOCS[r.d].법령명 === "산업안전보건법 시행규칙" && r.no === no;

    openRec(law("제29조").key); await wait(150);
    const education = [...document.querySelectorAll("#rbody .delegated")];
    ok("교육 의무 세 항은 시행규칙 제26조로 연결", education.length === 3 &&
       education.every(b => isRule(destination(b), "제26조")));
    education[0]?.click(); await wait(200);
    ok("고용노동부령을 누르면 실제 위임 조문 열림", isRule(cur, "제26조"));
    history.back(); await wait(250);
    ok("위임 조문에서 뒤로가면 원래 교육 의무 복귀", cur.key === law("제29조").key);
    history.back(); await wait(250);

    openRec(law("제36조").key); await wait(150);
    const risk = [...document.querySelectorAll("#rbody .delegated")].map(destination);
    ok("위험성평가의 각 항은 서로 다른 시행규칙 조문으로 연결", risk.length === 4 &&
       ["제37조의2", "제37조의3", "제37조의4", "제37조"].every((no, i) => isRule(risk[i], no)));
    history.back(); await wait(250);

    openRec(law("제15조").key); await wait(150);
    const manager = [...document.querySelectorAll("#rbody .delegated")];
    ok("호 안의 부령과 항의 대통령령을 구별", manager.length === 2 &&
       isRule(destination(manager[0]), "제9조") && destination(manager[1])?.no === "제14조" &&
       DOCS[destination(manager[1]).d].법령명 === "산업안전보건법 시행령");
    history.back(); await wait(250);

    const severe = rec("중대재해 처벌 등에 관한 법률", "제8조");
    openRec(severe.key); await wait(150);
    const severeLink = $$("#rbody .delegated");
    ok("중대재해법 위임은 같은 계열 시행령으로 연결", severeLink &&
       DOCS[destination(severeLink)?.d]?.법령명 === "중대재해 처벌 등에 관한 법률 시행령");
    history.back(); await wait(250);

    openRec(law("제38조").key); await wait(150);
    $$("#rbody [data-delegate]")?.click(); await wait(200);
    ok("안전조치 부령은 위임받은 조문 목록을 열음", !!$$("#delegateq") &&
       document.querySelectorAll("#delegatelist .drow").length > 300 &&
       getComputedStyle($$("#rstar")).display === "none" && getComputedStyle($$("#rhl")).display === "none");
    const dq = $$("#delegateq");
    if (dq) { dq.value = "크레인"; dq.dispatchEvent(new Event("input", { bubbles: true })); }
    const choices = [...document.querySelectorAll("#delegatelist .drow")];
    ok("위임 조문 목록 안에서 본문 낱말로 검색", choices.length > 0 && choices.length < 100 &&
       choices.every(b => destination(b).hay.includes("크레인")));
    const chosen = choices[0]?.dataset.key;
    choices[0]?.click(); await wait(200);
    ok("목록에서 선택한 기준규칙 조문으로 이동", !!chosen && cur.key === chosen && !$("#rstar").hidden);
    history.back(); await wait(250);
    ok("뒤로가기로 위임 목록과 검색어 복원", $$("#delegateq")?.value === "크레인");
    if ($$("#delegateq")) {
      $$("#delegateq").value = "없는문구xyz";
      $$("#delegateq").dispatchEvent(new Event("input", { bubbles: true }));
    }
    ok("위임 목록 검색 결과 없음 안내", /찾는 조문이 없습니다/.test(txt($$("#delegatelist"))));
    $$("#rback").click(); await wait(250);
    ok("목록에서 뒤로가면 출발 조문 복귀", cur.key === law("제38조").key &&
       !$$("#delegateq") && !!$$("#rbody [data-delegate]"));
    history.back(); await wait(250);
  }

  // 별표
  history.back(); await wait(300);
  await type("별표 3");
  const tbl = cards().find(c => /별표/.test(txt(c)));
  ok("별표 검색", !!tbl, txt(cards()[0]).slice(0, 40));
  if (tbl) {
    tbl.click(); await wait(400);
    /* 괘선을 풀어 진짜 표로 그린다. 고정폭 원문으로 남으면 폰에서 가로로 잘린다 */
    const grid = $$("#rbody table.grid");
    ok("별표를 표로 그림", !!grid && grid.rows.length > 3, grid ? grid.rows.length + "행" : "표 없음");
    ok("표에 칸이 갈려 있음", !!grid && grid.rows[1] && grid.rows[1].cells.length > 1,
       grid && grid.rows[1] ? grid.rows[1].cells.length + "칸" : "-");
    /* 못 푼 덩이가 섞여 있으면 원문 그대로 두고, 글자 크기 단추를 함께 낸다 */
    const pre = $$("#rbody pre.tbl");
    ok("못 푼 덩이는 원문 그대로", !pre || (/[┌│├─]/.test(pre.textContent) && !!$$("#rbody [data-z]")),
       pre ? pre.textContent.slice(0, 24) : "섞인 것 없음");
    history.back(); await wait(300);
  }

  // 필터 칩
  const chip = [...document.querySelectorAll(".chip")].find(c => c.dataset.g === "고시");
  await type("교육"); const beforeN = hits.length;
  chip.click(); await wait(400);
  ok("구분 필터 동작", hits.length > 0 && hits.length < beforeN, "전체 " + beforeN + "건 → 고시 " + hits.length + "건");
  [...document.querySelectorAll(".chip")].find(c => c.dataset.g === "전체").click(); await wait(300);
  const guideChip = $$('.chip[data-g="지침"]');
  ok("지침 필터 칩 표시", !!guideChip && txt(guideChip) === "지침");
  await type("추락");
  if (guideChip) guideChip.click();
  await wait(400);
  ok("지침 필터는 지침만 검색", hits.length > 0 && hits.every(r => DOCS[r.d].군 === "지침"), hits.length + "건");
  ok("지침 검색 결과는 원문 종류인 고시 배지", cards().length > 0 &&
     cards().every(c => txt(c.querySelector(".badge")) === "고시"));
  $$('.chip[data-g="전체"]').click(); await wait(300);

  // 목차
  document.querySelector('nav.tabs button[data-tab="index"]').click(); await wait(300);
  ok("목차: 법령 목록 66건", document.querySelectorAll("#v-index .row").length === 66, document.querySelectorAll("#v-index .row").length + "건");
  ok("목차: 단계 6 지침 17건은 고시 배지", document.querySelectorAll("#v-index .badge.l6").length === 17 &&
     [...document.querySelectorAll("#v-index .badge.l6")].every(b => txt(b) === "고시"));
  ok("목차: 행정규칙 배지는 원문의 고시·훈령·예규",
     DOCS.every((d, i) => !["고시", "훈령", "예규"].includes(d.법령구분) ||
       txt($$('#v-index [data-doc="' + i + '"] .badge')) === d.법령구분));
  {
    const employment = DOCS.findIndex(d => d.군 === "취업제한규칙");
    ok("목차: 취업제한규칙은 부령 배지", employment >= 0 &&
       txt($$('#v-index [data-doc="' + employment + '"] .badge')) === "부령");
  }
  {
    const names = [...document.querySelectorAll("#v-index .row .t")].map(e => txt(e));
    const certified = names.indexOf("위험기계·기구 안전인증 고시");
    ok("목차: 위험기계·기구 고시 두 건을 나란히 배치", certified >= 0 &&
       names[certified + 1] === "위험기계·기구 자율안전확인 고시");
    const root = document.documentElement, theme = root.getAttribute("data-theme");
    for (const mode of ["light", "dark"]) {
      root.setAttribute("data-theme", mode);
      const guide = $$("#v-index .badge.l6"), notice = $$("#v-index .badge.l5");
      const color = guide ? getComputedStyle(guide).backgroundColor : "";
      ok("목차: " + mode + " 지침 배지 색상", !!guide && !!notice && !!color &&
         color !== "rgba(0, 0, 0, 0)" && color !== getComputedStyle(notice).backgroundColor, color);
    }
    if (theme === null) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", theme);
  }
  ok("목차: 시행일과 공포일",
     [...document.querySelectorAll("#v-index .row .s")].every(e => /시행 \d{4}-\d{2}-\d{2} · 공포 \d{4}-\d{2}-\d{2}/.test(txt(e))),
     txt(document.querySelector("#v-index .row .s")));
  document.querySelector("#v-index [data-doc]").click(); await wait(400);
  ok("목차: 조문 격자", document.querySelectorAll("#v-index .artgrid button").length > 100,
     document.querySelectorAll("#v-index .artgrid button").length + "개");
  ok("목차: 장 제목", !!document.querySelector("#v-index .chap"));

  /* 조문을 하나씩 눌러 보는 것과 법령을 통째로 훑는 것은 쓰임이 다르다 */
  ok("보기 전환 단추", document.querySelectorAll('#v-index [data-idx]').length === 2 &&
     !!$$('#v-index [data-idx="grid"].on'));
  const idxN = DOCS[idxDoc].조문.length;
  $$('#v-index [data-idx="flow"]').click(); await wait(600);
  ok("이어 보기: 조문 전체를 한 번에", document.querySelectorAll("#v-index .fart").length === idxN,
     document.querySelectorAll("#v-index .fart").length + "/" + idxN);
  ok("이어 보기: 조문 글이 함께", document.querySelectorAll("#v-index .fart .art p").length > 50,
     document.querySelectorAll("#v-index .fart .art p").length + "개");
  /* 목의 층을 들여쓴다 — 1. 아래 가., 그 아래 1) */
  ok("목의 층을 들여씀", document.querySelectorAll("#v-index .ho.d1").length > 10 &&
     document.querySelectorAll("#v-index .ho.d2").length > 0,
     document.querySelectorAll("#v-index .ho.d1").length + " / " +
     document.querySelectorAll("#v-index .ho.d2").length);
  ok("고른 보기를 기억함", localStorage.getItem("osh:idxFlow") === "true");
  /* 이어 보기는 조문 화면 밖이라, 대상이 여럿인 위임 문구를 눌러도 그대로였다 */
  const flowDel = $$("#v-index [data-delegate]");
  if (flowDel) {
    flowDel.click(); await wait(500);
    ok("이어 보기의 위임 문구로 위임 목록", !$$("#reader").hidden && !!$$("#delegatelist .drow"), txt(flowDel));
    history.back(); await wait(450);
    ok("뒤로가기: 이어 보기 그대로", $$("#reader").hidden && !!$$("#v-index .fart"));
  } else ok("이어 보기의 위임 문구로 위임 목록", false, "위임 단추 없음");
  $$("#v-index .fart .fh").click(); await wait(450);
  ok("이어 보기에서 조문으로", !$$("#reader").hidden);
  history.back(); await wait(450);
  $$('#v-index [data-idx="grid"]').click(); await wait(450);
  ok("조문 목록으로 되돌아옴", !$$("#v-index .fart") && !!$$("#v-index .artgrid"));

  // 저장
  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(200);
  await type("38"); cards()[0].click(); await wait(300);
  $$("#rstar").click(); await wait(150);
  ok("책갈피 저장", $$("#rstar").classList.contains("on"));
  /* 저장했는데 화면이 그대로면 "저장이 안 됐다" 로 보인다. 알려 주어야 한다. */
  ok("저장하면 알려 준다", !$$("#toast").hidden && /저장했습니다/.test(txt($$("#toast"))),
     txt($$("#toast")));
  history.back(); await wait(400);
  /* 검색 중에도 저장한 조문으로 갈 길이 있어야 한다 */
  const go = $$("#savego");
  ok("결과 화면에 저장한 조문 줄", !!go && /저장한 조문 1/.test(txt(go)), go ? txt(go) : "(없음)");
  ok("목록은 다시 그리지 않는다", document.querySelectorAll("#v-search .card").length > 10,
     document.querySelectorAll("#v-search .card").length + "장");
  go.click(); await wait(700);
  ok("눌러서 저장한 조문으로", $$("#q").value === "" && !!$$("#savefold"));
  await type(""); await wait(400);
  const head = $$("#savefold");
  ok("검색 첫 화면에 저장한 조문", !!head && /저장한 조문 1/.test(txt(head)), head ? txt(head) : "머리 없음");
  ok("저장 카드가 보임", document.querySelectorAll("#v-search .list .card").length > 0);
  ok("자주 찾는 조문은 없앰", !$$("#v-search .quick"));
  /* 저장이 쌓이면 화면을 다 먹으므로 접을 수 있어야 한다 */
  const before = document.querySelectorAll("#v-search .list .card").length;
  head.click(); await wait(350);
  ok("저장한 조문 접기", document.querySelectorAll("#v-search .list .card").length < before,
     before + "장 → " + document.querySelectorAll("#v-search .list .card").length + "장");
  await type("38"); await type(""); await wait(400);
  ok("접은 것을 기억함", document.querySelectorAll("#v-search .list .card").length < before);
  $$("#savefold").click(); await wait(350);
  ok("다시 펴기", document.querySelectorAll("#v-search .list .card").length === before);

  // 뒤로가기 — 홈 화면에 설치하면 브라우저 버튼이 없어서 쓸어넘기기가 유일한 뒤로가기다.
  // 온 길이 전부 히스토리에 남아야 한 단계씩 되짚고 마지막에 앱을 나간다.
  const curTab = () => {
    const b = document.querySelector('nav.tabs button[aria-selected="true"]');
    return b ? b.dataset.tab : "(없음)";
  };
  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(250);
  document.querySelector('nav.tabs button[data-tab="index"]').click(); await wait(350);
  document.querySelector('nav.tabs button[data-tab="adv"]').click(); await wait(350);
  history.back(); await wait(350);
  ok("뒤로가기: 탭 한 단계", curTab() === "index", curTab());
  history.back(); await wait(350);
  ok("뒤로가기: 탭 두 단계", curTab() === "search", curTab());

  document.querySelector('nav.tabs button[data-tab="index"]').click(); await wait(350);
  /* 앞 검사가 법령 하나를 열어 둔 채로 왔을 수 있다. 목록 상태로 맞추고 시작한다 */
  if (document.querySelector("#idxback")) { document.querySelector("#idxback").click(); await wait(450); }
  ok("목차: 빵부스러기로 법령 목록 복귀", !!document.querySelector("#v-index [data-doc]"));
  document.querySelector("#v-index [data-doc]").click(); await wait(450);
  ok("뒤로가기: 목차 안으로 진입", !!document.querySelector("#idxback"));
  history.back(); await wait(450);
  ok("뒤로가기: 목차 법령 목록 복귀",
     !document.querySelector("#idxback") && document.querySelectorAll("#v-index .row").length >= 29,
     document.querySelectorAll("#v-index .row").length + "건");

  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(250);
  await type("38"); cards()[0].click(); await wait(400);
  const a0 = txt($$("#rno"));
  $$("#next").click(); await wait(400);
  const a1 = txt($$("#rno"));
  $$("#next").click(); await wait(400);
  ok("이전/다음 조문 이동", a0 !== a1 && txt($$("#rno")) !== a1,
     a0 + " → " + a1 + " → " + txt($$("#rno")));
  history.back(); await wait(450);
  ok("뒤로가기: 다음 조문 한 단계", !$$("#reader").hidden && txt($$("#rno")) === a1, txt($$("#rno")));
  history.back(); await wait(450);
  ok("뒤로가기: 처음 본 조문으로", !$$("#reader").hidden && txt($$("#rno")) === a0, txt($$("#rno")));
  history.back(); await wait(450);
  ok("뒤로가기: 조문 닫힘", $$("#reader").hidden);

  /* 목차·기타 탭에서 찾아도 결과는 검색 탭에 있다. 조문에 들어갔다 뒤로 왔을 때
     원래 탭으로 튕기면 찾던 목록이 통째로 사라진다 — 다시 검색어를 쳐야 한다. */
  document.querySelector('nav.tabs button[data-tab="index"]').click(); await wait(300);
  await type("지게차");
  ok("목차 탭에서 검색하면 검색 탭으로", curTab() === "search", curTab());
  const found = cards().length;
  ok("검색 결과가 나옴", found > 0, found + "건");
  cards()[0].click(); await wait(450);
  ok("결과에서 조문이 열림", !$$("#reader").hidden);
  history.back(); await wait(450);
  ok("뒤로가면 검색 탭 그대로", curTab() === "search", curTab());
  ok("뒤로가면 결과도 그대로", cards().length === found, cards().length + "건");
  ok("검색어도 그대로", $$("#q").value === "지게차", $$("#q").value);
  history.back(); await wait(450);
  ok("한 걸음 더 뒤로가면 목차", curTab() === "index", curTab());

  /* 탭 단추는 그 탭의 첫 화면이다. 지난번에 어디까지 들어가 있었는지는 잊는다 */
  document.querySelector("#v-index [data-doc]").click(); await wait(450);
  ok("목차에서 법령 하나로 들어감", !!$$("#idxback"));
  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(350);
  ok("검색 탭으로 건너오면 검색어를 비운다", $$("#q").value === "", $$("#q").value);
  document.querySelector('nav.tabs button[data-tab="index"]').click(); await wait(400);
  ok("목차 탭으로 건너오면 법령 목록", !$$("#idxback") && document.querySelectorAll("#v-index .row").length >= 29,
     document.querySelectorAll("#v-index .row").length + "건");
  document.querySelector('nav.tabs button[data-tab="adv"]').click(); await wait(400);
  $$("[data-adv-go]").click(); await wait(450);
  ok("기타 안쪽으로 들어감", !!$$("#advback"));
  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(350);
  document.querySelector('nav.tabs button[data-tab="adv"]').click(); await wait(450);
  ok("기타 탭으로 건너오면 첫 화면", !$$("#advback"));

  /* 같은 탭을 다시 눌러도 그 탭의 최초 화면으로 돌아간다. */
  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(350);
  await type("추락");
  $$('.chip[data-g="지침"]').click(); await wait(100);
  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(350);
  ok("검색 탭 재클릭으로 최초 화면", $$("#q").value === "" && !!$$("#v-search .features"));
  ok("검색 초기화는 필터도 전체로", filter === "전체" && $$('.chip[data-g="전체"]').getAttribute("aria-pressed") === "true");
  ok("검색 초기화는 검색 결과와 강조를 비움", !hits.length && !hitDocs.length && !hlToks.length && !$$("#clear.on"));

  document.querySelector('nav.tabs button[data-tab="index"]').click();
  document.querySelector('#v-index [data-doc]').click();
  document.querySelector('nav.tabs button[data-tab="index"]').click();
  ok("목차 탭 재클릭으로 법령 목록", idxDoc === null && !$$("#idxback") && document.querySelectorAll('#v-index .row').length === DOCS.length);

  document.querySelector('nav.tabs button[data-tab="adv"]').click();
  $$('#v-adv [data-adv-go="scale"]').click();
  document.querySelector('[data-industry-group="manufacturing"]').click();
  const homeIndustry = $$('#industrychoice'); homeIndustry.value = 'food'; homeIndustry.dispatchEvent(new Event('change'));
  document.querySelector('nav.tabs button[data-tab="adv"]').click();
  ok("기타 탭 재클릭으로 메뉴 첫 화면", advPage === null && !$$("#advback") && !!$$('#v-adv [data-adv-go="changes"]'));
  ok("기타 초기화는 업종 선택도 비움", !scaleGroup && !scaleIndustry && !scaleOffice && !scaleHazard && !scaleOtherLaw);

  $$('#v-adv [data-adv-go="changes"]').click();
  document.querySelector('[data-change-kind="recent"]').click();
  document.querySelector('[data-change-day]').click();
  $$('#home').click();
  ok("프로그램명으로 최초 검색 화면", curTab() === "search" && !$$("#q").value && !!$$('#v-search .features') && $$("#reader").hidden);
  ok("프로그램명은 변경 날짜·시기 선택도 초기화", !changeDay && !changeDoc && changeKind === "upcoming");
  ok("프로그램명은 키보드로 누를 수 있는 버튼", $$('#home').tagName === 'BUTTON' && /검색 화면/.test($$('#home').getAttribute('aria-label')));
  const homeStep = history.state.i;
  $$('#home').click(); document.querySelector('nav.tabs button[data-tab="search"]').click();
  ok("최초 화면 반복 클릭은 뒤로가기 단계를 늘리지 않음", history.state.i === homeStep);

  await type('지게차'); $$('#home').click();
  history.back(); await wait(300);
  ok("프로그램명 이동 후 뒤로가면 이전 검색 복원", curTab() === 'search' && $$('#q').value === '지게차' && cards().length > 0);
  $$('#home').click();

  $$('#q').value = '추락'; $$('#q').dispatchEvent(new Event('input', {bubbles:true}));
  document.querySelector('nav.tabs button[data-tab="index"]').click(); await wait(400);
  ok("검색 예약 중 목차를 눌러도 목차 첫 화면 유지", curTab() === 'index' && idxDoc === null && !$$("#q").value);
  $$('#q').value = '교육'; $$('#q').dispatchEvent(new Event('input', {bubbles:true}));
  document.querySelector('nav.tabs button[data-tab="adv"]').click(); await wait(400);
  ok("검색 예약 중 기타를 눌러도 메뉴 첫 화면 유지", curTab() === 'adv' && !advPage && !$$("#q").value);
  $$('#q').value = '안전'; $$('#q').dispatchEvent(new Event('input', {bubbles:true}));
  $$('#home').click(); await wait(400);
  ok("검색 예약 중 프로그램명을 눌러도 최초 검색 유지", curTab() === 'search' && !$$("#q").value && !hits.length);

  // 법령 판 — 언제 받아온 원문인지 밝히는 칸
  const stamp = txt($$("#stamp"));
  ok("헤더에 업데이트 날짜", /^업데이트 \d{4}-\d{2}-\d{2}$/.test(stamp), stamp);
  ok("탭은 검색·목차·기타 셋", document.querySelectorAll("nav.tabs button").length === 3,
     [...document.querySelectorAll("nav.tabs button")].map(b => txt(b)).join("/"));

  // 조문 상단 시행일
  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(250);
  await type("38"); cards()[0].click(); await wait(400);
  const rw = $$("#rbody .rwhen");
  ok("조문 상단에 시행일", !!rw && /^(이 조문 )?시행 \d{4}-\d{2}-\d{2}$/.test(txt(rw)), txt(rw));
  const bodyEl = $$("#rbody");
  ok("아래 중복 시행일 없음", !!bodyEl && !/이 조문의 시행일/.test(txt(bodyEl)));
  history.back(); await wait(400);

  // 괘선 없는 별표는 상자를 벗기고 접혀서 나온다
  const flowRec = RECS.find(r => r.kind === 1 && r.flow);
  ok("접히는 별표 있음", !!flowRec, flowRec ? DOCS[flowRec.d].법령명 + " " + flowRec.no : "-");
  if (flowRec) {
    openRec(flowRec.key, "new"); await wait(450);
    ok("괘선 없는 별표는 문단으로", !!$$("#rbody .tbltext") && !$$("#rbody pre.tbl"));
    ok("괘선 문자가 남지 않음", !/[─-╋]/.test(txt($$("#rbody .tbltext"))));
    history.back(); await wait(400);
  }
  const BOXCH = "│┃─━┌┬┐├┼┤└┴┘┏┳┓┣╋┫┗┻┛┠┨".split("");
  const gridRec = RECS.find(r => r.kind === 1 && r.ps);
  ok("괘선표를 진짜 표로 푼 것 있음", !!gridRec,
     gridRec ? DOCS[gridRec.d].법령명 + " " + gridRec.no : "-");
  if (gridRec) {
    openRec(gridRec.key, "new"); await wait(500);
    const g = $$("#rbody table.grid");
    ok("표 태그로 그려짐", !!g && g.rows.length > 1 && g.rows[0].cells.length > 1,
       g ? g.rows.length + "행 " + g.rows[0].cells.length + "열" : "-");
    ok("표 안에 괘선 문자 없음", !!g && !BOXCH.some(c => txt(g).indexOf(c) >= 0));
    ok("표에 빈 칸만 있지 않음", !!g && txt(g).length > 20, g ? txt(g).slice(0, 50) : "-");
    history.back(); await wait(400);
  }
  // 고시·지침과 별표도 법률처럼 항·호·목의 층대로 — 한 덩이 글에 줄로만 갈려 온다
  {
    // 2026-11-04 전부개정으로 「정의」가 제3조에서 제2조로 옮겨 가고 호가 8개에서 4개로 줄었다.
    const nd = DOCS.findIndex(d => d.법령명 === "사업장 위험성평가에 관한 지침");
    openRec(RECS.find(r => r.d === nd && r.no === "제2조").key, "new"); await wait(450);
    ok("고시 조문의 항 번호를 법률처럼",
       [...document.querySelectorAll("#rbody .art .hang > p > .hn")].map(e => txt(e)).join("") === "①②");
    ok("고시 조문의 호를 들여씀", document.querySelectorAll("#rbody .hang .ho.d1").length === 4,
       document.querySelectorAll("#rbody .hang .ho.d1").length + "개");
    history.back(); await wait(400);
    const gd = DOCS.findIndex(d => d.법령명 === "추락재해방지표준안전작업지침");
    openRec(RECS.find(r => r.d === gd && r.no === "제2조").key, "new"); await wait(450);
    ok("지침 조문도 항·호로", document.querySelectorAll("#rbody .hang").length === 2 &&
       document.querySelectorAll("#rbody .ho.d1").length === 6,
       document.querySelectorAll("#rbody .hang").length + "항 " + document.querySelectorAll("#rbody .ho.d1").length + "호");
    history.back(); await wait(400);
    openRec(RECS.find(r => DOCS[r.d].법령명 === "산업안전보건법 시행령" && r.no === "별표 4").key, "new"); await wait(450);
    ok("별표 글도 호·목을 들여씀", document.querySelectorAll("#rbody .tbltext .ho.d1").length >= 8 &&
       document.querySelectorAll("#rbody .tbltext .ho.d2").length >= 3,
       document.querySelectorAll("#rbody .tbltext .ho.d1").length + " / " + document.querySelectorAll("#rbody .tbltext .ho.d2").length);
    ok("기호 없는 줄은 앞 호의 글 밑에", !!$$("#rbody .tbltext .ho.cont") &&
       getComputedStyle($$("#rbody .tbltext .ho.cont")).textIndent === "0px");
    history.back(); await wait(400);
    /* 줄을 갈라 층을 입혀도 원문 글자는 하나도 빠지거나 늘지 않는다.
       그림은 글자가 아니라 그림으로 돌려놓으므로 양쪽에서 똑같이 걷어내고 견준다 */
    const strip = s => s.replace(/<img\b[^>]*>[\s\S]*?<\/img>|<img\b[^>]*>|<\/img>|〔그림〕/gi, "")
                        .replace(/\s/g, "");
    const lost = [];
    for (const r of RECS) {
      const box = document.createElement("div");
      if (r.kind === 0) {
        const a = DOCS[r.d].조문[r.i];
        if (!a.본문 || a.본문.indexOf("\n") < 0) continue;
        box.innerHTML = artBody(r, false);
        const src = a.본문 + (a.참고 || "");
        if (strip(box.textContent) !== strip(src)) lost.push(DOCS[r.d].약호 + " " + r.no);
      } else {
        for (const t of r.flow ? [r.body] : (r.ps || []).filter(p => p[0] === "t").map(p => p[1])) {
          box.innerHTML = tblTextHTML(t);
          if (strip(box.textContent) !== strip(t)) lost.push(DOCS[r.d].약호 + " " + r.no);
        }
      }
    }
    ok("층을 나눠도 글자는 그대로", lost.length === 0, lost.slice(0, 5).join(", "));
  }

  // <개정 2020.5.26> 같은 표시는 작고 흐리게
  {
    openRec(RECS.find(r => DOCS[r.d].법령명 === "산업안전보건법" && r.no === "제4조").key, "new"); await wait(450);
    const amd = $$("#rbody .amd");
    ok("개정 표시는 작고 흐리게", !!amd && txt(amd) === "<개정 2020.5.26>" &&
       parseFloat(getComputedStyle(amd).fontSize) < parseFloat(getComputedStyle(amd.parentNode).fontSize),
       amd ? txt(amd) : "-");
    ok("개정 표시는 한 덩이로 줄을 넘김", !!amd && getComputedStyle(amd).display === "inline-block");
    history.back(); await wait(400);
    const probe = html => { const b = document.createElement("div"); b.innerHTML = amdHTML(esc(html)); return [...b.querySelectorAll(".amd")].map(e => e.textContent); };
    ok("신설·삭제·시행일 표시도", probe("가 <신설 2019.1.15> 나 <삭제> 다 [시행일 : 2025. 1. 1.] 라 <2019.12.24>").length === 4);
    ok("CAS 번호·표 번호는 그대로", probe("벤젠[71-43-2] <표 1> <16>").length === 0);
  }

  const rawRec = RECS.find(r => r.kind === 1 && !r.flow && !r.ps);
  if (rawRec) {
    openRec(rawRec.key, "new"); await wait(450);
    ok("못 푼 표는 원문 그대로", !!$$("#rbody pre.tbl"));
    history.back(); await wait(400);
  }

  // 형광펜 — 찾던 낱말은 조문을 열어도 남아 있어야 한다
  await type("추락 방지");
  cards()[0].click(); await wait(400);
  const marks = document.querySelectorAll("#rbody mark");
  ok("조문에 형광펜 남음", marks.length > 0, marks.length + "곳");
  ok("형광펜이 찾던 낱말", [...marks].every(m => /추락|방지/.test(m.textContent)));
  ok("인용 링크 안 깨짐", document.querySelectorAll("#rbody a.ref").length >= 0 && !!$$("#rbody .art"));
  ok("형광펜 단추 보임", !$$("#rhl").hidden);
  $$("#next").click(); await wait(450);
  ok("조문을 옮겨도 형광펜 남음", document.querySelectorAll("#rbody mark").length > 0);
  $$("#rhl").click(); await wait(250);
  ok("단추를 누르면 형광펜 걷힘", document.querySelectorAll("#rbody mark").length === 0);
  ok("걷은 뒤 단추도 사라짐", $$("#rhl").hidden);
  $$("#next").click(); await wait(450);
  ok("걷은 뒤엔 다시 칠하지 않음", document.querySelectorAll("#rbody mark").length === 0);
  history.back(); await wait(400); history.back(); await wait(400); history.back(); await wait(450);
  await type("38"); cards()[0].click(); await wait(400);
  ok("번호로 찾아간 조문엔 형광펜 없음", document.querySelectorAll("#rbody mark").length === 0);
  history.back(); await wait(400);

  // 제12장 벌칙·과태료 — 조문 밑에 붙는다
  await type("법 38"); cards()[0].click(); await wait(450);
  const pens = [...document.querySelectorAll("#rbody .pen")];
  ok("제38조에 형벌 붙음", pens.length >= 2, pens.length + "개");
  ok("사망 시 가중형도 함께", pens.some(e => /7년 이하의 징역/.test(txt(e))));
  ok("형벌이 항 밑에 붙음",
     !!document.querySelector("#rbody .hang + .pen"), "제1항 다음 자리");
  history.back(); await wait(400);

  await type("법 15"); cards()[0].click(); await wait(450);
  const fine = $$("#rbody .pen");
  ok("제15조에 과태료 붙음", !!fine && /과태료/.test(txt(fine)));
  const more = $$("#rbody [data-pen]");
  ok("경우별 과태료는 접혀 있음", !!more && $$("#" + more.dataset.pen).hidden);
  more.click(); await wait(250);
  const li = document.querySelectorAll("#rbody .pen li");
  ok("눌러서 펼침", li.length === 2, li.length + "가지");
  ok("차수별 금액", /1차.*500만원.*2차.*500만원.*3차.*500만원/.test(txt(li[0])), txt(li[0]).slice(0, 60));
  ok("경우마다 금액이 다름", /1차.*300만원.*2차.*400만원/.test(txt(li[1])), txt(li[1]).slice(0, 60));
  history.back(); await wait(400);

  await type("법 119"); cards()[0].click(); await wait(450);
  /* 금액만 있으면 남 얘기처럼 읽힌다. 무엇을 했을 때인지가 늘 붙어야 한다 */
  {
    const fines = [];
    for (const key of ["법 15", "법 64", "법 119", "법 17", "법 42"]) {
      await type(key); cards()[0].click(); await wait(450);
      fines.push(...[...document.querySelectorAll("#rbody .pen")]
        .filter(e => /과태료/.test(txt(e))).map(e => e.querySelector(".when")));
      history.back(); await wait(400);
    }
    ok("과태료마다 '~인 경우'가 붙음",
       fines.length > 0 && fines.every(w => w && /경우|때/.test(txt(w))),
       fines.length + "곳 · " + (fines[0] ? txt(fines[0]).slice(0, 40) : "-"));
    ok("법조문 인용을 되풀이하지 않음",
       fines.every(w => !/^법 제\d+조/.test(txt(w))),
       fines.map(w => txt(w).slice(0, 14)).slice(0, 3).join(" / "));
  }

  ok("제119조 과태료 — 공사금액 기준 1차",
     /공사금액의 100분의 5/.test(txt($$("#rbody .pen"))) && /200만원/.test(txt($$("#rbody .pen"))),
     txt($$("#rbody .pen")).slice(0, 70));
  history.back(); await wait(400);

  await type("법 63"); cards()[0].click(); await wait(450);
  ok("항이 없는 조는 맨 아래에", !!document.querySelector("#rbody .art > .pen"));
  history.back(); await wait(400);

  // 기타 탭 — 갈래를 고른 뒤에 들어간다
  document.querySelector('nav.tabs button[data-tab="adv"]').click(); await wait(500);
  ok("기타 탭 열림", !$$("#v-adv").hidden && document.querySelectorAll("nav.tabs button").length === 3);
  ok("기타 첫 화면은 안내 제목 없이 바로 메뉴", !$$("#v-adv .sec") && $$("#v-adv").firstElementChild.tagName === "UL");
  ok("기타 첫 화면에 불필요한 소개 문구 없음", !$$("#v-adv .advnote.top"));
  ok("기타 첫 화면은 변경 모아보기를 맨 위에 둔 여섯 갈래",
     document.querySelectorAll("#v-adv .row").length === 6 &&
     $$("#v-adv .row").dataset.advGo === "changes" && !$$("#v-adv .artgrid") && !$$("#v-adv .band"),
     [...document.querySelectorAll("#v-adv .row .t")].map(e => txt(e)).join(" / "));
  /* 기초 법지식은 걷어냈다. 자취가 남으면 눌러도 빈 화면이 뜬다 */
  ok("기초 법지식은 남아 있지 않음",
     !$$('#v-adv [data-adv-go="basics"]') && typeof basicsPage === "undefined");

  $$('#v-adv [data-adv-go="pen"]').click(); await wait(500);
  const grid = () => [...document.querySelectorAll("#v-adv .artgrid button")];
  ok("벌칙 모아보기는 10개 유형 카드로 시작", document.querySelectorAll(".pentype").length === 10 && !grid().length);
  ok("제재 유형의 모든 근거가 수록 원문에 연결", PEN_TYPES.every(t => (t.groups || []).every(g =>
    g[2].every(([name, no]) => RECS.some(r => DOCS[r.d].법령명 === name && r.no === no)))));
  for (const kind of ["surcharge", "business", "register", "permit", "stop", "refund", "publish", "education"]) {
    $$('#v-adv [data-pen-kind="' + kind + '"]').click(); await wait(100);
    ok("유형별 근거 진입: " + kind, advWhat === kind && !!$$(".penrefs") && !$$(".reflink.off"));
    if (kind === "business") ok("영업정지는 요청과 직접 처분을 구분", /관계기관에.*요청/.test(txt($$("#v-adv"))) && /허가대상물질/.test(txt($$("#v-adv"))));
    const key = $$(".penrefs [data-key]").dataset.key;
    $$(".penrefs [data-key]").click(); await wait(80);
    ok("유형별 근거 원문 열기: " + kind, cur && cur.key === key);
    history.back(); await wait(100);
    ok("근거에서 뒤로가면 유형 유지: " + kind, $$("#reader").hidden && advWhat === kind);
    history.back(); await wait(100);
    ok("유형에서 뒤로가면 카드 목록: " + kind, document.querySelectorAll(".pentype").length === 10);
  }
  $$('#v-adv [data-pen-kind="fine"]').click(); await wait(100);
  ok("벌칙 모아보기로 들어감", /벌칙 모아보기/.test(txt($$("#v-adv .crumb"))) && grid().length > 60, grid().length + "개");
  ok("벌칙 모아보기에서 옮긴 개념 설명 제거", !/행정질서벌|전과가 남|수사·기소/.test(txt($$("#v-adv"))));
  const chaps = () => [...document.querySelectorAll("#v-adv .chap")];
  ok("장별로 묶임", chaps().length >= 8 && /^제1장/.test(txt(chaps()[0])), chaps().length + "개 장 · " + txt(chaps()[0]));
  ok("장마다 조문 수",
     chaps().every(c => /\d+$/.test(txt(c))) &&
     [...document.querySelectorAll("#v-adv .artgrid")].reduce((n, g) => n + g.querySelectorAll("button").length, 0) === grid().length);
  const fineN = grid().length;
  $$('#v-adv [data-pen-kind="pun"]').click(); await wait(400);
  ok("형벌로 전환", grid().length > 20 && grid().length !== fineN, grid().length + "개");
  ok("전환 단추가 켜짐", txt($$("#v-adv .seg button.on")).indexOf("형벌") >= 0);
  $$('#v-adv [data-pen-kind="fine"]').click(); await wait(400);
  ok("과태료로 되돌아옴", grid().length === fineN);
  grid()[0].click(); await wait(500);
  ok("모아보기에서 조문 열림", !$$("#reader").hidden && !!$$("#rbody .pen"), txt($$("#rno")).slice(0, 24));
  history.back(); await wait(450);
  ok("뒤로가기: 모아보기로 복귀", !!$$("#v-adv .artgrid"));
  $$('#v-adv [data-pen-kind=""]').click(); await wait(150);
  ok("종류 다시 고르기로 카드 목록", document.querySelectorAll(".pentype").length === 10);
  $$("#advback").click(); await wait(150);
  ok("뒤로가기: 기타 첫 화면으로", document.querySelectorAll("#v-adv .row").length === 6 && !$$("#v-adv .crumb"));

  /* 업종·적용 범위를 선택한 뒤에만 해당 규모 기준을 보여 준다. */
  {
  $$('#v-adv [data-adv-go="scale"]').click(); await wait(150);
  ok("규모별 의무는 업종 카드부터", document.querySelectorAll('.industrygroup').length === 8 && !$$(".scale"));
  $$('#v-adv [data-industry-group="manufacturing"]').click(); await wait(100);
  ok("세부 업종을 고르기 전에는 의무를 단정하지 않음", !!$$("#industrychoice") && !$$(".scale"));
  const profile = id => industryProfile(id);
  const model = (id, options = {}) => industryModel(profile(id), { otherLaw: 'no', ...options });
  const duty = (m, id, unit = 'people') => m[unit].find(x => x.id === id);
  ok("식품과 1차 금속의 위원회 기준이 다름", duty(model('food'),'committee').at === 100 && duty(model('metal'),'committee').at === 50);
  ok("같은 제조업에서도 책임자 기준이 다름", duty(model('food'),'responsible').at === 50 && duty(model('clothing'),'responsible').at === 100);
  ok("안전·보건관리자 증원 구간도 업종별", duty(model('food'),'safety_two').at === 500 && duty(model('food'),'health_two').at === 1000 && duty(model('metal'),'health_two').at === 500);
  ok("소프트웨어업은 300명 기준", ['responsible','committee','regulations'].every(id => duty(model('software'),id).at === 300));
  ok("소프트웨어업에 관리자 의무를 일괄 부여하지 않음", !duty(model('software'),'safety') && !duty(model('software'),'health'));
  ok("사진 처리업의 100명 선임 기준", duty(model('photo_processing'),'safety').at === 100 && duty(model('photo_processing'),'health').at === 100);
  ok("담당자 20~49명은 대상 업종에만", !!duty(model('forestry'),'coordinator') && !!duty(model('industrial_repair'),'coordinator') && !duty(model('agriculture'),'coordinator'));
  ok("담당자는 안전·보건관리자 존재 또는 선임 의무 시 제외 안내", /안전관리자 또는 보건관리자/.test(duty(model('food'),'coordinator').detail) && /제외/.test(duty(model('food'),'coordinator').detail));
  ok("건설 관계수급인은 안전관리자 100억원", duty(model('build_general'),'safety','cost').at === 50 && duty(model('build_sub'),'safety','cost').at === 100);
  ok("토목의 위원회·전담 기준은 150억원", ['committee','safety_dedicated'].every(id => duty(model('build_civil'),id,'cost').at === 150 && duty(model('build_general'),id,'cost').at === 120));
  ok("토목 보건관리자 기준은 1000억원", duty(model('build_civil'),'health','cost').at === 1000 && duty(model('build_general'),'health','cost').at === 800);
  ok("건설 보건관리자 인원 기준도 함께", duty(model('build_general'),'health_people').at === 600);
  ok("발주자의 조정자 의무를 시공업체에 섞지 않음", !!duty(model('build_owner'),'adjuster','cost') && !duty(model('build_general'),'adjuster','cost') && !duty(model('build_owner'),'safety','cost'));
  const officeModel = model('food', { office: true });
  ok("사무직 전용의 적용 제외 반영", !duty(officeModel,'responsible') && !duty(officeModel,'safety') && !duty(officeModel,'health') && !!duty(officeModel,'rest'));
  ok("타법 적용은 미확인 상태에서 단정하지 않음", industryModel(profile('sand_mining')).needsSpecial);
  const miningModel = model('sand_mining', { otherLaw: 'yes' });
  ok("타법 적용 시 안전 일부 제외·보건 유지", !duty(miningModel,'safety') && !duty(miningModel,'responsible') && !!duty(miningModel,'health'));
  ok("유해물질 고시 대상의 별도 보건 조건 반영", !!duty(model('software',{hazard:true}),'health'));
  ok("분류 미확인 업종에는 자동 의무 판정 안 함", model('unknown').manual && !model('unknown').people.length);
  const allModels = INDUSTRY_RULES.profiles.map(p => model(p.id));
  const allRefs = allModels.flatMap(m => [...m.people,...m.cost,...m.notes].flatMap(x => x.refs || []));
  ok("99개 세부 업종의 모든 근거가 연결", allRefs.length > 500 && allRefs.every(([name,no]) => RECS.some(r => DOCS[r.d].법령명 === name && r.no === no)), allRefs.length + '개 근거');
  const chooseIndustry = async (group, id) => {
    if (scaleGroup !== group) {
      $$('#v-adv [data-industry-group=""]').click(); await wait(80);
      $$('#v-adv [data-industry-group="' + group + '"]').click(); await wait(80);
    }
    $$("#industrychoice").value = id;
    $$("#industrychoice").dispatchEvent(new Event('change',{bubbles:true})); await wait(100);
  };
  await chooseIndustry('manufacturing','food');
  ok("세부 업종 선택으로 의무 표시", scaleIndustry === 'food' && !!$$(".scale") && !$$(".reflink.off"));
  const timelines=[...document.querySelectorAll('.scale[data-scale-unit="people"]')];
  ok("인원 산정 범위마다 눈금이 인원순", timelines.length === 4 && timelines.every(list => {
    const marks=[...list.querySelectorAll(':scope>.stop')].map(e=>+e.dataset.cutoff);
    return marks.length && marks.every((n,i,a)=>!i||a[i-1]<n);
  }));
  ok("자체 인원 의무를 합산 의무와 구분", ['responsible','coordinator','committee','regulations'].every(id =>
    !!$$('[data-count-scope="own"] [data-duty="'+id+'"]')));
  ok("총괄책임자와 휴게시설은 관계수급인 포함 범위", ['overall','rest','rest_special'].every(id =>
    !!$$('[data-count-scope="combined"] [data-duty="'+id+'"]')));
  ok("안전·보건관리자는 별도 합산 특례 범위", ['safety','health','safety_dedicated','health_dedicated'].every(id =>
    !!$$('[data-count-scope="managers"] [data-duty="'+id+'"]')));
  ok("이사회 보고는 회사 전체 기준", !!$$('[data-count-scope="company"] [data-duty="board"]'));
  const countingText=txt($$('.countconditions'));
  ok("관리자 합산에는 제52조 조건과 별표별 제외 설명", ['제52조','별표 3','별표 5','제10조'].every(t=>countingText.includes(t)));
  ok("규모 기준 재분류 과정에 의무 누락 없음", document.querySelectorAll('#v-adv .scale[data-scale-unit="people"] [data-duty]').length === model('food').people.length);
  ok("의무마다 근거 조문", [...document.querySelectorAll('.duty>li')].every(e=>e.querySelector('.reflink')));
  $$("#industryoffice").checked=true; $$("#industryoffice").dispatchEvent(new Event('change',{bubbles:true}));
  ok("사무직 전용 선택 시 관리체제 표시 조정", !$$("[data-duty=responsible]") && !$$("[data-duty=safety]") && !!$$("[data-duty=rest]"));
  const link=$$("#v-adv .duty .reflink[data-key]");
  const want=txt(link);link.click();await wait(150);
  ok("업종별 근거 원문 열기", !$$("#reader").hidden, want);
  history.back();await wait(200);
  ok("원문에서 돌아오면 업종·조건 유지", scaleIndustry==='food'&&scaleOffice&&$$("#industryoffice").checked&&!$$("[data-duty=responsible]"));
  await chooseIndustry('information','software');
  ok("업종 변경 시 조건 초기화", scaleIndustry==='software'&&!scaleOffice&&!scaleHazard);
  ok("소프트웨어 화면에 안전관리자를 임의 표시하지 않음", !$$("[data-duty=safety]")&&!!$$("[data-duty=responsible]"));
  await chooseIndustry('construction','build_civil_sub');
  ok("토목 관계수급인 공사금액·인원 기준 표시", !!$$(".scale[data-scale-unit=cost]")&&!!$$(".scale[data-scale-unit=people]")&&!!$$("[data-duty=health_people]"));
  await chooseIndustry('construction','build_owner');
  ok("발주자는 대장·조정자 공사기준", !!$$("[data-duty=ledger]")&&!!$$("[data-duty=adjuster]")&&!$$("[data-duty=safety]"));
  history.back();await wait(180);
  ok("뒤로가면 이전 세부 업종 복귀", scaleIndustry==='build_civil_sub'&&!!$$("[data-duty=safety]"));
  await chooseIndustry('resources','sand_mining');
  ok("타법 적용 선택을 먼저 요청", !!$$("#industryother")&&!$$(".duty"));
  $$("#industryother").value='yes';$$("#industryother").dispatchEvent(new Event('change',{bubbles:true}));
  ok("타법 적용 선택 결과 표시", !!$$("[data-duty=health]")&&!$$("[data-duty=safety]"));
  $$("#advback").click();await wait(150);
  ok("업종 화면에서 기타 첫 화면 복귀", document.querySelectorAll('#v-adv .row').length===6);
  }

  /* 연락처가 뒤에 붙을 수 있다. 이름이 밝혀져 있는지만 본다 */
  ok("기타 탭 아래에 만든 사람", /^제작: 김익중/.test(txt($$("#v-adv .by"))), txt($$("#v-adv .by")));

  // 랜덤으로 조문 보기 — 한 장씩 무작위로, 옆으로 밀어 넘긴다
  ok("규모별 의무 바로 아래에 랜덤으로 조문 보기",
     [...document.querySelectorAll("#v-adv .row")].map(e => e.dataset.advGo).join(",") === "changes,pen,scale,rand,ver,set",
     [...document.querySelectorAll("#v-adv .row .t")].map(e => txt(e)).join(" / "));
  $$('#v-adv [data-adv-go="rand"]').click(); await wait(500);
  ok("랜덤으로 조문 보기로 들어감", /랜덤으로 조문 보기/.test(txt($$("#v-adv .crumb"))) && !!$$("#rndcard"));
  {
    const rk = () => $$("#rndcard").dataset.host;
    const docOf = k => DOCS[BYKEY.get(k).d].법령명;
    ok("기본 범위는 산업안전보건법", docOf(rk()) === "산업안전보건법" &&
       /^산업안전보건법 · 조문 \d+개$/.test(txt($$("#rndscopev"))), txt($$("#rndscopev")) + " · " + docOf(rk()));
    ok("카드에 조문 본문", txt($$("#rndcard .art")).length > 10 &&
       txt($$("#rndcard .rndttl")).indexOf(BYKEY.get(rk()).no) === 0, txt($$("#rndcard .rndttl")));
    ok("처음에는 되돌아갈 조문이 없음", $$("#rndprev").disabled);

    const got = [rk()];
    for (let i = 0; i < 10; i++) { $$("#rndnext").click(); await wait(420); got.push(rk()); }
    ok("넘길 때마다 다른 조문", new Set(got).size === got.length, got.map(k => BYKEY.get(k).no).join(" "));
    ok("넘겨도 고른 범위 안", got.every(k => docOf(k) === "산업안전보건법"));
    ok("차례가 아니라 무작위", !got.every((k, i) => i === 0 || BYKEY.get(k).i === BYKEY.get(got[i - 1]).i + 1));
    $$("#rndprev").click(); await wait(420);
    ok("방금 본 조문으로 되돌아감", rk() === got[got.length - 2] && !$$("#rndprev").disabled);
    $$("#rndnext").click(); await wait(420);
    ok("다시 넘기면 보던 조문", rk() === got[got.length - 1]);

    /* 손가락으로 민다. 가장자리가 아닌 카드 한가운데에서 시작한다 */
    const swipe = async (from, to) => {
      const card = $$("#rndcard");
      const ev = (type, x) => card.dispatchEvent(new PointerEvent(type,
        { pointerId: 9, pointerType: "touch", clientX: x, clientY: 300, bubbles: true }));
      ev("pointerdown", from); ev("pointermove", (from + to) / 2); ev("pointermove", to); ev("pointerup", to);
      await wait(500);
    };
    const before = rk();
    await swipe(320, 120);
    ok("왼쪽으로 밀면 다른 조문", rk() !== before && !got.includes(rk()), BYKEY.get(rk()).no);
    await swipe(120, 320);
    ok("오른쪽으로 밀면 방금 본 조문", rk() === before);
    await swipe(320, 290);
    ok("살짝 밀면 넘기지 않음", rk() === before && !$$("#rndcard").style.transform);

    /* 한 바퀴를 다 돌기 전에는 같은 조문이 다시 나오지 않는다 */
    const pool = rndPool().length;
    const bag = new Set();
    rndBag = [];
    for (let i = 0; i < pool; i++) bag.add(rndDraw());
    ok("한 바퀴 안에서는 되풀이 없음", pool > 150 && bag.size === pool, bag.size + "/" + pool);

    /* 위임 문구를 누르면 그 조문의 위임 목록으로 곧장 간다 */
    const many = RECS.find(r => r.kind === 0 && DOCS[r.d].법령명 === "산업안전보건법" &&
      (DOCS[r.d].조문[r.i].위임 || []).some(x => x.대상.filter(k => BYKEY.get(k)).length > 1));
    rndDeck.push(many.key); rndAt = rndDeck.length - 1; rndPaint();
    const dl = $$("#rndcard [data-delegate]");
    if (dl) {
      dl.click(); await wait(500);
      ok("카드의 위임 문구로 위임 목록", !$$("#reader").hidden && !!$$("#delegatelist .drow"), many.no);
      history.back(); await wait(450);
      ok("뒤로가기: 카드 그대로", $$("#reader").hidden && rk() === many.key);
    } else ok("카드의 위임 문구로 위임 목록", false, many.no + " 에 위임 단추 없음");

    const k0 = rk();
    $$("#rndcard .rndttl").click(); await wait(500);
    ok("제목을 눌러 조문 화면으로", !$$("#reader").hidden && cur && cur.key === k0, txt($$("#rno")).slice(0, 20));
    history.back(); await wait(450);
    ok("뒤로가기: 보던 무작위 조문 그대로", $$("#reader").hidden && rk() === k0);

    /* 범위를 바꾼다 — 안전보건규칙만 */
    ok("범위 칸은 접혀 있음", $$("#rndscopebox").hidden);
    $$("#rndscope").click(); await wait(250);
    ok("눌러서 범위 칸을 펼침", !$$("#rndscopebox").hidden &&
       document.querySelectorAll("#rndchips .chip").length >= 7, document.querySelectorAll("#rndchips .chip").length + "개");
    $$('#rndchips [data-rs="기준"]').click(); await wait(300);
    ok("여러 범위를 함께", JSON.stringify(store.get("randScope")) === '["법","기준"]' &&
       /외 1/.test(txt($$("#rndscopev"))), txt($$("#rndscopev")));
    $$('#rndchips [data-rs="법"]').click(); await wait(300);
    const inRule = [];
    for (let i = 0; i < 6; i++) { inRule.push(rk()); $$("#rndnext").click(); await wait(420); }
    ok("안전보건규칙에서만 꺼냄", inRule.every(k => docOf(k) === "산업안전보건기준에 관한 규칙") &&
       $$('#rndchips [data-rs="기준"]').getAttribute("aria-pressed") === "true" &&
       $$('#rndchips [data-rs="법"]').getAttribute("aria-pressed") === "false",
       inRule.map(k => BYKEY.get(k).no).join(" "));
    ok("범위를 바꾸면 되돌아갈 길도 새로", rndDeck.length === 7, rndDeck.length + "장");
    $$('#rndchips [data-rs="기준"]').click(); await wait(300);
    ok("범위는 하나 이상 남음", JSON.stringify(store.get("randScope")) === '["기준"]' &&
       $$('#rndchips [data-rs="기준"]').getAttribute("aria-pressed") === "true");
    $$("#advback").click(); await wait(500);
    ok("기타 첫 화면에 고른 범위", /^안전보건규칙 조문 [\d,]+개에서/.test(txt($$('#v-adv [data-adv-go="rand"] .s'))),
       txt($$('#v-adv [data-adv-go="rand"] .s')));

    /* 뒤 검사와 다음 실행을 위해 기본 범위로 돌려 둔다 */
    $$('#v-adv [data-adv-go="rand"]').click(); await wait(500);
    $$("#rndscope").click(); await wait(250);
    $$('#rndchips [data-rs="법"]').click(); await wait(300);
    $$('#rndchips [data-rs="기준"]').click(); await wait(300);
    ok("기본 범위로 되돌림", JSON.stringify(store.get("randScope")) === '["법"]');
  }
  history.back(); await wait(500);
  ok("뒤로가기: 랜덤에서 기타 첫 화면", document.querySelectorAll("#v-adv .row").length === 6 && !$$("#rndcard"));
  ok("기본 범위 안내", /^산업안전보건법 조문 [\d,]+개에서/.test(txt($$('#v-adv [data-adv-go="rand"] .s'))),
     txt($$('#v-adv [data-adv-go="rand"] .s')));

  // 법령 판 · 업데이트
  $$('#v-adv [data-adv-go="ver"]').click(); await wait(600);
  const vb = $$("#v-adv .verbox");
  ok("법령 판 칸과 원문 효력 안내", !!vb && /업데이트/.test(txt(vb)) && /법적 효력은 원문에 있습니다/.test(txt($$("#v-adv .vernote"))), vb ? txt(vb).slice(0, 50) : "-");
  ok("담긴 법령 수", !!vb && new RegExp(DOCS.length + "건").test(txt(vb)));
  ok("가장 늦은 시행일", !!vb && /가장 늦은 시행일 \d{4}-\d{2}-\d{2}/.test(txt(vb)));
  ok("법령 업데이트 버튼", !!$$("#v-adv .verbtn"), $$("#v-adv .verbtn") ? txt($$("#v-adv .verbtn")) : "-");
  ok("법령 목록은 넣지 않는다", document.querySelectorAll("#v-adv .list .row").length === 0);
  const chg = [...document.querySelectorAll("#v-adv .chg")];
  ok("업데이트 내역", chg.length >= 3, chg.map(e => txt(e.querySelector(".d"))).join(" / "));
  ok("날짜가 최신부터", txt(chg[0].querySelector(".d")) > txt(chg[chg.length - 1].querySelector(".d")));
  /* 개조식 — 한 줄로 끊어 적는다. 문장이 길어지면 훑어보는 뜻이 없어진다 */
  const items = [...document.querySelectorAll("#v-adv .chg li")];
  ok("개조식으로 짧게", items.every(li => txt(li).length <= 40 && !/입니다|습니다/.test(txt(li))),
     items.map(li => txt(li).length).join(","));
  $$("#advback").click(); await wait(500);

  // 설정 — 고른 것이 실제로 먹는지, 손대지 않으면 예전과 같은지까지 본다
  {
    const KS = ["order", "fs", "tblsize", "theme", "hl"];
    const had = {};
    for (const k of KS) had[k] = localStorage.getItem("osh:" + k);

    ok("기타 맨 아래에 설정", !!$$('#v-adv [data-adv-go="set"]'),
       txt($$('#v-adv [data-adv-go="set"] .t')));
    $$('#v-adv [data-adv-go="set"]').click(); await wait(400);
    ok("설정으로 들어감", /설정/.test(txt($$("#v-adv .crumb"))));
    const heads = [...document.querySelectorAll("#v-adv .setsec > h3")].map(e => txt(e));
    ok("세 갈래로 나눔", heads.join(" / ") === "검색 순서 / 글자 크기 / 화면", heads.join(" / "));

    /* 손대지 않았으면 예전 위계를 그대로 쓴다. 고르지 않은 사람의 결과가 바뀌면 안 된다 */
    ok("설정 전에는 위계를 그대로", !ORDER.custom && rankOf(0) === DOCS[0].단계 * 2,
       "rankOf " + rankOf(0) + " · 단계*2 " + DOCS[0].단계 * 2);
    ok("법률이 맨 위에 놓임", ORDER.list[0] === "법률", ORDER.list.slice(0, 4).join(","));
    ok("맨 위는 위로 못 올림", $$("#v-adv .ordrow .mv").disabled);
    ok("되돌리기는 아직 없음", !$$("#ordreset"));

    /* 맨 아래 묶음을 맨 위까지 올려 본다 */
    const last = ORDER.list[ORDER.list.length - 1];
    for (let i = ORDER.list.length - 1; i > 0; i--) {
      $$('#v-adv [data-mv="up"][data-g="' + last + '"]').click(); await wait(60);
    }
    ok("올린 묶음이 맨 위로", ORDER.list[0] === last, ORDER.list.slice(0, 3).join(","));
    const di = DOCS.findIndex(d => d.군 === last);
    ok("고른 순서가 점수에 든다", ORDER.custom && rankOf(di) === 0, "rankOf " + rankOf(di));
    ok("고른 것을 적어 둠", JSON.parse(localStorage.getItem("osh:order"))[0] === last);
    ok("검색은 그대로 돌아감", search("안전").length > 0, search("안전").length + "건");
    ok("올린 묶음이 결과 앞에 옴", DOCS[search("안전")[0].d].군 === last,
       DOCS[search("안전")[0].d].군);

    ok("되돌리기 단추가 생김", !!$$("#ordreset"));
    $$("#ordreset").click(); await wait(300);
    ok("되돌리면 위계로", !ORDER.custom && rankOf(0) === DOCS[0].단계 * 2);

    /* 글자 크기 */
    const pick = (key, v) => $$('#v-adv [data-set="' + key + '"][data-v="' + v + '"]');
    pick("fs", "19").click(); await wait(200);
    ok("본문 글자 크기가 먹음",
       document.documentElement.style.getPropertyValue("--fs") === "19px" && store.get("fs", 0) === 19,
       document.documentElement.style.getPropertyValue("--fs"));
    pick("tb", "16").click(); await wait(200);
    ok("표 글자 크기가 먹음",
       document.documentElement.style.getPropertyValue("--tblsize") === "16px",
       document.documentElement.style.getPropertyValue("--tblsize"));

    /* 테마 — "기기 따라" 는 표시를 떼야 기기 설정을 따르는 규칙이 산다 */
    pick("th", "dark").click(); await wait(200);
    ok("어둡게가 먹음", document.documentElement.getAttribute("data-theme") === "dark");
    pick("th", "auto").click(); await wait(200);
    ok("기기 따라는 표시를 뗀다", !document.documentElement.getAttribute("data-theme"),
       String(document.documentElement.getAttribute("data-theme")));

    /* 형광펜 기본값 */
    ok("형광펜은 기본이 켬", $$('#v-adv [data-sw="hl"]').getAttribute("aria-pressed") === "true");
    $$('#v-adv [data-sw="hl"]').click(); await wait(200);
    search("추락");
    ok("끄면 조문에 형광펜이 없다", hlToks.length === 0, JSON.stringify(hlToks));
    $$('#v-adv [data-sw="hl"]').click(); await wait(200);
    search("추락");
    ok("켜면 다시 칠한다", hlToks.length > 0, JSON.stringify(hlToks));

    /* 검사가 고른 것을 남기면 뒤 검사가 엉킨다. 있던 대로 되돌린다 */
    for (const k of KS) {
      if (had[k] === null) localStorage.removeItem("osh:" + k);
      else localStorage.setItem("osh:" + k, had[k]);
    }
    ORDER = groupOrder();
    document.documentElement.style.removeProperty("--fs");
    document.documentElement.style.removeProperty("--tblsize");
    document.documentElement.removeAttribute("data-theme");
    $$("#advback").click(); await wait(400);
    ok("설정에서 기타 첫 화면으로",
       document.querySelectorAll("#v-adv .row").length === 6 && !$$("#v-adv .crumb"));
  }

  document.querySelector('nav.tabs button[data-tab="search"]').click(); await wait(300);

  // 얼마나 쓰이는지 세기 — 보내는 것이 숫자 하나뿐인지가 핵심이다
  ok("계수기 설정이 있다", typeof FB === "object" && !!FB.project && !!FB.key, FB.project || "(비었음)");
  /* 만들면서 열어 보는 것과 CI 는 사람이 아니다. 여기에 섞이면 숫자를 믿을 수 없다 */
  ok("만들 때 여는 것은 세지 않는다", isLocal() && localStorage.getItem("osh:day") === null,
     location.hostname + " · " + localStorage.getItem("osh:day"));
  /* 같은 기기가 하루에 여러 번 열어도 한 번만 센다. 그 판정은 기기 안에서 한다 */
  {
    let sent = 0;
    const real = window.fetch;
    window.fetch = (...a) => {
      /* 검사가 진짜 숫자를 올려 버리면 안 된다. 세기만 하고 보내지는 않는다 */
      if (String(a[0]).indexOf("firestore") >= 0) { sent++; return Promise.resolve(new Response("{}")); }
      return real(...a);
    };
    const KEYS = ["day", "dev", "ver", "inst"];
    const clear = () => { for (const k of KEYS) localStorage.removeItem("osh:" + k); };

    /* 브라우저 탭으로 열면 아예 세지 않는다. 사파리가 이레 뒤 저장한 것을 지워
       같은 기기가 새 기기로 되풀이해 잡히므로, 세면 오히려 숫자를 흐린다 */
    clear();
    await count();
    ok("브라우저 탭은 세지 않는다", sent === 0 && localStorage.getItem("osh:day") === null,
       sent + "번");

    /* 여기서부터는 홈 화면 앱으로 열린 것처럼 꾸민다 — 사파리가 그렇다고 알려 주는
       표시를 흉내낸다. 설치 권함 검사들은 이미 앞에서 지나왔으므로 방해하지 않는다 */
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    ok("홈 화면 앱으로 보인다", installed() === true);

    clear();
    await count();
    const first = sent;
    await count(); await count();
    /* 날짜·기기·설치 셋은 언제나 가고, 갈아타는 중이면 판 칸만 건너뛴다 */
    ok("처음 열면 보낸다", first === 3 || first === 4, first + "번");
    ok("같은 날 다시 열어도 보내지 않는다", sent === first, sent + "번");
    /* 날이 바뀌면 그날 칸만 하나 오른다. 기기 칸은 평생 한 번이라 다시 오르지 않는다 */
    localStorage.removeItem("osh:day");
    await count();
    ok("날이 바뀌어도 기기 칸은 그대로", sent === first + 1, (sent - first) + "번");
    window.fetch = real;
    clear();
    /* 보내지 못한 날은 적어 두지 않는다 — 신호 없는 현장에서 연 날이 통째로 빠진다 */
    window.fetch = () => Promise.reject(new Error("끊김"));
    await count();
    window.fetch = real;
    ok("못 보내면 적어 두지 않는다", localStorage.getItem("osh:day") === null,
       String(localStorage.getItem("osh:day")));
    clear();
    /* 꾸민 것을 되돌린다 — 뒤 검사가 홈 화면으로 오해하지 않게 */
    delete navigator.standalone;
  }
  /* 현황판은 내가 숫자를 보는 딴 쪽이다. 앱의 오프라인 캐시에 섞이면
     쓰는 사람이 쓰지도 않을 것을 함께 내려받게 된다. */
  {
    const sw = await (await fetch("sw.js", { cache: "no-store" })).text();
    ok("현황판은 앱 캐시에 넣지 않는다", sw.indexOf("stats.html") < 0);
    const st = await fetch("stats.html", { cache: "no-store" });
    ok("현황판이 함께 올라감", st.ok, String(st.status));
  }
  ok("기기를 가리는 번호를 보내지 않는다",
     !/deviceId|uuid|randomUUID/.test(count.toString() + bump.toString()));

  // 새 판 — 묻지 않고 조용히 갈아탄다
  ok("새 판 알림 팝업은 없앴다", !$$("#update") && typeof showUpdate === "undefined");
  /* 받아 두기만 하고 기다리면 앱을 완전히 닫을 때까지 옛 판을 쓴다.
     다만 화면은 건드리지 않는다 — 읽던 자리를 잃으면 그것이 더 나쁘다. */
  ok("묻지 않고 갈아탄다", typeof takeUpdate === "function" &&
     /skipWaiting/.test(takeUpdate.toString()) && !/reload/.test(takeUpdate.toString()));
  ok("갈아타면 그 판을 센다", /controllerchange/.test(watchUpdate.toString()) &&
     /count/.test(watchUpdate.toString()));
  ok("앱 업데이트 확인은 그대로 둔다", typeof checkUpdate === "function" &&
     !/새 판으로 바꾸기/.test(checkUpdate.toString()));

  /* 이전·다음을 여러 번 누른 뒤 한 번에 빠져나오기 — 법령명이 곧 나가는 문이다 */
  await type("지게차");
  const hitN = cards().length;
  cards()[0].click(); await wait(450);
  $$("#next").click(); await wait(350);
  $$("#next").click(); await wait(350);
  $$("#next").click(); await wait(350);
  ok("이전·다음으로 조문을 옮겨 다님", !$$("#reader").hidden);
  $$("#rwho").click(); await wait(600);
  ok("법령명을 눌러 한 번에 빠져나옴", $$("#reader").hidden && curTab() === "search");
  ok("빠져나오면 찾던 목록 그대로", cards().length === hitN && $$("#q").value === "지게차",
     cards().length + "/" + hitN);

  /* 긴 조문은 화면 몇 개가 넘어간다. 그 안에서만 낱말을 짚어 준다 */
  cards()[0].click(); await wait(450);
  ok("조문 화면에 찾기 단추", !!$$("#rfind"));
  $$("#rfind").click(); await wait(300);
  ok("찾기 창 열림", !$$("#findbar").hidden);
  /* 조문 링크 경계에 걸친 낱말은 형광펜이 못 칠한다(마디가 갈려 있다).
     본문에서 낱말을 몇 개 골라, 실제로 칠해지는 것으로 시험한다. */
  const words = (txt($$("#rbody .art")).match(/[가-힣]{2,}/g) || []).slice(0, 30);
  const cands = words.map(c => c.slice(0, 3)).concat(words.map(c => c.slice(0, 2)));
  let word = "", best = 0;
  for (const c of cands) {
    $$("#findq").value = c;
    $$("#findq").dispatchEvent(new Event("input", { bubbles: true })); await wait(220);
    const hit = document.querySelectorAll("#rbody mark").length;
    if (hit > best) { best = hit; word = c; }
    if (best >= 2) break;                 /* 다음·이전을 시험하려면 두 곳은 있어야 한다 */
  }
  $$("#findq").value = word;
  $$("#findq").dispatchEvent(new Event("input", { bubbles: true })); await wait(300);
  ok("찾은 자리를 형광펜으로", document.querySelectorAll("#rbody mark").length > 0,
     word + " · " + document.querySelectorAll("#rbody mark").length + "곳");
  ok("몇 번째인지 알려 줌", /^\d+\/\d+$/.test(txt($$("#findn"))), txt($$("#findn")));
  ok("지금 자리를 따로 표시", !!$$("#rbody mark.cur"));
  const first = txt($$("#findn"));
  $$("#findnext").click(); await wait(300);
  ok("다음으로 옮겨 감", txt($$("#findn")) !== first, first + " → " + txt($$("#findn")));
  $$("#findprev").click(); await wait(300);
  ok("이전으로 되돌아옴", txt($$("#findn")) === first);
  $$("#findx").click(); await wait(300);
  ok("닫으면 형광펜도 걷힘", $$("#findbar").hidden && !document.querySelectorAll("#rbody mark").length);
  history.back(); await wait(450);

  // 조문 공유 — 링크 없이 글만, 벌칙·과태료는 고르게
  await type("법 42"); cards()[0].click(); await wait(500);
  ok("조문 화면에 공유 단추", !!$$("#rshare"));
  $$("#rshare").click(); await wait(400);
  ok("공유창 열림", !$$("#share").hidden);
  const prev = () => txt($$("#shprev"));
  ok("법령명과 조번호로 시작", /^산업안전보건법 제42조/.test($$("#shprev").textContent), prev().slice(0, 30));
  ok("시행일을 밝힘", /시행 \d{4}-\d{2}-\d{2}/.test(prev()));
  /* 링크는 넣지 않기로 했다 — 주소가 섞이면 카카오톡에서 미리보기가 끼어든다 */
  ok("링크를 넣지 않는다", !/https?:\/\//.test($$("#shprev").textContent), prev().slice(-40));
  ok("벌칙·과태료를 고를 수 있음", !$$("#shpenrow").hidden);
  $$("#shpen").checked = true; $$("#shpen").dispatchEvent(new Event("change")); await wait(300);
  const withPen = $$("#shprev").textContent;
  ok("켜면 과태료가 들어감", /\[과태료\]|\[형벌\]/.test(withPen));
  $$("#shpen").checked = false; $$("#shpen").dispatchEvent(new Event("change")); await wait(300);
  const noPen = $$("#shprev").textContent;
  ok("끄면 빠짐", !/\[과태료\]|\[형벌\]/.test(noPen) && noPen.length < withPen.length,
     withPen.length + "자 → " + noPen.length + "자");
  $$("#shno").click(); await wait(250);
  $$("#rshare").click(); await wait(400);
  ok("고른 것을 기억함", $$("#shpen").checked === false);
  $$("#shno").click(); await wait(250);
  ok("취소하면 닫힘", $$("#share").hidden);
  history.back(); await wait(400);

  // 글꼴
  try {
    await document.fonts.ready;
    ok("고정폭 글꼴 적재", document.fonts.check('12px "OSH Mono"') || document.fonts.check('12px "Nanum Gothic Coding"'));
  } catch (e) { ok("고정폭 글꼴 적재", false, e.message); }

  dump(null);
})();
